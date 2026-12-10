# Lago Azul ChatBot

Prototipo em Node.js 20+ para triagem de contatos da Lago Azul Distribuicao. O projeto usa Express 5, dados em memoria e simuladores locais. Ele ainda nao envia mensagens pelo WhatsApp nem integra com sistemas corporativos.

## Fluxo do bot

1. Na primeira mensagem, o bot mostra as zonas comerciais cadastradas.
2. O cliente informa o numero ou o nome da cidade. Cumprimentos como "oi", "ola" e "bom dia" repetem a lista quando a conversa esta na escolha da cidade.
3. O bot abre o menu da cidade: falar com vendedor ou consultar o catalogo.
4. Ao escolher vendedor, o sistema procura vendedores ativos associados a aquela cidade no momento da resposta.
5. Se houver varios vendedores ativos, o atendimento alterna entre eles em rodizio. A atribuicao fica vinculada ao telefone do cliente enquanto o vendedor continuar ativo.
6. Se nao houver vendedor ativo, o bot abre ou reutiliza o ticket e informa que a equipe geral fara o contato; nao mostra telefone ficticio.
7. "catalogo" ou a opcao 2 mostra os produtos demonstrativos.
8. "menu" volta ao menu da cidade selecionada. "cidade" volta a escolha das zonas.
9. Quando um atendente envia uma resposta pelo painel, o bot pausa as respostas automaticas daquele telefone.
10. A resposta humana retoma quando o ticket fica "resolvido" ou o cliente digita "menu".
11. A sessao do bot expira apos 24 horas de inatividade demonstrativas.
12. Tickets de contato nao resolvidos sao reutilizados pelo mesmo cliente; o protocolo nao muda ate o ticket ser resolvido.

## Painel administrativo

- **Dashboard:** indicadores de conversas, mensagens, tickets, pedidos e clientes.
- **Simulador WhatsApp:** conversa por telefone como cliente e permite ao administrador responder como atendente.
- **Campanhas:** seleciona clientes e registra uma campanha demonstrativa sem envio externo.
- **Clientes:** cadastro, consulta, edicao e exclusao.
- **Vendedores:** cadastro, zonas atendidas, ativacao e exclusao.
- **Zonas comerciais:** cadastro, edicao e exclusao com UF; zonas associadas a vendedores nao podem ser excluidas.
- **Precos API Meta:** tarifas demonstrativas por categoria.
- **Atendimentos do Bot:** historico, estado da sessao e abertura de conversas.
- **Relatorios:** exportacao CSV e custo estimado. A estimativa conta apenas mensagens enviadas pelo bot e pelo atendente e usa a tarifa da categoria "Servico"; mensagens de campanha simulada sao excluidas.

A tela do cliente em `/whatsapp.html` usa os mesmos dados do backend. Em producao ela exige que o administrador esteja autenticado no painel.

## API

Todas as rotas retornam JSON. As rotas administrativas exigem login em todas as URLs. Em producao, `/api/customers`, `/api/chat/:phone` e `POST /api/chat` tambem exigem sessao administrativa; `POST /api/chat` exige CSRF. Em desenvolvimento essas tres rotas continuam acessiveis sem login.

