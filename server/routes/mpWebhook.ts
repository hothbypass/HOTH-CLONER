/**
 * Mercado Pago Webhook — HOTH VENDAS
 *
 * Recebe notificações de pagamento do Mercado Pago.
 * Quando um PIX é confirmado (status = approved), salva em
 * approved_payments.json para o bot processar via polling.
 */

import type { Request, Response, Router } from "express";
import { Router as createRouter } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APPROVED_FILE = path.resolve(__dirname, "../approved_payments.json");

export const mpWebhookRouter: Router = createRouter();

function appendApproved(externalRef: string, paymentId: number): void {
  let entries: any[] = [];
  try {
    if (fs.existsSync(APPROVED_FILE)) {
      entries = JSON.parse(fs.readFileSync(APPROVED_FILE, "utf-8"));
    }
  } catch {/* ignore */}
  entries.push({ externalRef, paymentId, timestamp: new Date().toISOString() });
  fs.writeFileSync(APPROVED_FILE, JSON.stringify(entries, null, 2));
}

/**
 * POST /api/mp/webhook
 * Mercado Pago envia notificação aqui quando o status do pagamento muda.
 */
mpWebhookRouter.post("/webhook", async (req: Request, res: Response) => {
  // Responde 200 imediatamente (MP exige resposta rápida)
  res.status(200).json({ ok: true });

  try {
    const { type, data, action } = req.body;

    // Só processa notificações de pagamento
    if (type !== "payment" && action !== "payment.updated") return;

    const paymentId = data?.id;
    if (!paymentId) return;

    // Buscar detalhes do pagamento na API do MP
    const mpToken = process.env.MP_ACCESS_TOKEN;
    if (!mpToken) return;

    const paymentRes = await fetch(`https://api.mercadopago.com/v1/payments/${paymentId}`, {
      headers: { Authorization: `Bearer ${mpToken}` },
    });

    if (!paymentRes.ok) return;
    const payment = (await paymentRes.json()) as {
      id: number;
      status: string;
      external_reference: string;
    };

    console.log(`[MP Webhook] Payment ${payment.id} — status: ${payment.status} — ref: ${payment.external_reference}`);

    if (payment.status === "approved" && payment.external_reference) {
      appendApproved(payment.external_reference, payment.id);
      console.log(`[MP Webhook] ✅ Pagamento aprovado salvo para processamento — ref: ${payment.external_reference}`);
    }
  } catch (err: any) {
    console.error(`[MP Webhook] Erro ao processar notificação: ${err.message}`);
  }
});
