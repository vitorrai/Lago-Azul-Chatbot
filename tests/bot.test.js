const db = require('../src/data');
const { handleMessage } = require('../src/bot');
const P = '5511999990001';
beforeEach(() => db.reset());

test('primeira mensagem, qualquer que seja, mostra a seleção de cidades', () => {
  const r = handleMessage(P, 'bom dia');
  expect(r[0]).toMatch(/selecione a sua cidade/);
  expect(r[0]).toMatch(/Jundiaí/);
});
test('escolher cidade pelo número mostra vendedor e catálogo', () => {
  handleMessage(P, 'oi');
  const r = handleMessage(P, '2')[0];
  expect(r).toMatch(/Campinas/);
  expect(r).toMatch(/Falar com vendedor/);
  expect(r).toMatch(/Ver catálogo/);
});
test('escolher cidade pelo nome, sem acento', () => {
  handleMessage(P, 'oi');
  expect(handleMessage(P, 'jundiai')[0]).toMatch(/Jundiaí/);
});
test('cidade inválida repete a lista', () => {
  handleMessage(P, 'oi');
  expect(handleMessage(P, 'Marte')[0]).toMatch(/Não encontrei/);
});
test('catálogo', () => {
  handleMessage(P, 'oi'); handleMessage(P, '1');
  expect(handleMessage(P, '2')[0]).toMatch(/Água mineral/);
});
test('falar com vendedor envia o contato da cidade e registra o ticket', () => {
  handleMessage(P, 'oi'); handleMessage(P, '1');
  const r = handleMessage(P, '1')[0];
  expect(r).toMatch(/Carlos/);
  expect(r).toMatch(/\+55 \(11\) 98888-0001/);
  expect(r).toMatch(/wa\.me\/5511988880001/);
  expect(db.tickets[0].summary).toMatch(/Jundiaí/);
});
test('contato do vendedor muda conforme a cidade', () => {
  handleMessage(P, 'oi'); handleMessage(P, '2');
  expect(handleMessage(P, '1')[0]).toMatch(/Mariana[\s\S]*\(19\)/);
});
test('"cidade" permite trocar de cidade', () => {
  handleMessage(P, 'oi'); handleMessage(P, '1');
  expect(handleMessage(P, 'cidade')[0]).toMatch(/selecione a sua cidade/);
});
test('texto vazio lança erro', () => expect(() => handleMessage(P, '  ')).toThrow());
