import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createFashionAiRouter } from './src/fashion-ai/http/router.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'payments-store.json');
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const DANA_QR_FILES = ['dana-qris.png', 'dana-qris.jpg', 'dana-qris.jpeg', 'dana-qris.webp'];
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ORDER_ID_RE = /^PDS-[A-Z0-9]{6,20}$/;
const PROVIDERS = new Set(['midtrans', 'stripe', 'paypal', 'saweria', 'kofi', 'dana', 'manual']);
const CURRENCIES = {
  IDR: { minDefault: 10000, max: 10000000, zeroDecimal: true, toIdr: 1 },
  USD: { minDefault: 2, max: 1000, zeroDecimal: false, toIdr: 15500 },
  EUR: { minDefault: 2, max: 1000, zeroDecimal: false, toIdr: 16800 },
  GBP: { minDefault: 2, max: 1000, zeroDecimal: false, toIdr: 19600 },
  SGD: { minDefault: 3, max: 1500, zeroDecimal: false, toIdr: 11500 },
  AUD: { minDefault: 3, max: 1500, zeroDecimal: false, toIdr: 10200 },
  JPY: { minDefault: 300, max: 150000, zeroDecimal: true, toIdr: 105 },
  MYR: { minDefault: 10, max: 5000, zeroDecimal: false, toIdr: 3500 }
};
const ORDER_TTL_MS = 24 * 60 * 60 * 1000;
const DOWNLOAD_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;
const MAX_UNPAID_ORDERS = 5000;

app.disable('x-powered-by');
app.set('trust proxy', 1);

function isLocalHost(host) {
  const h = String(host || '').trim().toLowerCase();
  const hostname = h.startsWith('[') ? h.slice(0, h.indexOf(']') + 1) : h.split(':')[0];
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

function safeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 400) return '';
  try {
    const u = new URL(s);
    if (u.protocol === 'https:') return u.href;
    if (u.protocol === 'http:' && isLocalHost(u.hostname)) return u.href;
    return '';
  } catch {
    return '';
  }
}

function safeEqualHexOrStr(a, b) {
  const ba = Buffer.from(String(a || ''), 'utf8');
  const bb = Buffer.from(String(b || ''), 'utf8');
  if (ba.length !== bb.length || ba.length === 0) return false;
  return crypto.timingSafeEqual(ba, bb);
}

