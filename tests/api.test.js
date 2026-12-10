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
