import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env variables
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

export const ENV = {
  // ─── Discord Bot ─────────────────────────────────────────────────
  DISCORD_BOT_TOKEN: process.env.DISCORD_BOT_TOKEN || '',

  // ─── Cloning Account ─────────────────────────────────────────────
  // Token da conta de usuário Discord usada para realizar as clonagens.
  // Configure com o token da sua conta dedicada ao serviço.
  USER_TOKEN: process.env.USER_TOKEN || '',

  // ─── Priority Queue ───────────────────────────────────────────────
  // ID do cargo que dá acesso à fila prioritária (premium).
  // Membros com este cargo entram na frente dos pedidos normais.
  // Deixe vazio para desabilitar a fila de prioridade.
  PREMIUM_ROLE_ID: process.env.PREMIUM_ROLE_ID || '',

  // ─── Cooldown ────────────────────────────────────────────────────
  // Horas de espera entre clonagens por usuário (padrão: 1h).
  // Use 0 para desabilitar o cooldown.
  CLONE_COOLDOWN_HOURS: parseFloat(process.env.CLONE_COOLDOWN_HOURS || '1'),

  // ─── Optional ────────────────────────────────────────────────────
  DISCORD_TARGET_GUILD_ID: process.env.DISCORD_TARGET_GUILD_ID || '',
  DISCORD_LOGS_CHANNEL_ID: process.env.DISCORD_LOGS_CHANNEL_ID || '',
  // ID do canal onde o bot envia o resumo + link do template após cada clone concluído.
  CLONE_LOG_CHANNEL_ID: process.env.CLONE_LOG_CHANNEL_ID || '',
  // Canal privado ADM — logs de sistema, segurança e erros
  ADMIN_LOG_CHANNEL_ID: process.env.ADMIN_LOG_CHANNEL_ID || '',
  BACKEND_URL: process.env.BACKEND_URL || 'http://localhost:3000',
  JWT_SECRET: process.env.JWT_SECRET || 'seu-secret-aqui',
  ENCRYPTION_KEY: process.env.ENCRYPTION_KEY || 'sua-chave-de-criptografia-32-chars-long!',

  // ─── Backend Integration ──────────────────────────────────────────
  // Shared secret between bot and server. Must match BOT_API_SECRET in .env.
  BOT_API_SECRET: process.env.BOT_API_SECRET || 'change-me-bot-secret',

  // ─── Owner Override ───────────────────────────────────────────────
  // Múltiplos IDs separados por vírgula
  OWNER_DISCORD_IDS: (process.env.OWNER_DISCORD_ID || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),

  // Mantido para compatibilidade (primeiro ID da lista)
  OWNER_DISCORD_ID: (process.env.OWNER_DISCORD_ID || '').split(',')[0]?.trim() || '',

  // ─── Guild IDs para registro imediato de slash commands ──────────
  // Separados por vírgula. Se vazio, registra como global (demora ~1h).
  DISCORD_GUILD_IDS: (process.env.DISCORD_GUILD_IDS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean),

  // ─── Mercado Pago ─────────────────────────────────────────────────
  MP_ACCESS_TOKEN: process.env.MP_ACCESS_TOKEN || '',
  MP_WEBHOOK_URL: process.env.MP_WEBHOOK_URL || '',

  // ─── HOTH VENDAS — Canais ────────────────────────────────────────
  SALES_CHANNEL_ID: process.env.SALES_CHANNEL_ID || '',
  SALES_LOG_CHANNEL_ID: process.env.SALES_LOG_CHANNEL_ID || '',
  DELIVERY_CHANNEL_ID: process.env.DELIVERY_CHANNEL_ID || '',
  FEEDBACK_CHANNEL_ID: process.env.FEEDBACK_CHANNEL_ID || '',
  WELCOME_CHANNEL_ID: process.env.WELCOME_CHANNEL_ID || '',

  // ─── HOTH VENDAS — Cargos ────────────────────────────────────────
  BUYER_ROLE_ID: process.env.BUYER_ROLE_ID || '',
  STAFF_ROLE_ID: process.env.STAFF_ROLE_ID || '',

  // ─── HOTH VENDAS — Tickets ───────────────────────────────────────
  TICKET_CATEGORY_ID: process.env.TICKET_CATEGORY_ID || '',
  TICKET_LOG_CHANNEL_ID: process.env.TICKET_LOG_CHANNEL_ID || '',

  // ─── LOGS BOT ────────────────────────────────────────────────────
  LOG_SYSTEM_CHANNEL_ID: process.env.LOG_SYSTEM_CHANNEL_ID || '',
  LOG_PEDIDOS_CHANNEL_ID: process.env.LOG_PEDIDOS_CHANNEL_ID || '',
  LOG_NOTIFY_CHANNEL_ID: process.env.LOG_NOTIFY_CHANNEL_ID || '',
  LOG_SAIDAS_CHANNEL_ID: process.env.LOG_SAIDAS_CHANNEL_ID || '',
  LOG_MENSAGENS_CHANNEL_ID: process.env.LOG_MENSAGENS_CHANNEL_ID || '',
  LOG_TRAFEGO_CHANNEL_ID: process.env.LOG_TRAFEGO_CHANNEL_ID || '',
  LOG_TICKET_CHANNEL_ID: process.env.LOG_TICKET_CHANNEL_ID || '',
  LOG_ESTOQUE_CHANNEL_ID: process.env.LOG_ESTOQUE_CHANNEL_ID || '',
};
