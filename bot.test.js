const db = require('../src/data');
const { handleMessage } = require('../src/bot');
const P = '5511999990001';
beforeEach(() => db.reset());

test('menu inicial', () => expect(handleMessage(P, 'oi')[0]).toMatch(/Lago Azul/));
test('status do pedido do próprio cliente', () => {
  handleMessage(P, '1');
  expect(handleMessage(P, 'PED-1001')[0]).toMatch(/Em rota de entrega/);
});
test('não revela pedido de outro cliente', () => {
  handleMessage(P, '1');
  expect(handleMessage(P, 'PED-1003')[0]).toMatch(/Não encontrei/);
});
test('boleto e catálogo', () => {
  expect(handleMessage(P, '2')[0]).toMatch(/BOL-501/);
  expect(handleMessage(P, '3')[0]).toMatch(/Água mineral/);
});
test('reclamação abre ticket e silencia o bot', () => {
  handleMessage(P, '4');
  expect(handleMessage(P, 'Entrega atrasada')[0]).toMatch(/TCK-0001/);
  expect(handleMessage(P, 'alguém aí?')).toEqual([]);
  expect(db.tickets[0].type).toBe('Reclamação');
});
test('número desconhecido não consulta pedidos', () => {
  expect(handleMessage('5500000000000', '1')[0]).toMatch(/não identifiquei/i);
});
test('texto vazio lança erro', () => expect(() => handleMessage(P, '  ')).toThrow());
