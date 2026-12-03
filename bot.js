const db = require('./data');
const brl = v => 'R$ ' + v.toFixed(2).replace('.', ',');
const MENU = `Olá! Sou o assistente da *Lago Azul Distribuição* 💧
Digite o número da opção:
1️⃣ Status do pedido
2️⃣ Segunda via de boleto
3️⃣ Catálogo e preços
4️⃣ Registrar reclamação
5️⃣ Falar com um atendente`;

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
  const s = db.sessions[phone] = db.sessions[phone] || { state: 'menu' };
  const c = findCustomer(phone);
  const t = text.trim().toLowerCase();

  if (['menu', '0', 'oi', 'olá', 'ola'].includes(t)) { s.state = 'menu'; return [MENU]; }
  if (s.state === 'handoff') return []; // atendente humano conduz a conversa

  if (s.state === 'await_order') {
    s.state = 'menu';
    const id = text.trim().toUpperCase();
    const o = db.orders.find(x => x.id === id && c && x.customerId === c.id);
    return [o ? `📦 *${o.id}*\nStatus: ${o.status}\nPrevisão: ${o.eta}\nTotal: ${brl(o.total)}\n\nDigite *menu* para voltar.`
              : 'Não encontrei esse pedido para o seu cadastro. Confira o código (ex: PED-1001) ou digite *5* para falar com um atendente.'];
  }
  if (s.state === 'await_complaint') {
    s.state = 'handoff';
    const tk = openTicket(phone, 'Reclamação', text.trim());
    return [`Registrei sua reclamação (protocolo *${tk.id}*). Um atendente vai responder por aqui. Digite *menu* para voltar ao início.`];
  }

  switch (t) {
    case '1':
      if (!c) return ['Não identifiquei seu cadastro neste número. Digite *5* para falar com um atendente.'];
      s.state = 'await_order';
      return ['Informe o código do pedido (ex: PED-1001). Seus pedidos: ' + db.orders.filter(o => o.customerId === c.id).map(o => o.id).join(', ')];
    case '2': {
      if (!c) return ['Não identifiquei seu cadastro neste número. Digite *5* para falar com um atendente.'];
      const b = db.boletos.filter(x => x.customerId === c.id);
      return [b.map(x => `🧾 *${x.id}* — ${brl(x.valor)} — venc. ${x.vencimento.split('-').reverse().join('/')}\n${x.linha}`).join('\n\n') + '\n\nDigite *menu* para voltar.'];
    }
    case '3':
      return ['*Catálogo*\n' + db.products.map(p => `• ${p.name} — ${brl(p.price)}`).join('\n') + '\n\nDigite *5* para fazer um pedido com um atendente.'];
    case '4':
      s.state = 'await_complaint';
      return ['Sinto muito pelo transtorno. Descreva o problema em uma mensagem:'];
    case '5': {
      s.state = 'handoff';
      const tk = openTicket(phone, 'Atendimento humano', 'Cliente pediu atendente');
      return [`Certo! Chamei um atendente (protocolo *${tk.id}*). Aguarde por aqui. Digite *menu* para voltar ao bot.`];
    }
    default:
      return ['Não entendi 😅\n\n' + MENU];
  }
}

function handleMessage(phone, text) {
  if (!phone || !String(text || '').trim()) throw new Error('phone e text são obrigatórios');
  log(phone, 'client', text);
  const replies = respond(phone, text);
  replies.forEach(r => log(phone, 'bot', r));
  return replies;
}
module.exports = { handleMessage, MENU, log };
