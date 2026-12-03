const db = require('./data');
const brl = v => 'R$ ' + v.toFixed(2).replace('.', ',');
const norm = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// Cidades atendidas e vendedor responsável (fictícios)
const CITIES = [
  { name: 'Jundiaí', seller: 'Carlos', phone: '5511988880001' },
  { name: 'Campinas', seller: 'Mariana', phone: '5519988880002' },
  { name: 'Itatiba', seller: 'Rafael', phone: '5511988880003' },
  { name: 'Louveira', seller: 'Fernanda', phone: '5519988880004' },
  { name: 'Vinhedo', seller: 'Ricardo', phone: '5519988880005' }
];
const fmtPhone = p => `+${p.slice(0, 2)} (${p.slice(2, 4)}) ${p.slice(4, 9)}-${p.slice(9)}`;
const CITY_LIST = 'Olá! Bem-vindo à *Lago Azul Distribuição* 💧\nPara começar, selecione a sua cidade (digite o número):\n' +
  CITIES.map((c, i) => `${i + 1}️⃣ ${c.name}`).join('\n');
const menuFor = city => `Ótimo! Atendimento para *${city.name}*.\nO que você precisa?\n1️⃣ Falar com vendedor\n2️⃣ Ver catálogo\n\n(Digite *cidade* para trocar de cidade)`;

const log = (phone, from, text) => {
  (db.conversations[phone] = db.conversations[phone] || []).push({ from, text, at: new Date().toISOString() });
};
const findCustomer = phone => db.customers.find(c => c.phone === phone);

function openTicket(phone, type, summary) {
  const c = findCustomer(phone);
  const t = { id: 'TCK-' + String(db.tickets.length + 1).padStart(4, '0'), phone, name: c ? c.name : 'Não identificado',
    type, summary, status: 'aberto', createdAt: new Date().toISOString() };
  db.tickets.push(t);
  return t;
}

function respond(phone, text) {
  const fresh = !db.sessions[phone];
  const s = db.sessions[phone] = db.sessions[phone] || { state: 'city' };
  const t = norm(text);

  if (fresh) return [CITY_LIST]; // primeira mensagem: sempre pergunta a cidade
  if (t === 'cidade') { s.state = 'city'; s.city = null; return [CITY_LIST]; }

  if (s.state === 'city') {
    const city = CITIES[Number(t) - 1] || CITIES.find(c => norm(c.name) === t);
    if (!city) return ['Não encontrei essa cidade 😅\n\n' + CITY_LIST];
    s.city = city; s.state = 'menu';
    return [menuFor(city)];
  }
  if (['menu', '0', 'oi', 'ola'].includes(t)) { s.state = 'menu'; return [menuFor(s.city)]; }

  if (t === '1') {
    const tk = openTicket(phone, 'Contato com vendedor', `Cliente de ${s.city.name} recebeu o contato do vendedor ${s.city.seller}`);
    return [`Fale direto com o vendedor *${s.city.seller}* (${s.city.name}):\n📞 ${fmtPhone(s.city.phone)}\n💬 https://wa.me/${s.city.phone}\n\nProtocolo: *${tk.id}*\nDigite *menu* para voltar ao início.`];
  }
  if (t === '2') {
    return ['*Catálogo*\n' + db.products.map(p => `• ${p.name} — ${brl(p.price)}`).join('\n') + '\n\nDigite *1* para falar com o vendedor ou *menu* para voltar.'];
  }
  return ['Não entendi 😅\n\n' + menuFor(s.city)];
}

function handleMessage(phone, text) {
  if (!phone || !String(text || '').trim()) throw new Error('phone e text são obrigatórios');
  log(phone, 'client', text);
  const replies = respond(phone, text);
  replies.forEach(r => log(phone, 'bot', r));
  return replies;
}
module.exports = { handleMessage, CITIES, log };