function signToken(payloadObj) {
  const body = Buffer.from(JSON.stringify(payloadObj), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyToken(token, expectedType) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(body).digest('base64url');
  if (!safeEqualHexOrStr(sig, expectedSig)) return null;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload || payload.type !== expectedType) return null;
    if (!Number.isFinite(payload.exp) || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

function findLocalDanaQr() {
  for (const name of DANA_QR_FILES) {
    const full = path.resolve(PUBLIC_DIR, name);
    if (full.startsWith(PUBLIC_DIR + path.sep) && fs.existsSync(full)) {
      return full;
    }
  }
  return '';
}

function envSettings() {
  const dp = String(process.env.DEFAULT_PROVIDER || 'auto').toLowerCase();
  const dgp = String(process.env.DEFAULT_GLOBAL_PROVIDER || 'auto').toLowerCase();
  const name = String(process.env.DONATE_NAME || 'ESTEHTIAN').trim().slice(0, 40) || 'ESTEHTIAN';
  const localQr = Boolean(findLocalDanaQr());
  const danaQrUrl = localQr ? '/api/payments/dana-qr' : safeUrl(process.env.DANA_QR_URL || '');
  return {
    name,
    donateUrl: safeUrl(process.env.SAWERIA_DONATE_URL || 'https://saweria.co/aguscad'),
    danaUrl: safeUrl(process.env.DANA_DONATE_URL || ''),
    danaNumber: String(process.env.DANA_NUMBER || '').replace(/[^\d+\s-]/g, '').trim().slice(0, 32),
    danaAccountName: String(process.env.DANA_ACCOUNT_NAME || name).trim().slice(0, 60) || name,
    danaQrUrl,
    globalDonateUrl: safeUrl(process.env.GLOBAL_DONATE_URL || ''),
    paypalMeUrl: safeUrl(process.env.PAYPAL_ME_URL || 'https://www.paypal.com/fefadanayutian'),
    info: String(process.env.DONATE_INFO || '').trim().slice(0, 160),
    globalInfo: String(process.env.GLOBAL_DONATE_INFO || '').trim().slice(0, 200),
    msg: String(process.env.DONATE_MSG || '').trim().slice(0, 240),
    minAmountIdr: Math.max(1000, Math.min(10000000, Math.round(Number(process.env.MIN_AMOUNT_IDR) || 10000))),
    minAmountUsd: Math.max(1, Math.min(1000, Math.round(Number(process.env.MIN_AMOUNT_USD) || 2))),
    defaultProvider: ['auto', 'midtrans', 'stripe', 'paypal', 'saweria', 'kofi', 'dana', 'manual'].includes(dp) ? dp : 'auto',
    defaultGlobalProvider: ['auto', 'stripe', 'paypal', 'kofi', 'manual'].includes(dgp) ? dgp : 'auto'
  };
}

function loadOrders() {
  if (!fs.existsSync(STORE_PATH)) return {};
  // Berkas rusak: hentikan server, jangan menimpanya dengan data kosong.
  const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  if (!raw?.orders || typeof raw.orders !== 'object') throw new Error(`Format tidak valid: ${STORE_PATH}`);
  return raw.orders;
}

let orders = loadOrders();

function saveOrders() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const now = Date.now();
  const entries = Object.entries(orders).filter(([, o]) => {
    if (!o) return false;
    return o.status === 'paid' || now - (o.createdAt || 0) < ORDER_TTL_MS * 2;
  });
  // Order lunas dan order yang masih baru tidak pernah digusur oleh order lain.
  orders = Object.fromEntries(entries);
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify({ orders }, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);
}

function paypalApiBase() {
  return process.env.PAYPAL_MODE === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

async function getPayPalAccessToken() {
  const clientId = process.env.PAYPAL_CLIENT_ID?.trim();
  const clientSecret = process.env.PAYPAL_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return '';
  const auth = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const res = await fetch(`${paypalApiBase()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: 'grant_type=client_credentials'
  });
  if (!res.ok) return '';
  const data = await res.json();
  return String(data?.access_token || '');
}

function currencyMinAmount(currency) {
  const cfg = envSettings();
  if (currency === 'IDR') return cfg.minAmountIdr;
  if (currency === 'USD') return cfg.minAmountUsd;
  const spec = CURRENCIES[currency] || CURRENCIES.USD;
  return spec.minDefault;
}

function providerStatus() {
  const cfg = envSettings();
  const hasMidtrans = Boolean(process.env.MIDTRANS_SERVER_KEY?.trim());
  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const hasStripeWebhookOnly = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const hasPayPal = Boolean(process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim());
  const hasPayPalWebhook = Boolean(hasPayPal && process.env.PAYPAL_WEBHOOK_ID?.trim());
  const hasSaweria = Boolean(process.env.SAWERIA_WEBHOOK_SECRET?.trim());
  const hasKofi = Boolean(process.env.KOFI_VERIFICATION_TOKEN?.trim());
  const hasGlobalUrl = Boolean(cfg.globalDonateUrl);
  const hasPaypalMe = Boolean(cfg.paypalMeUrl);
  return {
    midtrans: {
      configured: hasMidtrans,
      mode: process.env.MIDTRANS_IS_PRODUCTION === 'true' ? 'production' : 'sandbox'
    },
    stripe: {
      configured: hasStripe,
      webhookReady: hasStripeWebhookOnly
    },
    paypal: {
      configured: hasPayPal,
      webhookReady: hasPayPalWebhook,
      hasPaypalMe,
      mode: process.env.PAYPAL_MODE === 'live' ? 'live' : 'sandbox'
    },
    saweria: {
      configured: hasSaweria,
      hasDonateUrl: Boolean(cfg.donateUrl)
    },
    kofi: {
      configured: hasKofi,
      hasGlobalUrl
    },
    dana: {
      configured: Boolean(cfg.danaUrl || cfg.danaNumber || cfg.danaQrUrl),
      hasLink: Boolean(cfg.danaUrl),
      hasNumber: Boolean(cfg.danaNumber),
      hasQr: Boolean(cfg.danaQrUrl)
    },
    manual: {
      configured: Boolean(cfg.info || cfg.donateUrl || cfg.danaNumber || cfg.danaUrl),
      globalConfigured: Boolean(cfg.globalInfo || hasGlobalUrl || hasPaypalMe)
    }
  };
}

function pickActiveProvider(requested, currency = 'IDR') {
  const cfg = envSettings();
  const ps = providerStatus();
  if (requested && requested !== 'auto' && PROVIDERS.has(requested)) return requested;
  if (currency !== 'IDR') {
    if (cfg.defaultGlobalProvider !== 'auto' && PROVIDERS.has(cfg.defaultGlobalProvider)) {
      return cfg.defaultGlobalProvider;
    }
    if (ps.stripe.configured) return 'stripe';
    if (ps.paypal.configured || ps.paypal.hasPaypalMe) return 'paypal';
    if (ps.kofi.configured || ps.kofi.hasGlobalUrl) return 'kofi';
    return 'manual';
  }
  if (cfg.defaultProvider !== 'auto' && PROVIDERS.has(cfg.defaultProvider)) {
    return cfg.defaultProvider;
  }
  if (ps.midtrans.configured) return 'midtrans';
  if (ps.saweria.configured || ps.saweria.hasDonateUrl) return 'saweria';
  if (ps.dana.configured) return 'dana';
  if (ps.stripe.configured) return 'stripe';
  if (ps.paypal.configured) return 'paypal';
  return 'manual';
}

function baseUrl(req) {
  const configured = safeUrl(process.env.APP_URL || '');
  if (configured) return configured.replace(/\/$/, '');
  const proto = req.protocol === 'https' ? 'https' : 'http';
  const host = String(req.get('host') || `127.0.0.1:${PORT}`).replace(/[^A-Za-z0-9.:-]/g, '');
  return `${proto}://${host}`;
}

function issueOrderId() {
  return `PDS-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
}

function markOrderPaid(orderId, paidAmount, source, reference = '') {
  const order = orders[orderId];
  if (!order) return null;
  if (order.status === 'paid') return order;
  if (Number.isFinite(paidAmount) && paidAmount < order.amount) return null;
  order.status = 'paid';
  order.paidAt = Date.now();
  order.paidAmount = Number.isFinite(paidAmount) ? paidAmount : order.amount;
  order.verifiedBy = source;
  order.paymentRef = String(reference || '').slice(0, 120);
  saveOrders();
  return order;
}

// Simple in-memory rate limiter
const rateBuckets = new Map();
function rateLimit(keyPrefix, maxReqs, windowMs) {
  return (req, res, next) => {
    const now = Date.now();
    const ip = String(req.ip || req.socket?.remoteAddress || 'unknown');
    const key = `${keyPrefix}:${ip}`;
    let entry = rateBuckets.get(key);
    if (!entry || now > entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > maxReqs) {
      return res.status(429).json({ error: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.' });
    }
    if (rateBuckets.size > 5000) {
      for (const [k, v] of rateBuckets) if (now > v.resetAt) rateBuckets.delete(k);
    }
    return next();
  };
}

// HTTPS enforcement & security headers
app.use((req, res, next) => {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const isHttps = req.secure || forwardedProto === 'https';
  const rawHost = String(req.get('host') || '');
  const local = isLocalHost(rawHost);

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('X-DNS-Prefetch-Control', 'off');

  if (!isHttps && !local && !req.path.startsWith('/api/webhooks/')) {
    const configuredAppUrl = safeUrl(process.env.APP_URL || '');
    let targetOrigin = '';
    if (configuredAppUrl && configuredAppUrl.startsWith('https://')) {
      try { targetOrigin = new URL(configuredAppUrl).origin; } catch {}
    } else if (/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(rawHost)) {
      targetOrigin = `https://${rawHost}`;
    }
    if (targetOrigin && (req.method === 'GET' || req.method === 'HEAD')) {
      const safePath = String(req.originalUrl || '/').startsWith('/') ? req.originalUrl : '/';
      return res.redirect(301, `${targetOrigin}${safePath}`);
    }
    return res.status(426).json({ error: 'Koneksi wajib menggunakan HTTPS.' });
  }

  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data: https:",
    "connect-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:"
  ];
  if (isHttps && !local) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    cspDirectives.push('upgrade-insecure-requests');
  }
  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
  return next();
});

