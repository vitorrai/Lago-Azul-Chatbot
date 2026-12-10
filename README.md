# LagoAzul_ChatBot

Chatbot de triagem de clientes da Lago Azul Distribuição, com painel administrativo e simulador de WhatsApp.

**Estágio atual: protótipo.** Os dados são fictícios, ficam em memória e não há conexão com o WhatsApp.

## Requisitos
- Node.js 20 ou superior
- npm

## Como rodar
1. Clone o repositório e entre na pasta.
2. Instale as dependências: `npm install`
3. Crie o arquivo de configuração: `cp .env.example .env` (no Prompt de Comando do Windows: `copy .env.example .env`)
4. No `.env`, defina:
   - `ADMIN_USERNAME`: usuário do painel
   - `ADMIN_PASSWORD`: senha com pelo menos 16 caracteres (sem ela o login não funciona)
   - `SESSION_SECRET`: texto aleatório com pelo menos 32 caracteres
5. Inicie: `npm start` (ou `npm run dev` para reiniciar a cada alteração)

Nunca envie o arquivo `.env` ao Git.

## Endereços
- Painel: http://localhost:3000/admin.html
- Simulador do cliente: http://localhost:3000/whatsapp.html
- Saúde da API: http://localhost:3000/api/health

No GitHub Codespaces, use o endereço da porta 3000 na aba **Ports**.

## Fluxo do bot
1. A primeira mensagem mostra a lista de cidades.
2. O cliente escolhe pelo número ou pelo nome.
3. O menu oferece:
   - **1, falar com vendedor:** envia o contato do vendedor da cidade e abre um ticket.
   - **2, ver catálogo:** lista produtos e preços.
4. `cidade` volta à escolha de cidade. Depois de escolhida a cidade, `menu`, `0`, `oi` ou `olá` mostram o menu.

A conversa recomeça após 24 horas sem interação.

## Painel administrativo
- **Dashboard:** indicadores, atendimentos recentes e tickets (aberto, em atendimento, resolvido).
- **Simulador WhatsApp:** envia mensagens como cliente ou como atendente.
- **Campanhas:** simulação, sem envio real.
- **Clientes, Vendedores e Zonas Comerciais:** cadastro, edição e exclusão.
- **Preços API Meta:** tarifas digitadas manualmente.
- **Atendimentos do Bot:** histórico de conversas.
- **Relatórios:** custo estimado, pedidos e exportação de clientes em CSV.

## API
Públicas:
- `GET /api/health`
- `GET /api/customers`
- `POST /api/chat`
- `GET /api/chat/:phone`
- `POST /api/auth/login`

Exigem login: `/api/auth/me`, `/api/auth/activity`, `/api/auth/logout` e todas as rotas `/api/admin/*`. Operações que alteram dados exigem também o token CSRF.

A sessão do painel expira após 30 minutos de inatividade ou 8 horas no total.

## Estrutura
- `src/app.js`: API, autenticação e validações
- `src/bot.js`: fluxo do chatbot
- `src/data.js`: dados fictícios em memória
- `src/server.js`: inicialização
- `public/`: painel e simulador
- `tests/`: testes (`npm test`)

Os arquivos `.js` e `.html` soltos na raiz (exceto `jest.config.js`) são de uma versão antiga e não são usados.

## Problemas conhecidos
- Conversas e telefones podem ser consultados sem login.
- Um vendedor excluído ou editado continua sendo indicado nas conversas em andamento.
- Cidade sem vendedor ativo recebe um número fictício.
- Telefones sem o código 55 geram link de WhatsApp incorreto.
- Cada pedido de contato abre um novo ticket.
- O bot continua respondendo após o atendente entrar na conversa.
- O custo estimado inclui mensagens do cliente e usa a primeira tarifa cadastrada.

## O que falta
- Banco de dados e armazenamento persistente de sessões
- Integração com a API oficial do WhatsApp
- Adequação à LGPD
- Definir o uso de pedidos e boletos, que existem nos dados mas não no bot
