import { config, checkoutSecret, paymentMode } from '../config.js';
import type { PaymentRow } from '../db/types.js';
import { HttpError } from '../lib/http.js';
import { hmacSha256Hex, randomToken } from '../lib/security.js';

export interface ProviderOrder {
  provider: 'razorpay' | 'sandbox';
  providerOrderId: string;
  amount: number;
  currency: string;
  keyId: string | null;
}

/**
 * Creates an order with the configured gateway. Razorpay is used whenever
 * test/live keys exist; otherwise an explicitly-labelled sandbox provider runs
 * the identical verification and idempotency path without moving money.
 */
export async function createProviderOrder(input: {
  amount: number;
  receipt: string;
  notes: Record<string, string>;
}): Promise<ProviderOrder> {
  if (paymentMode() === 'razorpay') {
    const auth = Buffer.from(`${config.payments.keyId}:${config.payments.keySecret}`).toString('base64');
    let response: Response;
    try {
      response = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${auth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: input.amount,
          currency: config.currency,
          receipt: input.receipt,
          notes: input.notes,
          payment_capture: 1,
        }),
      });
    } catch (error) {
      throw new HttpError(
        502,
        'We could not reach the payment gateway. Please try again in a moment.',
        'payment_provider_unreachable',
      );
    }

    if (!response.ok) {
      const body = await response.text();
      console.error('[payments] razorpay order failed', response.status, body.slice(0, 300));
      throw new HttpError(
        502,
        'The payment gateway rejected this order. Please try again.',
        'payment_provider_error',
      );
    }

    const order = (await response.json()) as { id: string; amount: number; currency: string };
    return {
      provider: 'razorpay',
      providerOrderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: config.payments.keyId,
    };
  }

  return {
    provider: 'sandbox',
    providerOrderId: `order_sbx_${randomToken(8)}`,
    amount: input.amount,
    currency: config.currency,
    keyId: null,
  };
}

/**
 * Sandbox only: simulates the gateway callback so the client can post a signed
 * payload back to /api/payments/verify exactly like the real checkout does.
 */
export function simulateSandboxPayment(orderId: string): {
  paymentId: string;
  signature: string;
  method: string;
} {
  if (paymentMode() !== 'sandbox') {
    throw new HttpError(400, 'Sandbox simulation is unavailable while live keys are configured.', 'sandbox_disabled');
  }
  const paymentId = `pay_sbx_${randomToken(8)}`;
  return {
    paymentId,
    signature: hmacSha256Hex(`${orderId}|${paymentId}`, checkoutSecret()),
    method: 'sandbox_upi',
  };
}

export async function refundWithProvider(
  payment: PaymentRow,
  amount: number,
): Promise<{ ok: boolean; providerRefundId: string | null; message: string }> {
  if (payment.provider === 'sandbox' || paymentMode() === 'sandbox') {
    return {
      ok: true,
      providerRefundId: `rfnd_sbx_${randomToken(6)}`,
      message: 'Sandbox refund recorded. No real money moved.',
    };
  }

  if (!payment.provider_payment_id) {
    return { ok: false, providerRefundId: null, message: 'This payment has no gateway reference to refund.' };
  }

  const auth = Buffer.from(`${config.payments.keyId}:${config.payments.keySecret}`).toString('base64');
  try {
    const response = await fetch(
      `https://api.razorpay.com/v1/payments/${payment.provider_payment_id}/refund`,
      {
        method: 'POST',
        headers: { Authorization: `Basic ${auth}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, speed: 'normal' }),
      },
    );
    if (!response.ok) {
      const body = await response.text();
      console.error('[payments] refund failed', response.status, body.slice(0, 300));
      return { ok: false, providerRefundId: null, message: 'The gateway declined this refund.' };
    }
    const refund = (await response.json()) as { id: string };
    return { ok: true, providerRefundId: refund.id, message: 'Refund initiated with the gateway.' };
  } catch {
    return { ok: false, providerRefundId: null, message: 'The gateway could not be reached for this refund.' };
  }
}
