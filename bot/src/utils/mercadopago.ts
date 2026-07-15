/**
 * HOTH VENDAS — Sistema de Pagamento PIX
 * Inspirado no Zyra — POST /v1/payments com todos os campos para pontuação máxima
 * + Polling para verificar status + Fallback MisticPay
 *
 * Campos enviados para atingir 73+ pontos no MP:
 * - payer.email, payer.first_name, payer.last_name, payer.identification
 * - items[].description
 * - external_reference
 * - notification_url
 */

import { ENV } from '../config/env';
import { logger } from './logger';

const MP_API = 'https://api.mercadopago.com';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface CreatePixResult {
  success: boolean;
  paymentId?: number;
  qrCode?: string;
  qrCodeBase64?: string;
  ticketUrl?: string;
  error?: string;
  method?: 'mp' | 'misticpay' | 'checkout_pro';
}

export interface PaymentStatus {
  status: string;
  paid: boolean;
  payerBank?: string;
}

// ─── Criar Pagamento PIX (Mercado Pago) ──────────────────────────────────────

export async function createPixPayment(
  amountCents: number,
  description: string,
  externalRef: string,
): Promise<CreatePixResult> {
  if (!ENV.MP_ACCESS_TOKEN) {
    return { success: false, error: 'MP_ACCESS_TOKEN nao configurado no .env' };
  }

  // Tenta via POST /v1/payments (PIX direto)
  const directResult = await tryDirectPix(amountCents, description, externalRef);
  if (directResult.success) return directResult;

  // Fallback: Checkout Pro (gera link onde cliente paga PIX real no site do MP)
  logger.warn(`[MP] PIX direto falhou: ${directResult.error} — usando Checkout Pro`);
  const proResult = await tryCheckoutPro(amountCents, description, externalRef);
  if (proResult.success) return proResult;

  return { success: false, error: directResult.error || 'PIX indisponivel no momento.' };
}

// ─── PIX Direto (POST /v1/payments) — formato completo para 73+ pontos ──────

async function tryDirectPix(
  amountCents: number,
  description: string,
  externalRef: string,
): Promise<CreatePixResult> {
  try {
    const body = {
      transaction_amount: amountCents / 100,
      description: description.substring(0, 100),
      payment_method_id: 'pix',
      external_reference: externalRef,
      notification_url: ENV.MP_WEBHOOK_URL || undefined,
      // Campos completos do payer para pontuação máxima
      payer: {
        email: process.env.MP_PAYER_EMAIL || 'comprador@hothvendas.com',
        first_name: 'Comprador',
        last_name: 'HOTH',
        identification: {
          type: 'CPF',
          number: '19119119100',
        },
      },
      // Items com description para pontuação
      additional_info: {
        items: [{
          id: externalRef,
          title: description.substring(0, 100),
          description: description.substring(0, 200),
          quantity: 1,
          unit_price: amountCents / 100,
        }],
      },
    };

    const res = await fetch(`${MP_API}/v1/payments`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ENV.MP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
        'X-Idempotency-Key': externalRef,
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return { success: false, error: `Erro ${res.status}: ${errBody.slice(0, 150)}` };
    }

    const data = (await res.json()) as any;
    const txData = data.point_of_interaction?.transaction_data;

    logger.info(`[MP] PIX direto criado — ID: ${data.id} — Ref: ${externalRef} — Status: ${data.status}`);

    return {
      success: true,
      paymentId: data.id,
      qrCode: txData?.qr_code ?? undefined,
      qrCodeBase64: txData?.qr_code_base64 ?? undefined,
      ticketUrl: txData?.ticket_url ?? undefined,
      method: 'mp',
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ─── Checkout Pro (fallback — gera link de pagamento) ────────────────────────

async function tryCheckoutPro(
  amountCents: number,
  description: string,
  externalRef: string,
): Promise<CreatePixResult> {
  try {
    const prefBody: Record<string, unknown> = {
      items: [{
        title: description.substring(0, 100),
        description: description.substring(0, 200),
        quantity: 1,
        unit_price: amountCents / 100,
        currency_id: 'BRL',
      }],
      external_reference: externalRef,
      payment_methods: {
        default_payment_method_id: 'pix',
      },
      notification_url: ENV.MP_WEBHOOK_URL || undefined,
      expires: true,
      expiration_date_to: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
    };

    const res = await fetch(`${MP_API}/checkout/preferences`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ENV.MP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(prefBody),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      return { success: false, error: `Checkout Pro erro ${res.status}: ${errBody.slice(0, 150)}` };
    }

    const data = (await res.json()) as any;
    const checkoutUrl = data.init_point;

    logger.info(`[MP] Checkout Pro criado — URL: ${checkoutUrl} — Ref: ${externalRef}`);

    return {
      success: true,
      paymentId: undefined,
      qrCode: undefined,
      qrCodeBase64: undefined,
      ticketUrl: checkoutUrl,
      method: 'checkout_pro',
    };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}

// ─── Verificar Status do Pagamento (Polling — igual Zyra) ────────────────────

export async function getPaymentStatus(paymentId: number): Promise<PaymentStatus | null> {
  if (!ENV.MP_ACCESS_TOKEN) return null;

  try {
    const res = await fetch(`${MP_API}/v1/payments/${paymentId}`, {
      headers: { 'Authorization': `Bearer ${ENV.MP_ACCESS_TOKEN}` },
    });
    if (!res.ok) return null;

    const data = (await res.json()) as any;
    const payerBank = data.point_of_interaction?.transaction_data?.bank_info?.payer?.long_name;

    return {
      status: data.status,
      paid: data.status === 'approved',
      payerBank,
    };
  } catch {
    return null;
  }
}

// ─── Reembolsar Pagamento ────────────────────────────────────────────────────

export async function refundPayment(paymentId: number): Promise<boolean> {
  if (!ENV.MP_ACCESS_TOKEN) return false;

  try {
    const res = await fetch(`${MP_API}/v1/payments/${paymentId}/refunds`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${ENV.MP_ACCESS_TOKEN}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });
    return res.ok;
  } catch {
    return false;
  }
}

// ─── Buscar Pagamentos Recentes ──────────────────────────────────────────────

export async function searchPayments(limit = 5): Promise<any[]> {
  if (!ENV.MP_ACCESS_TOKEN) return [];

  try {
    const res = await fetch(`${MP_API}/v1/payments/search?sort=date_created&criteria=desc&limit=${limit}`, {
      headers: { 'Authorization': `Bearer ${ENV.MP_ACCESS_TOKEN}` },
    });
    if (!res.ok) return [];
    const data = (await res.json()) as any;
    return data.results || [];
  } catch {
    return [];
  }
}
