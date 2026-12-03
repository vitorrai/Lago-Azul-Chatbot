// Dados fictícios em memória. reset() restaura o estado inicial (usado nos testes).
const seed = () => ({
  customers: [
    { id: 1, name: 'Mercado Bom Preço', phone: '5511999990001', cnpj: '12.345.678/0001-90' },
    { id: 2, name: 'Restaurante Sabor da Serra', phone: '5511999990002', cnpj: '23.456.789/0001-01' },
    { id: 3, name: 'Padaria Pão Quente', phone: '5511999990003', cnpj: '34.567.890/0001-12' }
  ],
  products: [
    { sku: 'AG-20L', name: 'Água mineral galão 20L', price: 14.9 },
    { sku: 'AG-500', name: 'Água mineral 500ml (fardo c/12)', price: 17.5 },
    { sku: 'RF-2L', name: 'Refrigerante 2L (fardo c/6)', price: 38.9 },
    { sku: 'SC-1L', name: 'Suco integral 1L (caixa c/12)', price: 64.0 },
    { sku: 'CV-350', name: 'Cerveja lata 350ml (fardo c/12)', price: 42.0 }
  ],
  orders: [
    { id: 'PED-1001', customerId: 1, status: 'Em rota de entrega', eta: 'Hoje até 18h', total: 1245.5 },
    { id: 'PED-1002', customerId: 1, status: 'Entregue', eta: 'Entregue em 18/11', total: 580.0 },
    { id: 'PED-1003', customerId: 2, status: 'Em separação', eta: 'Amanhã até 12h', total: 932.8 },
    { id: 'PED-1004', customerId: 3, status: 'Aguardando pagamento', eta: 'Após confirmação', total: 310.2 }
  ],
  boletos: [
    { id: 'BOL-501', customerId: 1, valor: 1245.5, vencimento: '2026-12-10', linha: '23793.38128 60000.000003 00000.000408 1 98760000124550' },
    { id: 'BOL-502', customerId: 2, valor: 932.8, vencimento: '2026-12-05', linha: '23793.38128 60000.000003 00000.000509 2 98750000093280' },
    { id: 'BOL-503', customerId: 3, valor: 310.2, vencimento: '2026-12-01', linha: '23793.38128 60000.000003 00000.000610 3 98730000031020' }
  ],
  conversations: {}, // phone -> [{from, text, at}]
  sessions: {},      // phone -> {state}
  tickets: []
});
const db = seed();
db.reset = () => { const s = seed(); Object.keys(s).forEach(k => { db[k] = s[k]; }); };
module.exports = db;