| Metodo | Rota | Requer login | Observacao |
|---|---|---:|---|
| GET | `/api/health` | Nao | Verificacao de disponibilidade |
| POST | `/api/auth/login` | Nao | Login do administrador |
| GET | `/api/auth/me` | Sim | Sessao e token CSRF |
| POST | `/api/auth/activity` | Sim + CSRF | Renova atividade da sessao |
| POST | `/api/auth/logout` | Sim + CSRF | Encera a sessao |
| GET | `/api/customers` | Em producao | Lista clientes para o simulador |
| POST | `/api/chat` | Em producao + CSRF | Envia mensagem do cliente ao bot |
| GET | `/api/chat/:phone` | Em producao | Historico do telefone |
| GET | `/api/admin/overview` | Sim | Dados completos do painel |
| GET | `/api/admin/stats` | Sim | Indicadores e contagens |
| GET | `/api/admin/conversations` | Sim | Resumo das conversas |
| GET | `/api/admin/conversations/:phone` | Sim | Historico de um telefone |
| POST | `/api/admin/conversations/:phone/reply` | Sim + CSRF | Resposta humana e pausa do bot |
| GET | `/api/admin/tickets` | Sim | Lista tickets |
| PATCH | `/api/admin/tickets/:id` | Sim + CSRF | Altera status; "resolvido" retoma o bot |
| GET | `/api/admin/orders` | Sim | Lista pedidos demonstrativos |
| POST/PATCH/DELETE | `/api/admin/customers/:id` | Sim + CSRF | Cadastro, edicao e exclusao de clientes |
| POST/PATCH/DELETE | `/api/admin/zones/:id` | Sim + CSRF | Cadastro, edicao e exclusao de zonas |
| POST/PATCH/DELETE | `/api/admin/sellers/:id` | Sim + CSRF | Cadastro, edicao e exclusao de vendedores |
| POST/PATCH/DELETE | `/api/admin/meta-prices/:id` | Sim + CSRF | Cadastro, edicao e exclusao de tarifas |
| POST | `/api/admin/campaigns` | Sim + CSRF | Registra campanha simulada |

Para rotas POST, PATCH e DELETE administrativas, envie o token recebido em login como `X-CSRF-Token`.

## Instalacao a partir de um clone limpo

Requisitos: Node.js 20 ou superior e npm.

```bash
git clone https://github.com/vitorrai/Lago-Azul-Chatbot.git
cd Lago-Azul-Chatbot
npm install
cp .env.example .env
npm test
npm start
```

O painel fica em `http://localhost:3000/admin.html` e o simulador do cliente em `http://localhost:3000/whatsapp.html`.

### Variaveis de ambiente

| Variavel | Padrao | Uso |
|---|---|---|
| `NODE_ENV` | `development` | Define producao e aplica protecoes |
| `PORT` | `3000` | Porta HTTP |
| `HOST` | `0.0.0.0` | Interface de rede |
| `ADMIN_USERNAME` | `admin` | Usuario do painel |
| `ADMIN_PASSWORD` | vazio | Obrigatoria em producao e com 16+ caracteres em desenvolvimento |
| `SESSION_SECRET` | segredo demonstrativo | Deve ser aleatorio e com 32+ caracteres em producao |
| `SHUTDOWN_TIMEOUT_MS` | `10000` | Tempo limite do encerramento gracioso |

Em desenvolvimento, copie `.env.example` e troque `ADMIN_PASSWORD` por uma senha propria antes do login. Em producao, defina `NODE_ENV=production`, `ADMIN_PASSWORD` e `SESSION_SECRET`; o servidor nao inicia sem os requisitos de senha e segredo.

## Testes

```bash
npm test
```

A suite usa Jest e Supertest e cobre bot, tickets, sessao humana, telefones, CRUD administrativo, campanhas e protecoes de producao.

## Real, simulacao e pendencias

**Real neste prototipo**

- Servidor Express local e paginas HTML.
- Sessao administrativa em memoria.
- Fluxo do bot em memoria.
- Cadastro, edicao e exclusao de clientes, vendedores, zonas e tarifas.
- Tickets, conversas, campanhas simuladas e pedidos demonstrativos.
- Normalizacao de telefones brasileiros no backend.

**Simulado**

- WhatsApp do cliente e respostas do painel.
- Links `wa.me`, sem envio real.
- Campanhas, sem disparo pela Meta.
- Custos, com tarifas configuradas apenas para estimativa.
- Pedidos e boletos em dados iniciais.

**Dados sem uso externo confirmado**

- Itens de catalogo e pedidos/boletos existem em memoria, mas nao possuem integracao com estoque, entrega ou financeiro.
- Tarifas Meta sao configuradas no painel, sem consulta ou cobranca oficial.

**Ainda falta**

- PostgreSQL para persistencia.
- Armazenamento persistente de sessoes.
- WhatsApp oficial e API da Meta.
- Consentimento, templates, fila confiavel e tratamento oficial de webhooks.
- Controles LGPD de dados pessoais, consentimento, retencao e auditoria.
