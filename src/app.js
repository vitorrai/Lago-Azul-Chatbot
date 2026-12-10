const express = require('express');
const path = require('path');
const crypto = require('crypto');
const session = require('express-session');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const db = require('./data');
const { handleMessage, log, pauseAutoReplies, resumeAutoReplies } = require('./bot');
const { normalizeBrazilianPhone } = require('./phone');

const app = express();
const IDLE_MS = 30 * 60 * 1000;
const ABSOLUTE_MS = 8 * 60 * 60 * 1000;
const isProduction = process.env.NODE_ENV === 'production';

if (isProduction) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:'],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      ...(isProduction ? { upgradeInsecureRequests: [] } : {})
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: false, limit: '10kb' }));

const sessionSecret = process.env.SESSION_SECRET || 'DEV_ONLY_CHANGE_THIS_SESSION_SECRET_BEFORE_DEPLOYMENT_123456';
if (isProduction && (!process.env.SESSION_SECRET || sessionSecret.length < 32 || sessionSecret.startsWith('SUBSTITUA') || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 16 || process.env.ADMIN_PASSWORD.startsWith('COLOQUE_'))) {
  throw new Error('Configure ADMIN_PASSWORD (16+ caracteres) e SESSION_SECRET aleatório (32+ caracteres) antes de iniciar em produção.');
}
app.use(session({
  name: 'la.admin.sid',
  secret: sessionSecret,
  resave: false,
  saveUninitialized: false,
  rolling: true,
  cookie: {
    httpOnly: true,
    secure: isProduction,
    sameSite: 'strict',
    maxAge: IDLE_MS
  }
}));

app.use(express.static(path.join(__dirname, '..', 'public'), {
  setHeaders(res, filePath) {
    if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-store');
  }
}));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  skip: () => process.env.NODE_ENV === 'test',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas tentativas. Aguarde 15 minutos e tente novamente.' }
});

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  skip: () => process.env.NODE_ENV === 'test',
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Muitas mensagens enviadas. Aguarde alguns instantes e tente novamente.' }
});

const safeEqual = (a, b) => {
  const aa = Buffer.from(String(a || ''));
  const bb = Buffer.from(String(b || ''));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
};

app.get('/api/health', (_, res) => res.json({ ok: true, service: 'lagoazul-chatbot' }));

app.post('/api/auth/login', loginLimiter, (req, res, next) => {
  const username = String(req.body.username || '');
  const password = String(req.body.password || '');
  const expectedUser = process.env.ADMIN_USERNAME || 'admin';
  const expectedPassword = process.env.ADMIN_PASSWORD || '';
  if (expectedPassword.length < 16 || expectedPassword.startsWith('COLOQUE_')) {
    return res.status(503).json({ error: 'Configure ADMIN_PASSWORD com uma senha própria de pelo menos 16 caracteres no arquivo .env.' });
  }
  if (!safeEqual(username, expectedUser) || !safeEqual(password, expectedPassword)) {
    return res.status(401).json({ error: 'Usuário ou senha incorretos.' });
  }
  req.session.regenerate(err => {
    if (err) return next(err);
    const now = Date.now();
    req.session.admin = true;
    req.session.createdAt = now;
    req.session.lastActivityAt = now;
    req.session.csrfToken = crypto.randomBytes(32).toString('hex');
    req.session.save(error => {
      if (error) return next(error);
      res.json({ ok: true, csrfToken: req.session.csrfToken, expiresInMs: IDLE_MS });
    });
  });
});

