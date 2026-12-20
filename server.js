import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'payments-store.json');
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const ORDER_ID_RE = /^PDS-[A-Z0-9]{6,20}$/;
const PROVIDERS = new Set(['midtrans', 'stripe', 'paypal', 'saweria', 'kofi', 'manual']);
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
const ADMIN_TOKEN_TTL_MS = 4 * 60 * 60 * 1000;
const DOWNLOAD_TOKEN_TTL_MS = 2 * 60 * 60 * 1000;

app.disable('x-powered-by');
app.set('trust proxy', 1);

function safeUrl(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 400) return '';
  try {
    const u = new URL(s);
    return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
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

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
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

const DEFAULT_SETTINGS = {
  name: 'ESTEHTIAN',
  donateUrl: safeUrl(process.env.SAWERIA_DONATE_URL || ''),
  globalDonateUrl: safeUrl(process.env.GLOBAL_DONATE_URL || ''),
  paypalMeUrl: safeUrl(process.env.PAYPAL_ME_URL || ''),
  info: '',
  globalInfo: '',
  msg: '',
  minAmountIdr: 10000,
  minAmountUsd: 2,
  defaultProvider: 'auto',
  defaultGlobalProvider: 'auto',
  requireServerVerify: true
};

function loadStore() {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return { adminHash: null, settings: { ...DEFAULT_SETTINGS }, orders: {} };
    }
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    return {
      adminHash: typeof raw.adminHash === 'string' ? raw.adminHash : null,
      settings: {
        name: String(raw.settings?.name || DEFAULT_SETTINGS.name).slice(0, 40),
        donateUrl: safeUrl(raw.settings?.donateUrl || DEFAULT_SETTINGS.donateUrl),
        globalDonateUrl: safeUrl(raw.settings?.globalDonateUrl || DEFAULT_SETTINGS.globalDonateUrl),
        paypalMeUrl: safeUrl(raw.settings?.paypalMeUrl || DEFAULT_SETTINGS.paypalMeUrl),
        info: String(raw.settings?.info || '').slice(0, 160),
        globalInfo: String(raw.settings?.globalInfo || '').slice(0, 200),
        msg: String(raw.settings?.msg || '').slice(0, 240),
        minAmountIdr: Math.max(1000, Math.min(10000000, Math.round(Number(raw.settings?.minAmountIdr) || 10000))),
        minAmountUsd: Math.max(1, Math.min(1000, Math.round(Number(raw.settings?.minAmountUsd) || 2))),
        defaultProvider: ['auto', 'midtrans', 'stripe', 'paypal', 'saweria', 'kofi', 'manual'].includes(raw.settings?.defaultProvider)
          ? raw.settings.defaultProvider
          : 'auto',
        defaultGlobalProvider: ['auto', 'stripe', 'paypal', 'kofi', 'manual'].includes(raw.settings?.defaultGlobalProvider)
          ? raw.settings.defaultGlobalProvider
          : 'auto',
        requireServerVerify: raw.settings?.requireServerVerify !== false
      },
      orders: raw.orders && typeof raw.orders === 'object' ? raw.orders : {}
    };
  } catch {
    return { adminHash: null, settings: { ...DEFAULT_SETTINGS }, orders: {} };
  }
}

let store = loadStore();

function saveStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  // Prune expired unpaid orders older than 48h and keep max 500 orders
  const now = Date.now();
  const entries = Object.entries(store.orders).filter(([, o]) => {
    if (!o) return false;
    return o.status === 'paid' || now - (o.createdAt || 0) < ORDER_TTL_MS * 2;
  });
  entries.sort((a, b) => (b[1].createdAt || 0) - (a[1].createdAt || 0));
  store.orders = Object.fromEntries(entries.slice(0, 500));
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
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
  if (currency === 'IDR') return store.settings.minAmountIdr;
  if (currency === 'USD') return store.settings.minAmountUsd;
  const spec = CURRENCIES[currency] || CURRENCIES.USD;
  return spec.minDefault;
}

