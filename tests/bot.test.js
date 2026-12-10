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

test('telefone local é normalizado para 55', () => {
  handleMessage('11999990001', 'oi');
  expect(db.sessions['5511999990001'].state).toBe('city');
});

test('cumprimento na tela de cidades repete a lista sem erro', () => {
  handleMessage(P, 'oi');
  const r = handleMessage(P, 'bom dia')[0];
  expect(r).toContain('selecione a sua cidade');
  expect(r).not.toContain('Não encontrei');
});

test('sessão guarda apenas o nome da cidade', () => {
  handleMessage(P, 'oi');
  handleMessage(P, '1');
  expect(db.sessions[P].city).toBe('Jundiaí');
  expect(db.sessions[P]).not.toHaveProperty('seller');
});

test('contato sem vendedor ativo abre ticket geral sem número fictício', () => {
  db.sellers.find(s => s.id === 1).active = false;
  handleMessage(P, 'oi');
  handleMessage(P, '1');
  const r = handleMessage(P, '1')[0];
  expect(r).toContain('não há vendedor ativo');
  expect(r).toContain('nossa equipe retornará');
  expect(r).not.toContain('5511900000000');
  expect(db.tickets).toHaveLength(1);
});

test('rodízio distribui vendedores ativos e mantém o mesmo cliente', () => {
  db.sellers.push({ id: 90, name: 'Paulo', phone: '11977770000', zones: ['Jundiaí'], active: true });
  handleMessage(P, 'oi');
  handleMessage(P, '1');
  const first = handleMessage(P, '1')[0];
  expect(first).toContain('Carlos');
  const other = '5511999990099';
  handleMessage(other, 'oi');
  handleMessage(other, '1');
  const second = handleMessage(other, '1')[0];
  expect(second).toContain('Paulo');
  expect(handleMessage(P, '1')[0]).toContain('Carlos');
});

test('contato novo reutiliza ticket não resolvido', () => {
  handleMessage(P, 'oi'); handleMessage(P, '1');
  handleMessage(P, '1');
  handleMessage(P, '1');
  expect(db.tickets).toHaveLength(1);
});

test('resposta de atendente pausa e menu retoma o bot', () => {
  const { pauseAutoReplies, resumeAutoReplies } = require('../src/bot');
  handleMessage(P, 'oi'); handleMessage(P, '1'); handleMessage(P, '1');
  pauseAutoReplies(P);
  expect(handleMessage(P, '2')[0]).toContain('atendente humano');
  expect(handleMessage(P, 'menu')[0]).toContain('Falar com vendedor');
  resumeAutoReplies(P);
});

test('zona renomeada atualiza o contato e zona excluída volta para a cidade', () => {
  handleMessage(P, 'oi'); handleMessage(P, '1');
  db.zones.find(z => z.name === 'Jundiaí').name = 'Várzea Paulista';
  db.sellers.find(s => s.id === 1).zones = ['Várzea Paulista'];
  db.sessions[P].city = 'Várzea Paulista';
  expect(handleMessage(P, '1')[0]).toContain('Várzea Paulista');
  db.zones = db.zones.filter(z => z.name !== 'Várzea Paulista');
  db.sessions[P].city = null;
  db.sessions[P].state = 'city';
  expect(handleMessage(P, 'Várzea Paulista')[0]).toContain('Não encontrei essa cidade');
});

test('formata fixos e celulares com DDI', () => {
  const { formatBrazilianPhone } = require('../src/phone');
  expect(formatBrazilianPhone('1133334444')).toBe('+55 (11) 3333-4444');
  expect(formatBrazilianPhone('5511988880001')).toBe('+55 (11) 98888-0001');
});