function requireAdmin(req, res, next) {
  if (!req.session || req.session.admin !== true) return res.status(401).json({ error: 'Autenticação necessária.' });
  const now = Date.now();
  if (now - req.session.lastActivityAt > IDLE_MS || now - req.session.createdAt > ABSOLUTE_MS) {
    return req.session.destroy(() => res.status(401).json({ error: 'Sua sessão expirou. Entre novamente.' }));
  }
  next();
}
function requireCsrf(req, res, next) {
  if (!safeEqual(req.get('x-csrf-token'), req.session.csrfToken)) {
    return res.status(403).json({ error: 'Token de segurança inválido. Atualize a página e tente novamente.' });
  }
  next();
}
app.get('/api/auth/me', requireAdmin, (req, res) => {
  res.json({ authenticated: true, username: process.env.ADMIN_USERNAME || 'admin',
    csrfToken: req.session.csrfToken, idleTimeoutMs: IDLE_MS, absoluteTimeoutMs: ABSOLUTE_MS });
});
app.post('/api/auth/activity', requireAdmin, requireCsrf, (req, res) => {
  req.session.lastActivityAt = Date.now();
  res.json({ ok: true });
});
app.post('/api/auth/logout', requireAdmin, requireCsrf, (req, res) => {
  req.session.destroy(err => {
    if (err) return res.status(500).json({ error: 'Não foi possível encerrar a sessão.' });
    res.clearCookie('la.admin.sid', { httpOnly: true, sameSite: 'strict', secure: isProduction });
    res.json({ ok: true });
  });
});

// Rotas do simulador. Em produção, o acesso ao chat exige uma sessão administrativa.
if (isProduction) app.get('/api/customers', requireAdmin, (_, res) => res.json(db.customers.map(({ id, name, phone }) => ({ id, name, phone }))));
else app.get('/api/customers', (_, res) => res.json(db.customers.map(({ id, name, phone }) => ({ id, name, phone }))));

