const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./data');
const { handleMessage, log } = require('./bot');

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

app.get('/api/health', (_, res) => res.json({ ok: true }));

// ---- Lado do cliente (simulador de WhatsApp)
app.get('/api/customers', (_, res) => res.json(db.customers));
app.post('/api/chat', (req, res) => {
  try { res.json({ replies: handleMessage(req.body.phone, req.body.text) }); }
  catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/chat/:phone', (req, res) => res.json(db.conversations[req.params.phone] || []));

// ---- Lado administrativo
app.get('/api/admin/stats', (_, res) => res.json({
  conversas: Object.keys(db.conversations).length,
  mensagens: Object.values(db.conversations).reduce((n, m) => n + m.length, 0),
  ticketsAbertos: db.tickets.filter(t => t.status === 'aberto').length,
  ticketsEmAtendimento: db.tickets.filter(t => t.status === 'em_atendimento').length,
  ticketsResolvidos: db.tickets.filter(t => t.status === 'resolvido').length,
  pedidos: db.orders.length, clientes: db.customers.length
}));
app.get('/api/admin/conversations', (_, res) => res.json(Object.entries(db.conversations).map(([phone, msgs]) => ({
  phone, name: (db.customers.find(c => c.phone === phone) || {}).name || 'Não identificado',
  total: msgs.length, last: msgs[msgs.length - 1], state: (db.sessions[phone] || {}).state
}))));
app.get('/api/admin/tickets', (_, res) => res.json(db.tickets));
app.patch('/api/admin/tickets/:id', (req, res) => {
  const t = db.tickets.find(x => x.id === req.params.id);
  if (!t) return res.status(404).json({ error: 'Ticket não encontrado' });
  if (!['aberto', 'em_atendimento', 'resolvido'].includes(req.body.status)) return res.status(400).json({ error: 'Status inválido' });
  t.status = req.body.status;
  res.json(t);
});
app.post('/api/admin/conversations/:phone/reply', (req, res) => {
  const text = String(req.body.text || '').trim();
  if (!text) return res.status(400).json({ error: 'text é obrigatório' });
  log(req.params.phone, 'agent', text);
  res.json({ ok: true });
});
app.get('/api/admin/orders', (_, res) => res.json(db.orders.map(o => ({ ...o, cliente: db.customers.find(c => c.id === o.customerId).name }))));

module.exports = app;
