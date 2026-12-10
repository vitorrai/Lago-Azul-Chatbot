process.env.NODE_ENV = 'production';
process.env.ADMIN_USERNAME = 'testadmin';
process.env.ADMIN_PASSWORD = 'Senha-Segura-Producao-2026!';
process.env.SESSION_SECRET = 'producao-session-secret-longo-suficiente-123456789';

const request = require('supertest');
const app = require('../src/app');
const db = require('../src/data');

beforeEach(() => db.reset());

test('rotas públicas sensíveis exigem login em produção', async () => {
  await request(app).get('/api/customers').expect(401);
  await request(app).get('/api/chat/5511999990001').expect(401);
  await request(app).post('/api/chat').send({ phone: '5511999990001', text: 'oi' }).expect(401);
});

test('chat autenticado exige CSRF e funciona para administrador', async () => {
  const agent = request.agent(app);
  const login = await agent.post('/api/auth/login').set('x-forwarded-proto', 'https').send({
    username: 'testadmin',
    password: 'Senha-Segura-Producao-2026!'
  }).expect(200);
  const cookie = login.headers['set-cookie'][0].split(';')[0];
  await agent.get('/api/customers').set('x-forwarded-proto', 'https').set('Cookie', cookie).expect(200);
  await agent.post('/api/chat').set('x-forwarded-proto', 'https').set('Cookie', cookie).send({ phone: '5511999990001', text: 'oi' }).expect(403);
  await agent.post('/api/chat')
    .set('x-forwarded-proto', 'https')
    .set('Cookie', cookie)
    .set('x-csrf-token', login.body.csrfToken)
    .send({ phone: '5511999990001', text: 'oi' })
    .expect(200);
  await agent.get('/api/chat/5511999990001').set('x-forwarded-proto', 'https').set('Cookie', cookie)
    .expect(200);
});