if (isProduction) app.post('/api/chat', chatLimiter, requireAdmin, requireCsrf, (req, res) => {
  try {
    const replies = handleMessage(req.body.phone, req.body.text);
    res.json({ replies });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
else app.post('/api/chat', chatLimiter, (req, res) => {
  try {
    const replies = handleMessage(req.body.phone, req.body.text);
    res.json({ replies });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
const chatHistoryHandler = (req, res) => {
  const phone = String(req.params.phone || '');
  try {
    const normalized = normalizeBrazilianPhone(phone);
    res.json(db.conversations[normalized] || []);
  } catch (_) {
    res.status(400).json({ error: 'Telefone inválido.' });
  }
};
if (isProduction) app.get('/api/chat/:phone', requireAdmin, chatHistoryHandler);
else app.get('/api/chat/:phone', chatHistoryHandler);

// Todas as rotas administrativas abaixo exigem login e sessão válida.
app.use('/api/admin', requireAdmin);
app.use('/api/admin', (req, res, next) => {
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) return requireCsrf(req, res, next);
  next();
});

const nextId = list => list.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0) + 1;
const validText = (v, max = 120) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
const normalizePhone = v => {
  try { return normalizeBrazilianPhone(v); } catch (_) { return null; }
};
const BRAZILIAN_STATES = new Set(['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']);
const validSellerZones = zones => Array.isArray(zones) && zones.length > 0 && new Set(zones).size === zones.length && zones.every(name => db.zones.some(zone => zone.name === name));

app.get('/api/admin/overview', (_, res) => {
  const conversations = Object.entries(db.conversations).map(([phone, msgs]) => ({
    phone,
    name: (db.customers.find(c => c.phone === phone) || {}).name || 'Não identificado',
    total: msgs.length, last: msgs[msgs.length - 1], state: (db.sessions[phone] || {}).state
  }));
  const orders = db.orders.map(o => ({ ...o, cliente: (db.customers.find(c => c.id === o.customerId) || {}).name || 'Não identificado' }));
  const allMessages = Object.values(db.conversations).flat();
  const mensagensBot = allMessages.filter(m => m.from === 'bot' && !m.text.startsWith('[SIMULAÇÃO DE CAMPANHA]')).length;
  const mensagensAtendente = allMessages.filter(m => m.from === 'agent').length;
  const mensagensSimuladas = allMessages.filter(m => m.from === 'bot' && m.text.startsWith('[SIMULAÇÃO DE CAMPANHA]')).length;
  res.json({
    stats: {
      conversas: conversations.length,
      mensagens: Object.values(db.conversations).reduce((n, m) => n + m.length, 0),
      mensagensBot,
      mensagensAtendente,
      mensagensSimuladas,
      ticketsAbertos: db.tickets.filter(t => t.status === 'aberto').length,
      ticketsEmAtendimento: db.tickets.filter(t => t.status === 'em_atendimento').length,
      ticketsResolvidos: db.tickets.filter(t => t.status === 'resolvido').length,
      pedidos: db.orders.length, clientes: db.customers.length
    },
    conversations, tickets: db.tickets, orders, customers: db.customers,
    zones: db.zones, sellers: db.sellers, metaPrices: db.metaPrices,
    campaigns: db.campaigns
  });
});
app.get('/api/admin/stats', (_, res) => {
  const allMessages = Object.values(db.conversations).flat();
  res.json({
    conversas: Object.keys(db.conversations).length,
    mensagens: allMessages.length,
    mensagensBot: allMessages.filter(m => m.from === 'bot' && !m.text.startsWith('[SIMULAÇÃO DE CAMPANHA]')).length,
    mensagensAtendente: allMessages.filter(m => m.from === 'agent').length,
    mensagensSimuladas: allMessages.filter(m => m.from === 'bot' && m.text.startsWith('[SIMULAÇÃO DE CAMPANHA]')).length,
    ticketsAbertos: db.tickets.filter(t => t.status === 'aberto').length,
    ticketsEmAtendimento: db.tickets.filter(t => t.status === 'em_atendimento').length,
    ticketsResolvidos: db.tickets.filter(t => t.status === 'resolvido').length,
    pedidos: db.orders.length, clientes: db.customers.length
  });
});
app.get('/api/admin/conversations', (_, res) => res.json(Object.entries(db.conversations).map(([phone, msgs]) => ({
  phone, name: (db.customers.find(c => c.phone === phone) || {}).name || 'Não identificado',
  total: msgs.length, last: msgs[msgs.length - 1], state: (db.sessions[phone] || {}).state
}))));
app.get('/api/admin/conversations/:phone', (req, res) => {
  try {
    const phone = normalizeBrazilianPhone(req.params.phone);
    res.json(db.conversations[phone] || []);
  } catch (_) {
    res.status(400).json({ error: 'Telefone inválido.' });
  }
});
app.get('/api/admin/tickets', (_, res) => res.json(db.tickets));
app.patch('/api/admin/tickets/:id', (req, res) => {
  const t = db.tickets.find(x => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: 'Ticket não encontrado' });
  if (!['aberto', 'em_atendimento', 'resolvido'].includes(req.body.status)) return res.status(400).json({ error: 'Status inválido' });
  t.status = req.body.status;
  if (t.status === 'resolvido') resumeAutoReplies(t.phone);
  res.json(t);
});
app.post('/api/admin/conversations/:phone/reply', (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text || text.length > 2000) return res.status(400).json({ error: 'A resposta deve ter entre 1 e 2000 caracteres.' });
  let phone;
  try { phone = normalizeBrazilianPhone(req.params.phone); } catch (_) { return res.status(400).json({ error: 'Telefone inválido.' }); }
  log(phone, 'agent', text);
  pauseAutoReplies(phone);
  res.json({ ok: true });
});
app.get('/api/admin/orders', (_, res) => res.json(db.orders.map(o => ({ ...o, cliente: (db.customers.find(c => c.id === o.customerId) || {}).name || 'Não identificado' }))));

// Clientes
app.post('/api/admin/customers', (req, res) => {
  const { name, phone, cnpj } = req.body;
  const digits = normalizePhone(phone);
  if (!validText(name, 120) || !digits) return res.status(400).json({ error: 'Informe nome e telefone brasileiros válidos.' });
  if (db.customers.some(c => c.phone === digits)) return res.status(409).json({ error: 'Este telefone já está cadastrado.' });
  const customer = { id: nextId(db.customers), name: name.trim(), phone: digits, cnpj: validText(cnpj, 24) ? cnpj.trim() : '' };
  db.customers.push(customer); res.status(201).json(customer);
});
app.patch('/api/admin/customers/:id', (req, res) => {
  const c = db.customers.find(x => x.id === Number(req.params.id));
  if (!c) return res.status(404).json({ error: 'Cliente não encontrado.' });
  const name = req.body.name ?? c.name;
  const phone = req.body.phone !== undefined ? normalizePhone(req.body.phone) : c.phone;
  if (!validText(name, 120) || !phone) return res.status(400).json({ error: 'Dados inválidos.' });
  if (db.customers.some(x => x.id !== c.id && x.phone === phone)) return res.status(409).json({ error: 'Telefone já cadastrado.' });
  c.name = name.trim(); c.phone = phone; if (req.body.cnpj !== undefined) c.cnpj = String(req.body.cnpj).slice(0, 24);
  res.json(c);
});
app.delete('/api/admin/customers/:id', (req, res) => {
  const index = db.customers.findIndex(x => x.id === Number(req.params.id));
  if (index < 0) return res.status(404).json({ error: 'Cliente não encontrado.' });
  db.customers.splice(index, 1); res.json({ ok: true });
});

// Zonas comerciais e vendedores
app.post('/api/admin/zones', (req, res) => {
  const { name, state } = req.body;
  if (!validText(name, 80) || !BRAZILIAN_STATES.has(String(state || '').trim().toUpperCase())) return res.status(400).json({ error: 'Nome e UF válidos são obrigatórios.' });
  if (db.zones.some(z => z.name.toLowerCase() === name.trim().toLowerCase())) return res.status(409).json({ error: 'Zona já cadastrada.' });
  const zone = { id: nextId(db.zones), name: name.trim(), state: state.toUpperCase() }; db.zones.push(zone); res.status(201).json(zone);
});
app.patch('/api/admin/zones/:id', (req, res) => {
  const z = db.zones.find(x => x.id === Number(req.params.id));
  if (!z) return res.status(404).json({ error: 'Zona não encontrada.' });
  const oldName = z.name, name = String(req.body.name ?? z.name).trim(), state = String(req.body.state ?? z.state).toUpperCase();
  if (!validText(name, 80) || !BRAZILIAN_STATES.has(state)) return res.status(400).json({ error: 'Dados inválidos.' });
  if (db.zones.some(x => x.id !== z.id && x.name.toLowerCase() === name.toLowerCase())) return res.status(409).json({ error: 'Zona já cadastrada.' });
  z.name = name; z.state = state;
  db.sellers.forEach(s => { s.zones = s.zones.map(n => n === oldName ? name : n); });
  Object.values(db.sessions).forEach(s => { if (s.city === oldName) s.city = name; });
  res.json(z);
});
app.delete('/api/admin/zones/:id', (req, res) => {
  const z = db.zones.find(x => x.id === Number(req.params.id));
  if (!z) return res.status(404).json({ error: 'Zona não encontrada.' });
  if (db.sellers.some(s => s.zones.includes(z.name))) return res.status(409).json({ error: 'Remova a associação com vendedores antes de excluir.' });
  db.zones = db.zones.filter(x => x.id !== z.id);
  Object.values(db.sessions).forEach(s => {
    if (s.city === z.name) { s.city = null; s.state = 'city'; s.paused = false; }
  });
  res.json({ ok: true });
});
app.post('/api/admin/sellers', (req, res) => {
  const { name, phone, zones } = req.body, digits = normalizePhone(phone);
  if (!validText(name, 100) || !digits || !validSellerZones(zones)) return res.status(400).json({ error: 'Informe nome, telefone brasileiro e ao menos uma zona válida.' });
  const seller = { id: nextId(db.sellers), name: name.trim(), phone: digits, zones, active: true }; db.sellers.push(seller); res.status(201).json(seller);
});
app.patch('/api/admin/sellers/:id', (req, res) => {
  const s = db.sellers.find(x => x.id === Number(req.params.id));
  if (!s) return res.status(404).json({ error: 'Vendedor não encontrado.' });
  const name = String(req.body.name ?? s.name).trim(), phone = req.body.phone ? normalizePhone(req.body.phone) : s.phone;
  const zones = req.body.zones ?? s.zones;
  if (!validText(name, 100) || !phone || !validSellerZones(zones)) return res.status(400).json({ error: 'Dados inválidos.' });
  s.name = name; s.phone = phone; s.zones = zones; if (req.body.active !== undefined) s.active = Boolean(req.body.active); res.json(s);
});
app.delete('/api/admin/sellers/:id', (req, res) => {
  const id = Number(req.params.id), s = db.sellers.find(x => x.id === id);
  if (!s) return res.status(404).json({ error: 'Vendedor não encontrado.' });
  db.sellers = db.sellers.filter(x => x.id !== id); res.json({ ok: true });
});

// Tarifas Meta e campanhas (sempre demonstrativas até integração oficial).
app.post('/api/admin/meta-prices', (req, res) => {
  const { category, description, price } = req.body, value = Number(price);
  if (!validText(category, 60) || !validText(description, 200) || !Number.isFinite(value) || value < 0 || value > 10000) return res.status(400).json({ error: 'Tarifa inválida.' });
  const item = { id: nextId(db.metaPrices), category: category.trim(), description: description.trim(), price: value }; db.metaPrices.push(item); res.status(201).json(item);
});
app.patch('/api/admin/meta-prices/:id', (req, res) => {
  const p = db.metaPrices.find(x => x.id === Number(req.params.id));
  if (!p) return res.status(404).json({ error: 'Tarifa não encontrada.' });
  const value = Number(req.body.price ?? p.price);
  if (!validText(req.body.category ?? p.category, 60) || !validText(req.body.description ?? p.description, 200) || !Number.isFinite(value) || value < 0 || value > 10000) return res.status(400).json({ error: 'Dados inválidos.' });
  p.category = String(req.body.category ?? p.category).trim(); p.description = String(req.body.description ?? p.description).trim(); p.price = value; res.json(p);
});
app.delete('/api/admin/meta-prices/:id', (req, res) => {
  const id = Number(req.params.id);
  if (!db.metaPrices.some(x => x.id === id)) return res.status(404).json({ error: 'Tarifa não encontrada.' });
  if (db.metaPrices.length <= 1) return res.status(409).json({ error: 'Mantenha ao menos uma tarifa.' });
  db.metaPrices = db.metaPrices.filter(x => x.id !== id); res.json({ ok: true });
});
app.post('/api/admin/campaigns', (req, res) => {
  const ids = Array.isArray(req.body.customerIds) ? req.body.customerIds.map(Number) : [];
  const message = String(req.body.message || '').trim();
  if (!ids.length || ids.length > 500 || !message || message.length > 1000) return res.status(400).json({ error: 'Selecione clientes e informe uma mensagem de até 1000 caracteres.' });
  const recipients = db.customers.filter(c => ids.includes(c.id));
  const campaign = { id: 'CMP-' + String(db.campaigns.length + 1).padStart(4, '0'), message, recipients: recipients.length, createdAt: new Date().toISOString(), mode: 'simulação' };
  db.campaigns.push(campaign);
  recipients.forEach(c => log(c.phone, 'bot', `[SIMULAÇÃO DE CAMPANHA] ${message}`));
  res.status(201).json(campaign);
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status || 500;
  if (process.env.NODE_ENV !== 'test') console.error(err);
  res.status(status).json({ error: status === 500 ? 'Erro interno do servidor.' : err.message });
});

module.exports = app;
