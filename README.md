# LagoAzul_ChatBot
Sistema de chatbot para triagem de clientes da Lago Azul Distribuição (demo com dados fictícios em memória).

## Rodar
```
npm install
cp .env.example .env
npm start
```
- Simulador de WhatsApp (cliente): http://localhost:3000/whatsapp.html
- Painel administrativo: http://localhost:3000/admin.html

## Funcionalidades
- Bot: status de pedido, 2ª via de boleto, catálogo, reclamação e transferência para atendente.
- Admin: indicadores, tickets (aberto / em atendimento / resolvido), conversas com resposta do atendente, pedidos.
- Testes: `npm test` (Jest + Supertest). Dados reiniciam ao reiniciar o servidor.