function providerStatus() {
  const hasMidtrans = Boolean(process.env.MIDTRANS_SERVER_KEY?.trim());
  const hasStripe = Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const hasStripeWebhookOnly = Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim());
  const hasPayPal = Boolean(process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim());
  const hasPayPalWebhook = Boolean(hasPayPal && process.env.PAYPAL_WEBHOOK_ID?.trim());
  const hasSaweria = Boolean(process.env.SAWERIA_WEBHOOK_SECRET?.trim());
  const hasKofi = Boolean(process.env.KOFI_VERIFICATION_TOKEN?.trim());
  const hasGlobalUrl = Boolean(safeUrl(store.settings.globalDonateUrl || process.env.GLOBAL_DONATE_URL || ''));
  const hasPaypalMe = Boolean(safeUrl(store.settings.paypalMeUrl || process.env.PAYPAL_ME_URL || ''));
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
      hasDonateUrl: Boolean(safeUrl(store.settings.donateUrl || process.env.SAWERIA_DONATE_URL || ''))
    },
    kofi: {
      configured: hasKofi,
      hasGlobalUrl
    },
    manual: {
      configured: Boolean(store.settings.info?.trim() || store.settings.donateUrl?.trim()),
      globalConfigured: Boolean(store.settings.globalInfo?.trim() || hasGlobalUrl || hasPaypalMe)
    }
  };
}

