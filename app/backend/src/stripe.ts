// Card payments through Stripe Checkout (Stripe's own hosted payment page: we never see card numbers).
// Turned on only when STRIPE_SECRET_KEY is set. Use a test key (sk_test_...) for the demo: no real money moves.
import { ApiError } from './db.js';

const API = 'https://api.stripe.com/v1';
export const stripeOn = () => Boolean(process.env.STRIPE_SECRET_KEY);
export const stripeTestMode = () => (process.env.STRIPE_SECRET_KEY ?? '').startsWith('sk_test_');

async function stripe(method: 'GET' | 'POST', path: string, form?: Record<string, string>) {
  const response = await fetch(API + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + process.env.STRIPE_SECRET_KEY,
      ...(form ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: form ? new URLSearchParams(form).toString() : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error('Stripe', path, response.status, body?.error?.type, body?.error?.code);
    throw new ApiError(502, 'Card payment is not available right now. Choose cash on delivery or try again.', 'STRIPE');
  }
  return body;
}

/** Opens a Stripe Checkout page for the amount still due on an order (after points). */
export async function checkoutSession(order: { id: string; ref: string; due: number }, userId: string, lang: string) {
  // Return to the public store, not the API host: the buyer's sign-in cookie lives on the store's address.
  const site = (process.env.STORE_URL || 'https://hala-dhafra.pages.dev').replace(/\/$/, '');
  const session = await stripe('POST', '/checkout/sessions', {
    mode: 'payment',
    locale: lang === 'ar' ? 'ar' : 'en',
    'line_items[0][quantity]': '1',
    'line_items[0][price_data][currency]': 'aed',
    'line_items[0][price_data][unit_amount]': String(Math.round(order.due * 100)),
    'line_items[0][price_data][product_data][name]': `Hala Dhafra order ${order.ref}`,
    client_reference_id: order.ref,
    'metadata[order_id]': order.id,
    'metadata[user_id]': userId,
    success_url: `${site}/?stripe_session={CHECKOUT_SESSION_ID}#orders`,
    cancel_url: `${site}/?stripe_cancelled=${encodeURIComponent(order.ref)}#orders`,
  });
  return session.url as string;
}

/** Reads a finished Checkout session back from Stripe, so a paid order is never trusted from the browser alone. */
export async function readSession(sessionId: string) {
  if (!/^cs_(test|live)_[A-Za-z0-9]{10,200}$/.test(sessionId)) throw new ApiError(400, 'Invalid payment session');
  const session = await stripe('GET', '/checkout/sessions/' + encodeURIComponent(sessionId));
  return {
    paid: session.payment_status === 'paid',
    orderId: String(session.metadata?.order_id ?? ''),
    userId: String(session.metadata?.user_id ?? ''),
  };
}
