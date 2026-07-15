# HOTH CLONER

Bot Discord de clonagem de servidores + sistema de vendas com Mercado Pago + painel SaaS web.

## Stack

- **Bot**: discord.js v14 + TypeScript
- **Backend**: Express + tRPC + Drizzle ORM
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui
- **Banco**: PostgreSQL via Supabase
- **Pagamentos**: Mercado Pago (PIX)

## Requisitos

- Node.js 18+
- pnpm 10+
- PostgreSQL (Supabase recomendado)
- Conta Discord Developer (bot + OAuth2)
- Conta Mercado Pago (para vendas)

## Setup

### 1. Instalar dependencias

```bash
# Raiz (server + client)
pnpm install

# Bot
cd bot && pnpm install
```

### 2. Configurar variaveis de ambiente

```bash
cp .env.example .env
```

Preencha o `.env` com seus valores. Veja os comentarios no `.env.example` para orientacoes.

### 3. Banco de dados (Supabase)

```bash
pnpm db:push
```

### 4. Rodar em desenvolvimento

```bash
# Terminal 1 — Server (API + frontend)
pnpm dev

# Terminal 2 — Bot Discord
pnpm dev:bot
```

Ou use os scripts `.bat` na raiz:
- `dev-server.bat` — inicia o servidor
- `dev-bot.bat` — inicia o bot
- `dev-client.bat` — inicia o client
- `start-all.bat` — inicia tudo

### 5. Webhook Mercado Pago (dev)

Para receber notificacoes de pagamento em dev, use ngrok:

```bash
ngrok http 3000
```

Copie a URL HTTPS e coloque em `MP_WEBHOOK_URL` no `.env` adicionando `/api/mp/webhook`.

## Estrutura

```
├── bot/           # Bot Discord (discord.js)
│   ├── src/
│   │   ├── commands/    # Slash commands
│   │   ├── events/      # Event handlers
│   │   ├── config/      # Configuracao (env)
│   │   └── utils/       # Utilidades (fila, pagamentos, etc)
│   └── data/            # Dados locais (gitignored)
├── client/        # Frontend React (Vite)
│   └── src/
├── server/        # Backend Express + tRPC
├── drizzle/       # Schema e migrations do banco
└── shared/        # Tipos compartilhados
```

## Funcionalidades

- Clonagem de servidores Discord (canais, cargos, emojis, permissoes)
- Fila de prioridade com cargo premium
- Painel web com dashboard, historico e configuracoes
- Sistema de vendas completo (carrinho, PIX, entrega automatica)
- Tickets de suporte
- Sistema de cupons de desconto
- Saldo/recarga por usuario
- Logs detalhados por categoria
- Blacklist de usuarios
- Cooldown configuravel

## Licenca

MIT