function pickActiveProvider(requested, currency = 'IDR') {
  const ps = providerStatus();
  if (requested && requested !== 'auto' && PROVIDERS.has(requested)) return requested;
  if (currency !== 'IDR') {
    if (store.settings.defaultGlobalProvider !== 'auto' && PROVIDERS.has(store.settings.defaultGlobalProvider)) {
      return store.settings.defaultGlobalProvider;
    }
    if (ps.stripe.configured) return 'stripe';
    if (ps.paypal.configured || ps.paypal.hasPaypalMe) return 'paypal';
    if (ps.kofi.configured || ps.kofi.hasGlobalUrl) return 'kofi';
    return 'manual';
  }
  if (store.settings.defaultProvider !== 'auto' && PROVIDERS.has(store.settings.defaultProvider)) {
    return store.settings.defaultProvider;
  }
  if (ps.midtrans.configured) return 'midtrans';
  if (ps.saweria.configured || ps.saweria.hasDonateUrl) return 'saweria';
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
  const order = store.orders[orderId];
  if (!order) return null;
  if (order.status === 'paid') return order;
  if (Number.isFinite(paidAmount) && paidAmount < order.amount) return null;
  order.status = 'paid';
  order.paidAt = Date.now();
  order.paidAmount = Number.isFinite(paidAmount) ? paidAmount : order.amount;
  order.verifiedBy = source;
  order.paymentRef = String(reference || '').slice(0, 120);
  saveStore();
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

function requireAdmin(req, res, next) {
  const auth = String(req.headers.authorization || '');
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const payload = verifyToken(token, 'admin');
  if (!payload) return res.status(401).json({ error: 'Sesi admin tidak valid atau sudah berakhir.' });
  req.admin = payload;
  return next();
}

function hasEnvAdmin() {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.length >= 6);
}

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  next();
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
      if (ORDER_ID_RE.test(orderId) && store.orders[orderId]) {
        const order = store.orders[orderId];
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
  if (isSettled && ORDER_ID_RE.test(orderId) && store.orders[orderId]) {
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
  if (match && store.orders[match[0]]) {
    const order = store.orders[match[0]];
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
  if (match && store.orders[match[0]]) {
    const order = store.orders[match[0]];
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
      if (ORDER_ID_RE.test(orderId) && store.orders[orderId] && resource.status === 'COMPLETED') {
        const order = store.orders[orderId];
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

// Public payment configuration (NEVER returns secrets)
app.get('/api/payments/config', (req, res) => {
  const ps = providerStatus();
  const appBase = baseUrl(req);
  res.json({
    settings: {
      name: store.settings.name,
      donateUrl: safeUrl(store.settings.donateUrl || process.env.SAWERIA_DONATE_URL || ''),
      globalDonateUrl: safeUrl(store.settings.globalDonateUrl || process.env.GLOBAL_DONATE_URL || ''),
      paypalMeUrl: safeUrl(store.settings.paypalMeUrl || process.env.PAYPAL_ME_URL || ''),
      info: store.settings.info,
      globalInfo: store.settings.globalInfo,
      msg: store.settings.msg,
      minAmountIdr: store.settings.minAmountIdr,
      minAmountUsd: store.settings.minAmountUsd,
      defaultProvider: store.settings.defaultProvider,
      defaultGlobalProvider: store.settings.defaultGlobalProvider,
      requireServerVerify: store.settings.requireServerVerify
    },
    currencies: Object.keys(CURRENCIES),
    activeProvider: pickActiveProvider('auto', 'IDR'),
    activeGlobalProvider: pickActiveProvider('auto', 'USD'),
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

// Create payment order on the server
app.post('/api/payments/orders', rateLimit('create-order', 30, 60_000), async (req, res) => {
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
              brand_name: store.settings.name.slice(0, 40),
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
    } else if (provider === 'paypal') {
      paymentUrl = safeUrl(store.settings.paypalMeUrl || process.env.PAYPAL_ME_URL || store.settings.globalDonateUrl || process.env.GLOBAL_DONATE_URL || '');
    } else if (provider === 'kofi') {
      paymentUrl = safeUrl(store.settings.globalDonateUrl || process.env.GLOBAL_DONATE_URL || store.settings.paypalMeUrl || process.env.PAYPAL_ME_URL || '');
    } else if (isGlobal) {
      paymentUrl = safeUrl(store.settings.globalDonateUrl || process.env.GLOBAL_DONATE_URL || store.settings.paypalMeUrl || process.env.PAYPAL_ME_URL || store.settings.donateUrl || process.env.SAWERIA_DONATE_URL || '');
    } else {
      paymentUrl = safeUrl(store.settings.donateUrl || process.env.SAWERIA_DONATE_URL || '');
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
  store.orders[orderId] = order;
  saveStore();

  const displayInfo = isGlobal
    ? (store.settings.globalInfo || store.settings.info)
    : store.settings.info;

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
  const order = store.orders[orderId];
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
  const order = store.orders[orderId];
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
  const order = store.orders[payload.orderId];
  if (!order || order.status !== 'paid') {
    return res.status(403).json({ error: 'Pembayaran belum terverifikasi di server.' });
  }
  return res.json({ ok: true, orderId: order.orderId, verifiedBy: order.verifiedBy, paidAt: order.paidAt });
});

// Admin status & first-run bootstrap
app.get('/api/admin/status', (_req, res) => {
  res.json({
    configured: hasEnvAdmin() || Boolean(store.adminHash),
    envOverride: hasEnvAdmin()
  });
});

app.post('/api/admin/setup', rateLimit('admin-setup', 10, 60_000), (req, res) => {
  if (hasEnvAdmin() || store.adminHash) {
    return res.status(403).json({ error: 'Password admin sudah diatur.' });
  }
  const passcode = String(req.body?.passcode || '');
  if (passcode.length < 6 || passcode.length > 100) {
    return res.status(400).json({ error: 'Password admin minimal 6 karakter.' });
  }
  store.adminHash = hashPassword(passcode);
  saveStore();
  const token = signToken({ type: 'admin', exp: Date.now() + ADMIN_TOKEN_TTL_MS });
  return res.status(201).json({ token });
});

app.post('/api/admin/login', rateLimit('admin-login', 15, 60_000), (req, res) => {
  const passcode = String(req.body?.passcode || '');
  let ok = false;
  if (hasEnvAdmin()) {
    ok = safeEqualHexOrStr(passcode, process.env.ADMIN_PASSCODE);
  } else if (store.adminHash) {
    ok = verifyPassword(passcode, store.adminHash);
  } else {
    return res.status(400).json({ error: 'Password admin belum dibuat.' });
  }
  if (!ok) return res.status(401).json({ error: 'Password admin salah.' });
  const token = signToken({ type: 'admin', exp: Date.now() + ADMIN_TOKEN_TTL_MS });
  return res.json({ token });
});

app.put('/api/admin/settings', requireAdmin, (req, res) => {
  const b = req.body || {};
  const rawUrl = String(b.donateUrl || '').trim();
  const validUrl = rawUrl ? safeUrl(rawUrl) : '';
  if (rawUrl && !validUrl) {
    return res.status(400).json({ error: 'URL donasi lokal harus diawali https:// atau http://.' });
  }
  const rawGlobalUrl = String(b.globalDonateUrl || '').trim();
  const validGlobalUrl = rawGlobalUrl ? safeUrl(rawGlobalUrl) : '';
  if (rawGlobalUrl && !validGlobalUrl) {
    return res.status(400).json({ error: 'URL donasi global harus diawali https:// atau http://.' });
  }
  const rawPaypalMe = String(b.paypalMeUrl || '').trim();
  const validPaypalMe = rawPaypalMe ? safeUrl(rawPaypalMe) : '';
  if (rawPaypalMe && !validPaypalMe) {
    return res.status(400).json({ error: 'URL PayPal.me harus diawali https:// atau http://.' });
  }
  store.settings = {
    name: String(b.name || 'ESTEHTIAN').trim().slice(0, 40) || 'ESTEHTIAN',
    donateUrl: validUrl,
    globalDonateUrl: validGlobalUrl,
    paypalMeUrl: validPaypalMe,
    info: String(b.info || '').trim().slice(0, 160),
    globalInfo: String(b.globalInfo || '').trim().slice(0, 200),
    msg: String(b.msg || '').trim().slice(0, 240),
    minAmountIdr: Math.max(1000, Math.min(10000000, Math.round(Number(b.minAmountIdr) || 10000))),
    minAmountUsd: Math.max(1, Math.min(1000, Math.round(Number(b.minAmountUsd) || 2))),
    defaultProvider: ['auto', 'midtrans', 'stripe', 'paypal', 'saweria', 'kofi', 'manual'].includes(b.defaultProvider)
      ? b.defaultProvider
      : 'auto',
    defaultGlobalProvider: ['auto', 'stripe', 'paypal', 'kofi', 'manual'].includes(b.defaultGlobalProvider)
      ? b.defaultGlobalProvider
      : 'auto',
    requireServerVerify: Boolean(b.requireServerVerify)
  };
  saveStore();
  return res.json({ ok: true, settings: store.settings });
});

app.get('/api/admin/orders', requireAdmin, (_req, res) => {
  const orders = Object.values(store.orders)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
    .slice(0, 100)
    .map(({ statusToken: _secret, ...pub }) => pub);
  res.json({ orders });
});

app.post('/api/admin/orders/:orderId/mark-paid', requireAdmin, (req, res) => {
  const orderId = String(req.params.orderId || '').toUpperCase();
  if (!ORDER_ID_RE.test(orderId)) return res.status(400).json({ error: 'Order ID tidak valid.' });
  const order = store.orders[orderId];
  if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });
  const updated = markOrderPaid(orderId, order.amount, 'admin-manual', 'manual-approval');
  const { statusToken: _secret, ...pub } = updated;
  return res.json({ ok: true, order: pub });
});

// Block unknown /api routes cleanly
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Serve only encrypted index.html (never expose src/, scripts/, data/, or .env)
app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`PDS 2D server listening on http://0.0.0.0:${PORT}`);
});
