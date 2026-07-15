/**
 * HOTH VENDAS — Payment Poller (estilo Zyra)
 *
 * Verifica pagamentos pendentes a cada 10 segundos via GET /v1/payments/{id}.
 * Quando status === 'approved', processa a entrega automaticamente.
 *
 * Também verifica o arquivo approved_payments.json (webhook fallback)
 * e limpa pagamentos expirados (10 min sem pagar → deleta).
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { handlePaymentApproved } from './delivery';
import { getPaymentStatus } from './mercadopago';
import { logger } from './logger';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const PENDING_FILE = path.resolve(DATA_DIR, 'pending_polling.json');
const APPROVED_FILE = path.resolve(__dirname, '../../../server/approved_payments.json');

// ─── Pending payments for polling ────────────────────────────────────────────

interface PendingPoll {
  paymentId?: number;
  externalRef: string;
  createdAt: number;
}

function readPendingPolls(): PendingPoll[] {
  if (!fs.existsSync(PENDING_FILE)) return [];
  try {
    return JSON.parse(fs.readFileSync(PENDING_FILE, 'utf-8'));
  } catch { return []; }
}

function writePendingPolls(data: PendingPoll[]): void {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(PENDING_FILE, JSON.stringify(data, null, 2));
}

/** Add a payment to the polling queue */
export function addToPollQueue(paymentId: number | undefined, externalRef: string): void {
  const polls = readPendingPolls();
  if (polls.some(p => p.externalRef === externalRef)) return;
  polls.push({ paymentId: paymentId || undefined, externalRef, createdAt: Date.now() });
  writePendingPolls(polls);
}

/** Main polling function — called every 10s */
export async function checkApprovedPayments(): Promise<void> {
  // 1. Check webhook file (fallback do server Express)
  await checkWebhookFile();

  // 2. Poll MP API for pending payments
  await pollMercadoPago();
}

// ─── Poll MP API ─────────────────────────────────────────────────────────────

async function pollMercadoPago(): Promise<void> {
  const polls = readPendingPolls();
  if (polls.length === 0) return;

  const now = Date.now();
  const TEN_MINUTES = 10 * 60 * 1000;
  const remaining: PendingPoll[] = [];

  for (const poll of polls) {
    // Expirado (10 min sem pagar) — remove
    if (now - poll.createdAt > TEN_MINUTES) {
      logger.info(`[POLLER] Pagamento ${poll.paymentId || poll.externalRef} expirado — removendo`);
      continue;
    }

    // Se tem paymentId, verifica direto
    if (poll.paymentId) {
      const status = await getPaymentStatus(poll.paymentId);
      if (status?.paid) {
        logger.info(`[POLLER] Pagamento ${poll.paymentId} APROVADO — processando entrega`);
        await handlePaymentApproved(poll.externalRef, poll.paymentId);
        continue;
      }
    }

    // Fallback: buscar por external_reference (para Checkout Pro sem paymentId)
    if (!poll.paymentId) {
      try {
        const { ENV } = await import('../config/env.js');
        const res = await fetch(
          `https://api.mercadopago.com/v1/payments/search?external_reference=${poll.externalRef}&sort=date_created&criteria=desc&limit=1`,
          { headers: { 'Authorization': `Bearer ${ENV.MP_ACCESS_TOKEN}` } }
        );
        if (res.ok) {
          const data = (await res.json()) as any;
          if (data.results?.length > 0 && data.results[0].status === 'approved') {
            logger.info(`[POLLER] Pagamento via search aprovado — ref: ${poll.externalRef}`);
            await handlePaymentApproved(poll.externalRef, data.results[0].id);
            continue;
          }
        }
      } catch {/* ignore */}
    }

    remaining.push(poll);
  }

  writePendingPolls(remaining);
}

// ─── Check webhook file ──────────────────────────────────────────────────────

async function checkWebhookFile(): Promise<void> {
  if (!fs.existsSync(APPROVED_FILE)) return;

  let entries: any[];
  try {
    entries = JSON.parse(fs.readFileSync(APPROVED_FILE, 'utf-8'));
  } catch { return; }

  if (!Array.isArray(entries) || entries.length === 0) return;

  const unprocessed = entries.filter(e => !e.processedAt);
  if (unprocessed.length === 0) return;

  for (const entry of unprocessed) {
    logger.info(`[POLLER] Webhook aprovado — ref: ${entry.externalRef}`);
    await handlePaymentApproved(entry.externalRef, entry.paymentId);
    entry.processedAt = new Date().toISOString();
  }

  fs.writeFileSync(APPROVED_FILE, JSON.stringify(entries.slice(-100), null, 2));
}