// Stripe webhook MUST read raw body BEFORE express.json()
app.post('/api/webhooks/stripe', rateLimit('wh-stripe', 120, 60_000), express.raw({ type: 'application/json', limit: '256kb' }), (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) return res.status(503).json({ error: 'Stripe webhook secret not configured' });

  const sigHeader = String(req.headers['stripe-signature'] || '');
  const sigParts = {};
  for (const part of sigHeader.split(',')) {
    const [k, v] = part.split('=');
    if (k && v) sigParts[k.trim()] = v.trim();
  }
  const timestamp = Number(sigParts.t);
  const v1 = sigParts.v1;
  if (!Number.isFinite(timestamp) || !v1 || Math.abs(Date.now() / 1000 - timestamp) > 300) {
    return res.status(401).json({ error: 'Invalid Stripe signature timestamp' });
  }
  const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
  const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
  const expectedSig = crypto.createHmac('sha256', secret).update(signedPayload).digest('hex');
  if (!safeEqualHexOrStr(v1, expectedSig)) {
    return res.status(401).json({ error: 'Invalid Stripe signature' });
  }

  try {
    const event = JSON.parse(rawBody.toString('utf8'));
    if (['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'payment_intent.succeeded'].includes(event?.type)) {
      const obj = event.data?.object || {};
      const orderId = String(obj.client_reference_id || obj.metadata?.order_id || obj.metadata?.orderId || '').toUpperCase();
      if (ORDER_ID_RE.test(orderId) && orders[orderId]) {
        const order = orders[orderId];
        const spec = CURRENCIES[order.currency] || CURRENCIES.USD;
        const rawPaid = Number(obj.amount_total ?? obj.amount_received ?? 0);
        const normalizedPaid = spec.zeroDecimal ? rawPaid : rawPaid / 100;
        const eventCurrency = String(obj.currency || order.currency).toUpperCase();
        if (eventCurrency === order.currency) {
          markOrderPaid(orderId, normalizedPaid, 'stripe', obj.id || event.id);
        }
      }
    }
    return res.json({ received: true });
  } catch {
    return res.status(400).json({ error: 'Invalid JSON payload' });
  }
});

