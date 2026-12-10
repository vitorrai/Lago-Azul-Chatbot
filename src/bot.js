const db = require('./data');
const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
const norm = s => String(s).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

const getCities = () => db.zones.map(zone => {
  const seller = db.sellers.find(s => s.active && s.zones.includes(zone.name));
  return { name: zone.name, seller: seller?.name || 'Equipe Geral', phone: seller?.phone || '5511900000000' };
});
const fmtPhone = p => `+${p.slice(0, 2)} (${p.slice(2, 4)}) ${p.slice(4, 9)}-${p.slice(9)}`;
const cityList = () => 'Olá! Bem-vindo à *Lago Azul Distribuição* 💧\nPara começar, selecione a sua cidade (digite o número):\n' +
  getCities().map((c, i) => `${i + 1}️⃣ ${c.name}`).join('\n');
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
  const cities = getCities();
  const fresh = !db.sessions[phone];
  const s = db.sessions[phone] = db.sessions[phone] || { state: 'city', lastActivityAt: Date.now() };
  const t = norm(text);
  // Sessões de conversa expiram após 24 horas sem interação (configuração demonstrativa).
  if (!fresh && Date.now() - (s.lastActivityAt || 0) > 24 * 60 * 60 * 1000) {
    delete db.sessions[phone];
    db.sessions[phone] = { state: 'city', lastActivityAt: Date.now() };
    return [cityList()];
  }
  s.lastActivityAt = Date.now();
  if (fresh) return [cityList()];
  if (t === 'cidade') { s.state = 'city'; s.city = null; return [cityList()]; }

  if (s.state === 'city') {
    const city = cities[Number(t) - 1] || cities.find(c => norm(c.name) === t);
    if (!city) return ['Não encontrei essa cidade 😅\n\n' + cityList()];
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
  if (String(phone).length > 20 || !/^\+?\d{8,15}$/.test(String(phone))) throw new Error('Telefone inválido');
  if (String(text).length > 2000) throw new Error('Mensagem muito longa');
  log(phone, 'client', String(text).trim());
  const replies = respond(phone, String(text).trim());
  replies.forEach(r => log(phone, 'bot', r));
  return replies;
}
module.exports = { handleMessage, getCities, log };
