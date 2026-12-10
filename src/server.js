require('dotenv').config();
const app = require('./app');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const server = app.listen(PORT, HOST, () => {
  console.log(`Lago Azul ChatBot no ar: http://localhost:${PORT}`);
  console.log(`Painel administrativo: http://localhost:${PORT}/admin.html`);
  console.log(`Simulador do cliente: http://localhost:${PORT}/whatsapp.html`);
});
const shutdown = () => {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), Number(process.env.SHUTDOWN_TIMEOUT_MS) || 10000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