// Fashion AI uses a dedicated bounded parser for optional image payloads.
app.use('/api/fashion-ai', createFashionAiRouter());

// Standard JSON parser for remaining API routes
app.use(express.json({ limit: '128kb' }));

// Midtrans webhook (HTTP Notification)
app.post('/api/webhooks/midtrans', rateLimit('wh-midtrans', 120, 60_000), (req, res) => {
  const serverKey = process.env.MIDTRANS_SERVER_KEY?.trim();
  if (!serverKey) return res.status(503).json({ error: 'Midtrans server key not configured' });

  const { order_id, status_code, gross_amount, signature_key, transaction_status, fraud_status, transaction_id } = req.body || {};
  if (!order_id || !status_code || gross_amount === undefined || !signature_key) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  const computed = crypto
    .createHash('sha512')
    .update(`${String(order_id)}${String(status_code)}${String(gross_amount)}${serverKey}`)
    .digest('hex');
  if (!safeEqualHexOrStr(computed, String(signature_key))) {
    return res.status(401).json({ error: 'Invalid Midtrans signature' });
  }

  const orderId = String(order_id).toUpperCase();
  const isSettled = transaction_status === 'settlement' || (transaction_status === 'capture' && (!fraud_status || fraud_status === 'accept'));
  if (isSettled && ORDER_ID_RE.test(orderId) && orders[orderId]) {
    markOrderPaid(orderId, Number(gross_amount), 'midtrans', transaction_id || orderId);
  }
  return res.json({ ok: true });
});

// Saweria webhook
app.post('/api/webhooks/saweria', rateLimit('wh-saweria', 120, 60_000), (req, res) => {
  const secret = process.env.SAWERIA_WEBHOOK_SECRET?.trim();
  if (!secret) return res.status(503).json({ error: 'Saweria webhook secret not configured' });

  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const provided = String(req.headers['x-saweria-secret'] || req.headers['x-webhook-secret'] || bearer || '');
  if (!safeEqualHexOrStr(provided, secret)) {
    return res.status(401).json({ error: 'Invalid Saweria webhook secret' });
  }

  const body = req.body || {};
  const msg = String(body.message || body.donator_name || '').toUpperCase();
  const amount = Number(body.amount_raw ?? body.amount ?? 0);
  const match = msg.match(/PDS-[A-Z0-9]{6,20}/);
  if (match && orders[match[0]]) {
    const order = orders[match[0]];
    if (order.currency === 'IDR' && amount >= order.amount) {
      markOrderPaid(order.orderId, amount, 'saweria', body.id || match[0]);
    }
  }
  return res.json({ ok: true });
});

