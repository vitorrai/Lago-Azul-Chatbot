const db = require('./data');
const { normalizeBrazilianPhone, formatBrazilianPhone } = require('./phone');

const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
const norm = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const findCustomer = phone => db.customers.find(c => c.phone === phone);
const activeSellersFor = cityName => db.sellers.filter(s => s.active && s.zones.includes(cityName));

function selectSeller(phone, cityName) {
  const sellers = activeSellersFor(cityName);
  if (!sellers.length) return null;
  const assigned = db.sellerAssignments[phone];
  if (assigned) {
    const current = sellers.find(s => s.id === assigned);
    if (current) return current;
  }
  const next = db.sellerRoundRobin[cityName] || 0;
  const seller = sellers[next % sellers.length];
  db.sellerRoundRobin[cityName] = (next + 1) % sellers.length;
  db.sellerAssignments[phone] = seller.id;
  return seller;
}

const cityList = () => 'Olá! Bem-vindo à *Lago Azul Distribuição* 💧\nPara começar, selecione a sua cidade (digite o número):\n' +
  db.zones.map((zone, i) => `${i + 1}️⃣ ${zone.name}`).join('\n');

const menuFor = cityName => `Ótimo! Atendimento para *${cityName}*.\nO que você precisa?\n1️⃣ Falar com vendedor\n2️⃣ Ver catálogo\n\n(Digite *cidade* para trocar de cidade)`;

const log = (phone, from, text) => {
  (db.conversations[phone] = db.conversations[phone] || []).push({ from, text, at: new Date().toISOString() });
};

function findUnresolvedTicket(phone) {
  return db.tickets.find(t => t.phone === phone && t.status !== 'resolvido');
}

function openTicket(phone, type, summary) {
  const existing = findUnresolvedTicket(phone);
  if (existing) return existing;
  const c = findCustomer(phone);
  const t = {
    id: 'TCK-' + String(db.tickets.length + 1).padStart(4, '0'),
    phone,
    name: c ? c.name : 'Não identificado',
    type,
    summary,
    status: 'aberto',
    createdAt: new Date().toISOString()
  };
  db.tickets.push(t);
  return t;
}

function pauseAutoReplies(phone) {
  if (!db.sessions[phone]) db.sessions[phone] = { state: 'city', lastActivityAt: Date.now() };
  db.sessions[phone].paused = true;
  const ticket = findUnresolvedTicket(phone);
  if (ticket) ticket.status = 'em_atendimento';
}

function resumeAutoReplies(phone) {
  if (db.sessions[phone]) db.sessions[phone].paused = false;
}

function respond(phone, text) {
  const fresh = !db.sessions[phone];
  const s = db.sessions[phone] = db.sessions[phone] || { state: 'city', lastActivityAt: Date.now() };
  const t = norm(text);

  if (!fresh && Date.now() - (s.lastActivityAt || 0) > 24 * 60 * 60 * 1000) {
    db.sessions[phone] = { state: 'city', lastActivityAt: Date.now() };
    return [cityList()];
  }
  s.lastActivityAt = Date.now();
  if (fresh) return [cityList()];

  if (t === 'menu' && s.paused) {
    s.paused = false;
    if (typeof s.city === 'string' && db.zones.some(z => z.name === s.city)) {
      s.state = 'menu';
      return [menuFor(s.city)];
    }
    s.state = 'city';
    s.city = null;
    return [cityList()];
  }

  if (t === 'cidade') {
    s.state = 'city';
    s.city = null;
    s.paused = false;
    return [cityList()];
  }

  if (s.paused) {
    return ['Seu atendimento está com um atendente humano. Aguarde a resposta da equipe.\n\nEnquanto estiver em atendimento, digite *menu* para retomar o atendimento automático.'];
  }

  if (s.state === 'city') {
    if (['oi', 'ola', 'bom dia', 'boa tarde', 'boa noite'].includes(t)) return [cityList()];
    const city = db.zones[Number(t) - 1] || db.zones.find(z => norm(z.name) === t);
    if (!city) return ['Não encontrei essa cidade 😅\n\n' + cityList()];
    s.city = city.name;
    s.state = 'menu';
    return [menuFor(city.name)];
  }

  if (['menu', '0', 'oi', 'ola', 'bom dia', 'boa tarde', 'boa noite'].includes(t)) {
    s.state = 'menu';
    return [menuFor(s.city)];
  }

  if (typeof s.city !== 'string' || !db.zones.some(z => z.name === s.city)) {
    s.state = 'city';
    s.city = null;
    return ['Essa cidade não está mais disponível.\n\n' + cityList()];
  }

  if (t === '1') {
    const seller = selectSeller(phone, s.city);
    if (!seller) {
      const tk = openTicket(phone, 'Contato com vendedor', `Cliente de ${s.city} aguarda contato da equipe geral`);
      return [`No momento não há vendedor ativo para *${s.city}*.\nAbrimos o ticket *${tk.id}* e nossa equipe retornará em breve.\n\nDigite *menu* para voltar ao início.`];
    }
    const sellerPhone = normalizeBrazilianPhone(seller.phone);
    const tk = openTicket(phone, 'Contato com vendedor', `Cliente de ${s.city} recebeu o contato do vendedor ${seller.name}`);
    return [`Fale direto com o vendedor *${seller.name}* (${s.city}):\n📞 ${formatBrazilianPhone(sellerPhone)}\n💬 https://wa.me/${sellerPhone}\n\nProtocolo: *${tk.id}*\nDigite *menu* para voltar ao início.`];
  }
  if (t === '2') {
    return ['*Catálogo*\n' + db.products.map(p => `• ${p.name} — ${brl(p.price)}`).join('\n') + '\n\nDigite *1* para falar com o vendedor ou *menu* para voltar.'];
  }
  return ['Não entendi 😅\n\n' + menuFor(s.city)];
}

function handleMessage(phone, text) {
  if (!phone || !String(text || '').trim()) throw new Error('phone e text são obrigatórios');
  let normalizedPhone;
  try {
    normalizedPhone = normalizeBrazilianPhone(phone);
  } catch (_) {
    throw new Error('Telefone inválido');
  }
  if (String(text).length > 2000) throw new Error('Mensagem muito longa');
  log(normalizedPhone, 'client', String(text).trim());
  const replies = respond(normalizedPhone, String(text).trim());
  replies.forEach(r => log(normalizedPhone, 'bot', r));
  return replies;
}

function getCities() {
  return db.zones.map(zone => {
    const seller = db.sellers.find(s => s.active && s.zones.includes(zone.name));
    return { name: zone.name, seller: seller?.name || null, phone: seller ? normalizeBrazilianPhone(seller.phone) : null };
  });
}

module.exports = { handleMessage, getCities, log, pauseAutoReplies, resumeAutoReplies };
