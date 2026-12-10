# Lago Azul ChatBot — painel administrativo atualizado

Versão baseada no painel HTML de referência enviado. O projeto existente foi preservado e o painel foi ligado às rotas do backend.

## Requisitos
- Node.js 20 ou superior
- npm
- GitHub Codespaces ou ambiente Linux/Windows com Node.js

## Instalação no GitHub Codespaces
1. Faça backup/commit do estado atual do repositório.
2. Envie o ZIP desta versão para a raiz do Codespace.
3. Extraia e copie os arquivos sobre o projeto existente (comandos completos abaixo na entrega).
4. Instale as dependências com `npm install`.
5. Configure o `.env` (não envie esse arquivo ao Git).
6. Inicie com `npm run dev`.

## Variáveis de ambiente
O `.env.example` contém o modelo. Configure:
- `ADMIN_USERNAME`: usuário do painel.
- `ADMIN_PASSWORD`: senha exclusiva com pelo menos 16 caracteres.
- `SESSION_SECRET`: segredo aleatório com pelo menos 32 caracteres.
- `NODE_ENV=development`, `PORT=3000`, `HOST=0.0.0.0`.

Nunca publique `.env`, senhas ou tokens no GitHub.

## Acessos no Codespaces
- Painel: `/admin.html`
- Simulador do cliente: `/whatsapp.html`
- Saúde da API: `/api/health`

## Segurança adicionada
- Login administrativo obrigatório para rotas `/api/admin`.
- Regeneração do identificador da sessão após login.
- Cookie `HttpOnly`, `SameSite=Strict` e `Secure` quando `NODE_ENV=production`.
- Expiração administrativa por 30 minutos de inatividade e limite absoluto de 8 horas.
- Proteção CSRF para operações administrativas que alteram dados.
- Limitação de tentativas de login (8 tentativas por janela de 15 minutos).
- Helmet com cabeçalhos de segurança e política de conteúdo.
- Limite de tamanho do JSON e validações básicas de dados.
- A sessão do fluxo do bot expira após 24 horas sem interação nesta versão demonstrativa.

## Limitações importantes antes de produção
- Os dados de clientes, conversas, tickets, vendedores, zonas e tarifas ainda ficam em memória. Reiniciar o servidor restaura os dados iniciais. PostgreSQL ainda não foi integrado nesta versão.
- A sessão administrativa usa o armazenamento em memória padrão do Express. É adequado para o protótipo de uma instância no Codespace, mas antes de produção deve ser substituído por um armazenamento persistente de sessões (por exemplo, PostgreSQL/Redis).
- O simulador e as campanhas são demonstrativos. Não há conexão real com WhatsApp/Meta nem envio de mensagens.
- A tarifa Meta é uma estimativa configurável, não uma consulta automática aos preços oficiais.
- Em produção, use HTTPS, segredo forte, senha forte e um armazenamento persistente de sessão/dados.

## Testes
`npm test`

## Estrutura principal
- `src/app.js`: API, autenticação, autorização, sessão e validações.
- `src/bot.js`: fluxo do chatbot e expiração de sessão do cliente.
- `src/data.js`: dados demonstrativos em memória.
- `public/admin.html`: painel administrativo.
- `public/whatsapp.html`: simulador do cliente.