// Ko-fi webhook (supports form-urlencoded `data` JSON or direct JSON)
app.post('/api/webhooks/kofi', rateLimit('wh-kofi', 120, 60_000), express.urlencoded({ extended: false, limit: '128kb' }), (req, res) => {
  const token = process.env.KOFI_VERIFICATION_TOKEN?.trim();
  if (!token) return res.status(503).json({ error: 'Ko-fi verification token not configured' });

  let payload = req.body || {};
  if (typeof payload.data === 'string') {
    try {
      payload = JSON.parse(payload.data);
    } catch {
      return res.status(400).json({ error: 'Invalid Ko-fi JSON payload' });
    }
  }
  if (!safeEqualHexOrStr(String(payload?.verification_token || ''), token)) {
    return res.status(401).json({ error: 'Invalid Ko-fi verification token' });
  }

  const msg = `${String(payload.message || '')} ${String(payload.from_name || '')}`.toUpperCase();
  const amount = Number(payload.amount || 0);
  const currency = String(payload.currency || 'USD').toUpperCase();
  const match = msg.match(/PDS-[A-Z0-9]{6,20}/);
  if (match && orders[match[0]]) {
    const order = orders[match[0]];
    if (currency === order.currency && amount >= order.amount) {
      markOrderPaid(order.orderId, amount, 'kofi', payload.kofi_transaction_id || payload.message_id || match[0]);
    }
  }
  return res.json({ ok: true });
});

// PayPal webhook (verified via PayPal Notifications API)
app.post('/api/webhooks/paypal', rateLimit('wh-paypal', 120, 60_000), async (req, res) => {
  const webhookId = process.env.PAYPAL_WEBHOOK_ID?.trim();
  if (!webhookId || !process.env.PAYPAL_CLIENT_ID?.trim() || !process.env.PAYPAL_CLIENT_SECRET?.trim()) {
    return res.status(503).json({ error: 'PayPal webhook not configured' });
  }

  const transmissionId = String(req.headers['paypal-transmission-id'] || '');
  const transmissionTime = String(req.headers['paypal-transmission-time'] || '');
  const certUrl = String(req.headers['paypal-cert-url'] || '');
  const authAlgo = String(req.headers['paypal-auth-algo'] || '');
  const transmissionSig = String(req.headers['paypal-transmission-sig'] || '');
  if (!transmissionId || !transmissionTime || !certUrl || !authAlgo || !transmissionSig) {
    return res.status(401).json({ error: 'Missing PayPal signature headers' });
  }

  try {
    const accessToken = await getPayPalAccessToken();
    if (!accessToken) return res.status(502).json({ error: 'Failed to authenticate with PayPal' });
    const verifyRes = await fetch(`${paypalApiBase()}/v1/notifications/verify-webhook-signature`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        auth_algo: authAlgo,
        cert_url: certUrl,
        transmission_id: transmissionId,
        transmission_sig: transmissionSig,
        transmission_time: transmissionTime,
        webhook_id: webhookId,
        webhook_event: req.body || {}
      })
    });
    const verifyData = await verifyRes.json().catch(() => ({}));
    if (!verifyRes.ok || verifyData?.verification_status !== 'SUCCESS') {
      return res.status(401).json({ error: 'Invalid PayPal webhook signature' });
    }

    const event = req.body || {};
    if (event.event_type === 'PAYMENT.CAPTURE.COMPLETED') {
      const resource = event.resource || {};
      const orderId = String(resource.custom_id || resource.invoice_id || '').toUpperCase();
      if (ORDER_ID_RE.test(orderId) && orders[orderId] && resource.status === 'COMPLETED') {
        const order = orders[orderId];
        const paidAmt = Number(resource.amount?.value || 0);
        const paidCurr = String(resource.amount?.currency_code || '').toUpperCase();
        if (paidCurr === order.currency && paidAmt >= order.amount) {
          markOrderPaid(orderId, paidAmt, 'paypal', resource.id || event.id);
        }
      }
    }
    return res.json({ received: true });
  } catch {
    return res.status(502).json({ error: 'PayPal verification failed' });
  }
});

// Serve allowlisted local DANA QRIS image file if provided in public/dana-qris.(png|jpg|jpeg|webp)
app.get('/api/payments/dana-qr', (_req, res) => {
  const qrPath = findLocalDanaQr();
  if (!qrPath) return res.status(404).json({ error: 'File QR DANA belum tersedia.' });
  return res.sendFile(qrPath);
});

