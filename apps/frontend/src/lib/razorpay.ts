'use client';

import { apiClient, ApiClientError } from './api-client';
import type { PaymentTransactionDto, UserEntitlementsDto } from '@/types/api';

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, handler: (resp: unknown) => void) => void;
    };
  }
}

export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  return Number.isInteger(rupees) ? `₹${rupees}` : `₹${rupees.toFixed(2)}`;
}

async function loadRazorpayCheckoutScript(): Promise<void> {
  if (typeof window === 'undefined') {
    throw new Error('Checkout requires a browser window');
  }
  if (window.Razorpay) return;

  await new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => reject(new Error('Failed to load Razorpay Checkout')),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Razorpay Checkout script'));
    document.body.appendChild(script);
  });
}

export interface CheckoutOrderPayload {
  purpose: 'SUBSCRIPTION' | 'QR_UNLOCK' | 'DYNAMIC_CREDIT';
  planId?: string;
  qrCodeId?: string;
  quantity?: number;
}

export interface CheckoutResult {
  verified: boolean;
  transaction: PaymentTransactionDto;
  entitlements: UserEntitlementsDto;
}

export async function launchRazorpayCheckout(
  orderInput: CheckoutOrderPayload
): Promise<CheckoutResult | null> {
  const order = await apiClient.post<{
    transactionId: string;
    razorpayOrderId: string;
    amountPaise: number;
    currency: string;
    keyId: string | null;
    demoMode?: boolean;
    description: string;
    prefill: { name: string; email: string };
  }>('/billing/razorpay/create-order', orderInput);

  if (order.demoMode) {
    const confirmed = window.confirm(
      `Sandbox Demo Payment\n\nItem: ${order.description}\nAmount: ${formatInrFromPaise(
        order.amountPaise
      )}\n\nClick OK to simulate a successful payment, or Cancel to abort.`
    );
    if (!confirmed) {
      await apiClient
        .post('/billing/razorpay/fail', {
          razorpayOrderId: order.razorpayOrderId,
          reason: 'Demo checkout cancelled by user',
        })
        .catch(() => undefined);
      return null;
    }

    return apiClient.post<CheckoutResult>('/billing/razorpay/demo-complete', {
      razorpayOrderId: order.razorpayOrderId,
    });
  }

  const keyId = order.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '';
  if (!keyId) {
    throw new ApiClientError(
      400,
      'Razorpay Key ID is not configured. Ask the administrator to set RAZORPAY_KEY_ID.'
    );
  }

  await loadRazorpayCheckoutScript();
  if (!window.Razorpay) {
    throw new Error('Razorpay Checkout SDK could not be initialized');
  }

  return new Promise<CheckoutResult | null>((resolve, reject) => {
    let settled = false;

    const rzp = new window.Razorpay!({
      key: keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'QRForge',
      description: order.description,
      order_id: order.razorpayOrderId,
      prefill: order.prefill,
      theme: { color: '#4F46E5' },
      modal: {
        ondismiss: async () => {
          if (settled) return;
          settled = true;
          await apiClient
            .post('/billing/razorpay/fail', {
              razorpayOrderId: order.razorpayOrderId,
              reason: 'Checkout modal closed by user',
            })
            .catch(() => undefined);
          resolve(null);
        },
      },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        if (settled) return;
        settled = true;
        try {
          const verified = await apiClient.post<CheckoutResult>('/billing/razorpay/verify', {
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
          });
          resolve(verified);
        } catch (err) {
          reject(err);
        }
      },
    });

    rzp.on('payment.failed', async (failEvent: unknown) => {
      if (settled) return;
      settled = true;
      const reason =
        typeof failEvent === 'object' &&
        failEvent &&
        'error' in failEvent &&
        typeof (failEvent as { error?: { description?: string } }).error?.description === 'string'
          ? (failEvent as { error: { description: string } }).error.description
          : 'Razorpay payment failed';

      await apiClient
        .post('/billing/razorpay/fail', {
          razorpayOrderId: order.razorpayOrderId,
          reason,
        })
        .catch(() => undefined);

      reject(new ApiClientError(402, reason, 'PAYMENT_FAILED'));
    });

    rzp.open();
  });
}
