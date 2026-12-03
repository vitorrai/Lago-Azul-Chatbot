const request = require('supertest');
const app = require('../src/app');
const db = require('../src/data');
beforeEach(() => db.reset());
const say = (phone, text) => request(app).post('/api/chat').send({ phone, text }).expect(200);

test('fluxo completo cliente -> admin -> cliente', async () => {
  const phone = '5511999990002';
  await say(phone, 'oi'); await say(phone, '2'); await say(phone, '1');
  const tickets = (await request(app).get('/api/admin/tickets')).body;
  expect(tickets).toHaveLength(1);
  await request(app).patch(`/api/admin/tickets/${tickets[0].id}`).send({ status: 'em_atendimento' }).expect(200);
  await request(app).post(`/api/admin/conversations/${phone}/reply`).send({ text: 'Olá, posso ajudar?' }).expect(200);
  const msgs = (await request(app).get('/api/chat/' + phone)).body;
  expect(msgs.at(-1)).toMatchObject({ from: 'agent', text: 'Olá, posso ajudar?' });
  expect((await request(app).get('/api/admin/stats')).body.ticketsEmAtendimento).toBe(1);
});
test('validações', async () => {
  await request(app).post('/api/chat').send({}).expect(400);
  await request(app).patch('/api/admin/tickets/X').send({ status: 'resolvido' }).expect(404);
  await request(app).post('/api/admin/conversations/1/reply').send({ text: '' }).expect(400);
});
