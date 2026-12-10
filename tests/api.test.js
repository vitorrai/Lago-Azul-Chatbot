process.env.NODE_ENV = 'test';
process.env.ADMIN_USERNAME = 'testadmin';
process.env.ADMIN_PASSWORD = 'Senha-Segura-Teste-2026!';
process.env.SESSION_SECRET = 'test-session-secret-that-is-long-enough-123456789';
const request = require('supertest');
const app = require('../src/app');
const db = require('../src/data');
let agent, csrf;
beforeEach(async () => {
  db.reset();
  agent = request.agent(app);
  const login = await agent.post('/api/auth/login').send({ username: 'testadmin', password: 'Senha-Segura-Teste-2026!' }).expect(200);
  csrf = login.body.csrfToken;
});
const say = (phone, text) => request(app).post('/api/chat').send({ phone, text }).expect(200);
const admin = (method, url) => agent[method](url).set('x-csrf-token', csrf);

test('rotas administrativas exigem autenticação', async () => {
  await request(app).get('/api/admin/stats').expect(401);
});
test('login inválido é recusado', async () => {
  await request(app).post('/api/auth/login').send({ username: 'testadmin', password: 'errada' }).expect(401);
});
test('fluxo completo cliente -> admin -> cliente', async () => {
  const phone = '5511999990002';
  await say(phone, 'oi'); await say(phone, '2'); await say(phone, '1');
  const tickets = (await admin('get', '/api/admin/tickets')).body;
  expect(tickets).toHaveLength(1);
  await admin('patch', `/api/admin/tickets/${tickets[0].id}`).send({ status: 'em_atendimento' }).expect(200);
  await admin('post', `/api/admin/conversations/${phone}/reply`).send({ text: 'Olá, posso ajudar?' }).expect(200);
  const msgs = (await request(app).get('/api/chat/' + phone)).body;
  expect(msgs.at(-1)).toMatchObject({ from: 'agent', text: 'Olá, posso ajudar?' });
  expect((await admin('get', '/api/admin/stats')).body.ticketsEmAtendimento).toBe(1);
});
test('proteção CSRF bloqueia alteração sem token', async () => {
  await agent.post('/api/admin/conversations/5511999990001/reply').send({ text: 'teste' }).expect(403);
});
test('validações', async () => {
  await request(app).post('/api/chat').send({}).expect(400);
  await admin('patch', '/api/admin/tickets/X').send({ status: 'resolvido' }).expect(404);
  await admin('post', '/api/admin/conversations/1/reply').send({ text: '' }).expect(400);
});
test('overview entrega dados necessários ao painel', async () => {
  const result = await admin('get', '/api/admin/overview').expect(200);
  expect(result.body).toHaveProperty('zones');
  expect(result.body).toHaveProperty('sellers');
  expect(result.body).toHaveProperty('metaPrices');
});

test('contratos administrativos rejeitam zonas e UF inválidas', async () => {
  await admin('post', '/api/admin/zones').send({ name: 'Zona inválida', state: 'XX' }).expect(400);
  await admin('patch', '/api/admin/sellers/1').send({ zones: [] }).expect(400);
});

test('excluir tarifa inexistente retorna 404', async () => {
  await admin('delete', '/api/admin/meta-prices/999').expect(404);
});

test('cliente pode ser cadastrado, editado e excluído', async () => {
  const created = await admin('post', '/api/admin/customers').send({
    name: 'Cliente Novo', phone: '(11) 97777-1234', cnpj: '00.000.000/0001-00'
  }).expect(201);
  expect(created.body.phone).toBe('5511977771234');
  await admin('patch', `/api/admin/customers/${created.body.id}`).send({ name: 'Cliente Editado', phone: '1133334444' }).expect(200);
  await admin('delete', `/api/admin/customers/${created.body.id}`).expect(200);
});

test('cliente rejeita telefone brasileiro inválido', async () => {
  await admin('post', '/api/admin/customers').send({ name: 'Inválido', phone: '123' }).expect(400);
  await admin('post', '/api/admin/customers').send({ name: 'Inválido', phone: '5511777' }).expect(400);
});

test('vendedor pode ser cadastrado, editado e excluído', async () => {
  const created = await admin('post', '/api/admin/sellers').send({
    name: 'Novo Vendedor', phone: '11966665555', zones: ['Jundiaí']
  }).expect(201);
  expect(created.body.phone).toBe('5511966665555');
  await admin('patch', `/api/admin/sellers/${created.body.id}`).send({
    name: 'Vendedor Editado', phone: '5511966665555', zones: ['Jundiaí'], active: false
  }).expect(200);
  await admin('delete', `/api/admin/sellers/${created.body.id}`).expect(200);
});

test('zona pode ser cadastrada, renomeada e excluída', async () => {
  const created = await admin('post', '/api/admin/zones').send({ name: 'Mogi Guaçu', state: 'SP' }).expect(201);
  await admin('patch', `/api/admin/zones/${created.body.id}`).send({ name: 'Mogi Mirim', state: 'SP' }).expect(200);
  await admin('delete', `/api/admin/zones/${created.body.id}`).expect(200);
});

test('tarifa pode ser cadastrada, editada e excluída', async () => {
  const created = await admin('post', '/api/admin/meta-prices').send({
    category: 'Teste', description: 'Tarifa de teste', price: 0.04
  }).expect(201);
  await admin('patch', `/api/admin/meta-prices/${created.body.id}`).send({ price: 0.05 }).expect(200);
  await admin('delete', `/api/admin/meta-prices/${created.body.id}`).expect(200);
});

test('campanha é registrada em modo simulação', async () => {
  const campaign = await admin('post', '/api/admin/campaigns').send({
    customerIds: [1, 2], message: 'Mensagem demonstrativa'
  }).expect(201);
  expect(campaign.body.mode).toBe('simulação');
  expect(campaign.body.recipients).toBe(2);
  expect(db.conversations['5511999990001'].at(-1).text).toContain('SIMULAÇÃO DE CAMPANHA');
});

test('resposta de atendente pausa o bot e resolução retoma', async () => {
  const phone = '5511999990003';
  await say(phone, 'oi'); await say(phone, '1'); await say(phone, '1');
  await admin('post', `/api/admin/conversations/${phone}/reply`).send({ text: 'Olá!' }).expect(200);
  expect(db.sessions[phone].paused).toBe(true);
  const ticket = db.tickets.find(t => t.phone === phone);
  await admin('patch', `/api/admin/tickets/${ticket.id}`).send({ status: 'resolvido' }).expect(200);
  expect(db.sessions[phone].paused).toBe(false);
});

test('estatísticas separam mensagens enviadas e campanhas simuladas', async () => {
  await say('5511999990001', 'oi');
  await admin('post', '/api/admin/conversations/5511999990001/reply').send({ text: 'Resposta' }).expect(200);
  await admin('post', '/api/admin/campaigns').send({ customerIds: [1], message: 'Campanha' }).expect(201);
  const stats = (await admin('get', '/api/admin/stats')).body;
  expect(stats.mensagensBot).toBeGreaterThan(0);
  expect(stats.mensagensAtendente).toBe(1);
  expect(stats.mensagensSimuladas).toBe(1);
});