// Public payment configuration (NEVER returns secrets)
app.get('/api/payments/config', (req, res) => {
  const cfg = envSettings();
  const ps = providerStatus();
  const appBase = baseUrl(req);
  const localVerifiedReady = Boolean(ps.midtrans.configured || ps.saweria.configured || ps.stripe.configured || ps.paypal.configured);
  const globalVerifiedReady = Boolean(ps.stripe.configured || ps.paypal.configured || ps.kofi.configured);
  res.json({
    settings: cfg,
    currencies: Object.keys(CURRENCIES),
    activeProvider: pickActiveProvider('auto', 'IDR'),
    activeGlobalProvider: pickActiveProvider('auto', 'USD'),
    localVerifiedReady,
    globalVerifiedReady,
    providers: ps,
    webhooks: {
      midtrans: `${appBase}/api/webhooks/midtrans`,
      stripe: `${appBase}/api/webhooks/stripe`,
      paypal: `${appBase}/api/webhooks/paypal`,
      saweria: `${appBase}/api/webhooks/saweria`,
      kofi: `${appBase}/api/webhooks/kofi`
    }
  });
});

// Create payment order directly on the server
app.post('/api/payments/orders', rateLimit('create-order', 10, 60_000), rateLimit('create-order-hour', 30, 3_600_000), async (req, res) => {
  const cutoff = Date.now() - ORDER_TTL_MS * 2;
  const unpaid = Object.values(orders).filter(o => o.status !== 'paid' && (o.createdAt || 0) > cutoff).length;
  if (unpaid >= MAX_UNPAID_ORDERS) {
    return res.status(503).json({ error: 'Antrean order sedang penuh. Coba lagi nanti.' });
  }
  const cfg = envSettings();
  const body = req.body || {};
  const requestedCurr = String(body.currency || 'IDR').toUpperCase();
  const currency = Object.prototype.hasOwnProperty.call(CURRENCIES, requestedCurr) ? requestedCurr : 'IDR';
  const spec = CURRENCIES[currency];
  const minAmt = currencyMinAmount(currency);
  const maxAmt = spec.max;
  const rawAmt = Math.round(Number(body.amount) || minAmt);
  if (!Number.isFinite(rawAmt) || rawAmt < minAmt || rawAmt > maxAmt) {
    return res.status(400).json({ error: `Nominal harus antara ${minAmt} dan ${maxAmt} ${currency}.` });
  }

  const donorName = String(body.donorName || '').trim().slice(0, 60);
  const fileName = String(body.fileName || 'pattern-aama.dxf').trim().replace(/[^A-Za-z0-9._-]/g, '_').slice(0, 64) || 'pattern-aama.dxf';
  const provider = pickActiveProvider(String(body.provider || 'auto'), currency);
  const orderId = issueOrderId();
  const statusToken = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  let paymentUrl = '';
  let externalOrderId = '';
  let checkoutError = '';

  const ps = providerStatus();
  const appBase = baseUrl(req);
  const isGlobal = currency !== 'IDR';

  try {
    if (provider === 'midtrans' && ps.midtrans.configured) {
      const apiBase = process.env.MIDTRANS_IS_PRODUCTION === 'true'
        ? 'https://app.midtrans.com/snap/v1/transactions'
        : 'https://app.sandbox.midtrans.com/snap/v1/transactions';
      const idrAmt = Math.round(rawAmt * spec.toIdr);
      const auth = Buffer.from(`${process.env.MIDTRANS_SERVER_KEY.trim()}:`).toString('base64');
      const snapRes = await fetch(apiBase, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Basic ${auth}` },
        body: JSON.stringify({
          transaction_details: { order_id: orderId, gross_amount: idrAmt },
          customer_details: donorName ? { first_name: donorName } : undefined,
          item_details: [{ id: 'dxf-export', price: idrAmt, quantity: 1, name: `Donasi & DXF (${fileName})`.slice(0, 50) }]
        })
      });
      const data = await snapRes.json();
      if (snapRes.ok && data?.redirect_url) {
        paymentUrl = safeUrl(data.redirect_url);
      } else {
        checkoutError = 'Gagal membuat sesi pembayaran Midtrans.';
      }
    } else if (provider === 'stripe' && ps.stripe.configured) {
      const form = new URLSearchParams();
      form.set('mode', 'payment');
      form.set('client_reference_id', orderId);
      form.set('metadata[order_id]', orderId);
      form.set('success_url', `${appBase}/?paid_order=${encodeURIComponent(orderId)}`);
      form.set('cancel_url', `${appBase}/`);
      form.set('line_items[0][quantity]', '1');
      form.set('line_items[0][price_data][currency]', currency.toLowerCase());
      form.set('line_items[0][price_data][unit_amount]', String(spec.zeroDecimal ? rawAmt : rawAmt * 100));
      form.set('line_items[0][price_data][product_data][name]', `Donation & DXF Export (${fileName})`);
      const stRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY.trim()}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString()
      });
      const data = await stRes.json();
      if (stRes.ok && data?.url) {
        paymentUrl = safeUrl(data.url);
        externalOrderId = String(data.id || '').slice(0, 100);
      } else {
        checkoutError = 'Gagal membuat sesi pembayaran Stripe.';
      }
    } else if (provider === 'paypal' && ps.paypal.configured) {
      const ppCurr = currency === 'IDR' ? 'USD' : currency;
      const ppVal = currency === 'IDR' ? Math.max(1, Math.round(rawAmt / 15500)) : rawAmt;
      const accessToken = await getPayPalAccessToken();
      if (accessToken) {
        const ppRes = await fetch(`${paypalApiBase()}/v2/checkout/orders`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
            'PayPal-Request-Id': orderId
          },
          body: JSON.stringify({
            intent: 'CAPTURE',
            purchase_units: [{
              reference_id: orderId,
              custom_id: orderId,
              description: `Donation & DXF Export (${fileName})`.slice(0, 120),
              amount: {
                currency_code: ppCurr,
                value: CURRENCIES[ppCurr]?.zeroDecimal ? String(ppVal) : Number(ppVal).toFixed(2)
              }
            }],
            application_context: {
              brand_name: cfg.name.slice(0, 40),
              user_action: 'PAY_NOW',
              return_url: `${appBase}/?paid_order=${encodeURIComponent(orderId)}&provider=paypal`,
              cancel_url: `${appBase}/`
            }
          })
        });
        const data = await ppRes.json().catch(() => ({}));
        const approveLink = Array.isArray(data?.links) ? data.links.find((l) => l.rel === 'approve')?.href : '';
        if (ppRes.ok && approveLink) {
          paymentUrl = safeUrl(approveLink);
          externalOrderId = String(data.id || '').slice(0, 100);
        } else {
          checkoutError = 'Gagal membuat sesi pembayaran PayPal.';
        }
      } else {
        checkoutError = 'Gagal autentikasi dengan PayPal.';
      }
    } else if (provider === 'dana') {
      paymentUrl = cfg.danaUrl || cfg.donateUrl;
    } else if (provider === 'paypal') {
      paymentUrl = cfg.paypalMeUrl || cfg.globalDonateUrl || cfg.donateUrl;
    } else if (provider === 'kofi') {
      paymentUrl = cfg.globalDonateUrl || cfg.paypalMeUrl || cfg.donateUrl;
    } else if (isGlobal) {
      paymentUrl = cfg.globalDonateUrl || cfg.paypalMeUrl || cfg.donateUrl;
    } else {
      paymentUrl = cfg.donateUrl || cfg.danaUrl || cfg.globalDonateUrl || cfg.paypalMeUrl;
    }
  } catch {
    checkoutError = 'Tidak dapat terhubung ke penyedia pembayaran saat ini.';
  }

  const order = {
    orderId,
    statusToken,
    amount: rawAmt,
    currency,
    provider,
    donorName,
    fileName,
    paymentUrl,
    externalOrderId,
    status: 'pending',
    createdAt: now,
    expiresAt: now + ORDER_TTL_MS,
    paidAt: null,
    paidAmount: null,
    verifiedBy: null,
    paymentRef: ''
  };
  orders[orderId] = order;
  saveOrders();

  const danaText = cfg.danaNumber ? `DANA ${cfg.danaNumber} (${cfg.danaAccountName})` : '';
  const displayInfo = isGlobal
    ? (cfg.globalInfo || cfg.info)
    : (provider === 'dana' ? (danaText || cfg.info) : (cfg.info || danaText));

  return res.status(201).json({
    orderId,
    statusToken,
    amount: order.amount,
    currency: order.currency,
    provider: order.provider,
    status: order.status,
    paymentUrl: order.paymentUrl,
    info: displayInfo,
    checkoutError
  });
});

// Capture an approved PayPal order on return (requires per-order statusToken)
app.post('/api/payments/orders/:orderId/capture-paypal', rateLimit('pp-capture', 20, 60_000), async (req, res) => {
  const orderId = String(req.params.orderId || '').toUpperCase();
  if (!ORDER_ID_RE.test(orderId)) return res.status(400).json({ error: 'Invalid order ID' });
  const order = orders[orderId];
  if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });

  const token = String(req.headers['x-order-token'] || req.body?.statusToken || '');
  if (!safeEqualHexOrStr(token, order.statusToken)) {
    return res.status(403).json({ error: 'Token order tidak valid.' });
  }
  if (order.status === 'paid') {
    return res.json({
      orderId: order.orderId,
      status: 'paid',
      verifiedBy: order.verifiedBy,
      downloadToken: signToken({ type: 'download', orderId: order.orderId, exp: Date.now() + DOWNLOAD_TOKEN_TTL_MS })
    });
  }
  if (!order.externalOrderId || order.provider !== 'paypal') {
    return res.status(400).json({ error: 'Order bukan sesi PayPal API.' });
  }

  try {
    const accessToken = await getPayPalAccessToken();
    if (!accessToken) return res.status(503).json({ error: 'PayPal API belum dikonfigurasi.' });
    const capRes = await fetch(`${paypalApiBase()}/v2/checkout/orders/${encodeURIComponent(order.externalOrderId)}/capture`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' }
    });
    const capData = await capRes.json().catch(() => ({}));
    const unit = capData?.purchase_units?.[0];
    const capture = unit?.payments?.captures?.[0];
    const capStatus = capture?.status || capData?.status;
    if (capRes.ok && capStatus === 'COMPLETED') {
      const paidVal = Number(capture?.amount?.value || 0);
      const paidCurr = String(capture?.amount?.currency_code || order.currency).toUpperCase();
      const expectedAmt = order.currency === 'IDR' ? Math.max(1, Math.round(order.amount / 15500)) : order.amount;
      if (paidCurr === (order.currency === 'IDR' ? 'USD' : order.currency) && paidVal >= expectedAmt) {
        markOrderPaid(orderId, order.amount, 'paypal', capture?.id || order.externalOrderId);
        return res.json({
          orderId: order.orderId,
          status: 'paid',
          verifiedBy: 'paypal',
          downloadToken: signToken({ type: 'download', orderId: order.orderId, exp: Date.now() + DOWNLOAD_TOKEN_TTL_MS })
        });
      }
    }
    return res.status(409).json({ error: 'Pembayaran PayPal belum selesai.' });
  } catch {
    return res.status(502).json({ error: 'Gagal memverifikasi pembayaran PayPal.' });
  }
});

// Poll payment status (protected by per-order statusToken)
app.get('/api/payments/orders/:orderId/status', rateLimit('poll-order', 180, 60_000), (req, res) => {
  const orderId = String(req.params.orderId || '').toUpperCase();
  if (!ORDER_ID_RE.test(orderId)) return res.status(400).json({ error: 'Invalid order ID' });
  const order = orders[orderId];
  if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });

  const token = String(req.headers['x-order-token'] || req.query.token || '');
  if (!safeEqualHexOrStr(token, order.statusToken)) {
    return res.status(403).json({ error: 'Token order tidak valid.' });
  }

  const response = {
    orderId: order.orderId,
    status: order.status,
    amount: order.amount,
    currency: order.currency,
    provider: order.provider,
    paidAt: order.paidAt,
    verifiedBy: order.verifiedBy
  };
  if (order.status === 'paid') {
    response.downloadToken = signToken({
      type: 'download',
      orderId: order.orderId,
      exp: Date.now() + DOWNLOAD_TOKEN_TTL_MS
    });
  }
  return res.json(response);
});

// Verify signed download token on the server before authorizing DXF download
app.post('/api/payments/verify-download', rateLimit('verify-dl', 60, 60_000), (req, res) => {
  const token = String(req.body?.downloadToken || '');
  const payload = verifyToken(token, 'download');
  if (!payload) return res.status(403).json({ error: 'Token unduhan tidak valid atau kedaluwarsa.' });
  const order = orders[payload.orderId];
  if (!order || order.status !== 'paid') {
    return res.status(403).json({ error: 'Pembayaran belum terverifikasi di server.' });
  }
  return res.json({ ok: true, orderId: order.orderId, verifiedBy: order.verifiedBy, paidAt: order.paidAt });
});

// Block unknown /api routes cleanly
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Serve only encrypted index.html (never expose src/, scripts/, data/, or .env)
app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

const sslCertPath = process.env.SSL_CERT_PATH?.trim();
const sslKeyPath = process.env.SSL_KEY_PATH?.trim();
if (sslCertPath && sslKeyPath && fs.existsSync(sslCertPath) && fs.existsSync(sslKeyPath)) {
  const tlsOptions = {
    cert: fs.readFileSync(sslCertPath),
    key: fs.readFileSync(sslKeyPath)
  };
  https.createServer(tlsOptions, app).listen(PORT, '0.0.0.0', () => {
    console.log(`FASHION STYLE HTTPS server listening on https://0.0.0.0:${PORT}`);
  });
} else {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FASHION STYLE server listening on http://0.0.0.0:${PORT}`);
  });
}
