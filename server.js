import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createFashionAiRouter } from './src/fashion-ai/http/router.js';
import { GoogleGenAI } from '@google/genai';
import { requireFirebaseAuth } from './src/auth/firebase.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'payments-store.json');
const PUBLIC_DIR = path.resolve(__dirname, 'public');
const THREE_DIR = path.resolve(__dirname, 'node_modules', 'three');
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
const PAYMENT_TIERS = [
  { id: 'small', maxBytes: 10 * 1024, labelId: 'Ringan (≤ 10 KB)', labelEn: 'Small (≤ 10 KB)', idr: 5000, usd: 1 },
  { id: 'medium', maxBytes: 50 * 1024, labelId: 'Sedang (10–50 KB)', labelEn: 'Medium (10–50 KB)', idr: 10000, usd: 2 },
  { id: 'large', maxBytes: 150 * 1024, labelId: 'Besar (50–150 KB)', labelEn: 'Large (50–150 KB)', idr: 20000, usd: 3.5 },
  { id: 'xl', maxBytes: 500 * 1024, labelId: 'Kompleks (150–500 KB)', labelEn: 'Complex (150–500 KB)', idr: 35000, usd: 5 },
  { id: 'pro', maxBytes: 50 * 1024 * 1024, labelId: 'Sangat Besar (> 500 KB)', labelEn: 'Extra Large (> 500 KB)', idr: 50000, usd: 7.5 }
];

function computeTierServer(bytes, currency = 'IDR') {
  const cleanBytes = Math.max(0, Math.min(50 * 1024 * 1024, Math.floor(Number(bytes) || 0)));
  const tier = PAYMENT_TIERS.find(t => cleanBytes <= t.maxBytes) || PAYMENT_TIERS[PAYMENT_TIERS.length - 1];
  const curr = Object.prototype.hasOwnProperty.call(CURRENCIES, currency) ? currency : 'IDR';
  const spec = CURRENCIES[curr];
  let amount = tier.idr;
  if (curr === 'USD') amount = tier.usd;
  else if (curr !== 'IDR') {
    const conv = (tier.usd * 15500) / spec.toIdr;
    amount = spec.zeroDecimal ? Math.ceil(conv / 100) * 100 : Math.max(1, Math.round(conv * 100) / 100);
  }
  return {
    bytes: cleanBytes,
    kb: Math.max(0.1, Math.round((cleanBytes / 1024) * 10) / 10),
    tierId: tier.id,
    maxBytes: tier.maxBytes,
    labelId: tier.labelId,
    labelEn: tier.labelEn,
    amount,
    currency: curr
  };
}

const DEFAULT_ALLOWED_HOSTS = ['aguscad.online', 'www.aguscad.online'];
const EXTRA_ALLOWED_HOSTS = String(process.env.ALLOWED_HOSTS || '')
  .split(',')
  .map(h => h.trim().toLowerCase().replace(/:\d+$/, ''))
  .filter(Boolean);
const ALLOWED_HOSTS = new Set([...DEFAULT_ALLOWED_HOSTS, ...EXTRA_ALLOWED_HOSTS]);
try {
  const configuredApp = process.env.APP_URL?.trim();
  if (configuredApp) ALLOWED_HOSTS.add(new URL(configuredApp).hostname.toLowerCase());
} catch {}

app.disable('x-powered-by');
app.set('trust proxy', 1);

function extractHostname(host) {
  const h = String(host || '').trim().toLowerCase();
  return h.startsWith('[') ? h.slice(0, h.indexOf(']') + 1) : h.split(':')[0];
}

function isLocalHost(host) {
  const hostname = extractHostname(host);
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

function isPreviewHost(host) {
  const hostname = extractHostname(host);
  return hostname.endsWith('.run.app');
}

function isProductionDomain(host) {
  const hostname = extractHostname(host);
  return ALLOWED_HOSTS.has(hostname);
}

function isTrustedHost(host) {
  return isLocalHost(host) || isPreviewHost(host) || isProductionDomain(host);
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
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(DATA_DIR, 0o700); } catch {}
  const now = Date.now();
  const entries = Object.entries(orders).filter(([, o]) => {
    if (!o) return false;
    return o.status === 'paid' || now - (o.createdAt || 0) < ORDER_TTL_MS * 2;
  });
  // Order lunas dan order yang masih baru tidak pernah digusur oleh order lain.
  orders = Object.fromEntries(entries);
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify({ orders }, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpPath, STORE_PATH);
  try { fs.chmodSync(STORE_PATH, 0o600); } catch {}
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
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(15000)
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
  if (ps.dana.configured) return 'dana';
  if (ps.midtrans.configured) return 'midtrans';
  if (ps.saweria.configured || ps.saweria.hasDonateUrl) return 'saweria';
  if (ps.stripe.configured) return 'stripe';
  if (ps.paypal.configured) return 'paypal';
  return 'dana';
}

function baseUrl(req) {
  const configured = safeUrl(process.env.APP_URL || '');
  if (configured) return configured.replace(/\/$/, '');
  const rawHost = String(req.get('host') || '').trim();
  const safeHost = rawHost.replace(/[^A-Za-z0-9.:[\]-]/g, '');
  if (safeHost && isTrustedHost(safeHost)) {
    const proto = isLocalHost(safeHost) ? (req.protocol === 'https' ? 'https' : 'http') : 'https';
    return `${proto}://${safeHost}`;
  }
  return `https://${DEFAULT_ALLOWED_HOSTS[0]}`;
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

// HTTPS enforcement & hardened security headers
app.use((req, res, next) => {
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  const isHttps = req.secure || forwardedProto === 'https';
  const rawHost = String(req.get('host') || '');
  const local = isLocalHost(rawHost);
  const preview = isPreviewHost(rawHost);

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(self)');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  if (req.path.startsWith('/api/')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }

  if (!isHttps && !local && !req.path.startsWith('/api/webhooks/')) {
    const configuredAppUrl = safeUrl(process.env.APP_URL || '');
    let targetOrigin = '';
    if (configuredAppUrl && configuredAppUrl.startsWith('https://')) {
      try { targetOrigin = new URL(configuredAppUrl).origin; } catch {}
    } else if (/^[A-Za-z0-9.-]+(:\d{1,5})?$/.test(rawHost) && isTrustedHost(rawHost)) {
      targetOrigin = `https://${rawHost}`;
    } else {
      targetOrigin = `https://${DEFAULT_ALLOWED_HOSTS[0]}`;
    }
    if (targetOrigin && (req.method === 'GET' || req.method === 'HEAD')) {
      const safePath = String(req.originalUrl || '/').startsWith('/') && !String(req.originalUrl || '').startsWith('//')
        ? req.originalUrl
        : '/';
      return res.redirect(301, `${targetOrigin}${safePath}`);
    }
    return res.status(426).json({ error: 'Koneksi wajib menggunakan HTTPS.' });
  }

  const cspDirectives = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https:"
  ];
  if (isHttps && !local && !preview) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    cspDirectives.push("frame-ancestors 'none'");
    cspDirectives.push('upgrade-insecure-requests');
  } else if (isHttps && !local) {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    cspDirectives.push('upgrade-insecure-requests');
  }
  res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
  return next();
});

// Same-origin CSRF protection for browser-facing state-changing API endpoints (webhooks use provider signatures)
app.use('/api', (req, res, next) => {
  if (req.path.startsWith('/webhooks/')) return next();
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
  const secFetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
  if (secFetchSite === 'cross-site') {
    return res.status(403).json({ error: 'Permintaan lintas domain ditolak.' });
  }
  const origin = String(req.headers.origin || '').trim();
  if (origin) {
    let originHost = '';
    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return res.status(403).json({ error: 'Origin tidak valid.' });
      }
      originHost = parsed.host.toLowerCase();
    } catch {
      return res.status(403).json({ error: 'Origin tidak valid.' });
    }
    const reqHost = String(req.get('host') || '').toLowerCase();
    if (originHost !== reqHost && !isTrustedHost(originHost)) {
      return res.status(403).json({ error: 'Origin tidak diizinkan.' });
    }
  }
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

// Standard JSON parser for remaining API routes
app.use(express.json({
  limit: '128kb',
  type: req => !req.path.startsWith('/api/fashion-ai/')
}));

// Firebase identity is optional until the project ID is configured privately.
const firebaseAuthMiddleware = process.env.FIREBASE_PROJECT_ID?.trim()
  ? requireFirebaseAuth({ projectId: process.env.FIREBASE_PROJECT_ID.trim() })
  : null;

app.get('/api/auth/me', rateLimit('auth-me', 60, 60_000), (req, res, next) => {
  if (!firebaseAuthMiddleware) {
    return res.status(503).json({ error: 'Firebase Authentication belum dikonfigurasi.' });
  }
  return firebaseAuthMiddleware(req, res, next);
}, (req, res) => res.json({ authenticated: true, userId: req.auth.userId }));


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
  let validCertUrl = false;
  try {
    const u = new URL(certUrl);
    validCertUrl = u.protocol === 'https:' && (u.hostname === 'api.paypal.com' || u.hostname === 'api.sandbox.paypal.com' || u.hostname.endsWith('.paypal.com'));
  } catch {}
  if (!validCertUrl) {
    return res.status(401).json({ error: 'Invalid PayPal certificate URL' });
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
      }),
      signal: AbortSignal.timeout(15000)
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
app.get('/api/payments/dana-qr', rateLimit('dana-qr', 60, 60_000), (_req, res) => {
  const qrPath = findLocalDanaQr();
  if (!qrPath) return res.status(404).json({ error: 'File QR DANA belum tersedia.' });
  return res.sendFile(qrPath);
});

// Public payment configuration (NEVER returns secrets or internal webhook paths)
app.get('/api/payments/config', rateLimit('pay-config', 60, 60_000), (_req, res) => {
  const cfg = envSettings();
  const ps = providerStatus();
  const localVerifiedReady = Boolean(ps.midtrans.configured || ps.saweria.configured || ps.stripe.configured || ps.paypal.configured);
  const globalVerifiedReady = Boolean(ps.stripe.configured || ps.paypal.configured || ps.kofi.configured);
  res.json({
    settings: cfg,
    currencies: Object.keys(CURRENCIES),
    tiers: PAYMENT_TIERS,
    activeProvider: pickActiveProvider('auto', 'IDR'),
    activeGlobalProvider: pickActiveProvider('auto', 'USD'),
    localVerifiedReady,
    globalVerifiedReady,
    providers: ps
  });
});

// Authoritative server-side file-size pricing quote
app.get('/api/payments/quote', rateLimit('pay-quote', 120, 60_000), (req, res) => {
  const bytes = Math.max(0, Number(req.query.bytes) || 0);
  const reqCurr = String(req.query.currency || 'IDR').toUpperCase();
  const currency = Object.prototype.hasOwnProperty.call(CURRENCIES, reqCurr) ? reqCurr : 'IDR';
  const quote = computeTierServer(bytes, currency);
  return res.json({ ...quote, tiers: PAYMENT_TIERS });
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
  const fileSizeBytes = Math.max(0, Math.min(50 * 1024 * 1024, Math.floor(Number(body.fileSizeBytes) || 0)));
  const exportType = String(body.exportType || 'dxf').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 16) || 'dxf';
  const serverQuote = fileSizeBytes > 0 ? computeTierServer(fileSizeBytes, currency) : computeTierServer(1024, currency);
  const rawAmt = fileSizeBytes > 0
    ? serverQuote.amount
    : Math.round(Number(body.amount) || minAmt);
  if (!Number.isFinite(rawAmt) || (fileSizeBytes === 0 && rawAmt < minAmt) || rawAmt > maxAmt) {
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
        }),
        signal: AbortSignal.timeout(15000)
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
        body: form.toString(),
        signal: AbortSignal.timeout(15000)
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
          }),
          signal: AbortSignal.timeout(15000)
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
      paymentUrl = cfg.danaUrl || '';
    } else if (provider === 'paypal') {
      paymentUrl = cfg.paypalMeUrl || cfg.globalDonateUrl || cfg.donateUrl;
    } else if (provider === 'kofi') {
      paymentUrl = cfg.globalDonateUrl || cfg.paypalMeUrl || cfg.donateUrl;
    } else if (isGlobal) {
      paymentUrl = cfg.globalDonateUrl || cfg.paypalMeUrl || cfg.donateUrl;
    } else {
      paymentUrl = cfg.danaUrl || cfg.donateUrl || cfg.globalDonateUrl || cfg.paypalMeUrl;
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
    exportType,
    fileSizeBytes,
    tierId: serverQuote.tierId,
    maxBytes: serverQuote.maxBytes,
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
    exportType: order.exportType,
    fileSizeBytes: order.fileSizeBytes,
    tierId: order.tierId,
    maxBytes: order.maxBytes,
    status: order.status,
    paymentUrl: order.paymentUrl,
    info: displayInfo,
    checkoutError
  });
});

// Confirm manual DANA / transfer reference (protected by per-order statusToken)
app.post('/api/payments/orders/:orderId/confirm-manual', rateLimit('confirm-manual', 20, 60_000), (req, res) => {
  const orderId = String(req.params.orderId || '').toUpperCase();
  if (!ORDER_ID_RE.test(orderId)) return res.status(400).json({ error: 'Invalid order ID' });
  const order = orders[orderId];
  if (!order) return res.status(404).json({ error: 'Order tidak ditemukan.' });

  const token = String(req.headers['x-order-token'] || req.body?.statusToken || '');
  if (!safeEqualHexOrStr(token, order.statusToken)) {
    return res.status(403).json({ error: 'Token order tidak valid.' });
  }

  const confirmed = Boolean(req.body?.confirmed);
  const paymentRef = String(req.body?.paymentRef || '').trim().replace(/[^A-Za-z0-9._:/ -]/g, '').slice(0, 80);
  if (!confirmed || paymentRef.length < 4) {
    return res.status(400).json({ error: 'Masukkan kode referensi pembayaran DANA minimal 4 karakter dan centang konfirmasi.' });
  }

  const source = order.provider === 'dana' ? 'manual-dana' : `manual-${order.provider}`;
  markOrderPaid(orderId, order.amount, source, paymentRef);
  const exp = Date.now() + DOWNLOAD_TOKEN_TTL_MS;
  const maxBytes = Number(order.maxBytes) || PAYMENT_TIERS[PAYMENT_TIERS.length - 1].maxBytes;
  return res.json({
    orderId: order.orderId,
    status: 'paid',
    tierId: order.tierId || 'small',
    maxBytes,
    expiresAt: exp,
    verifiedBy: order.verifiedBy || source,
    downloadToken: signToken({ type: 'download', orderId: order.orderId, tierId: order.tierId || 'small', maxBytes, exp })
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
    const exp = Date.now() + DOWNLOAD_TOKEN_TTL_MS;
    const maxBytes = Number(order.maxBytes) || PAYMENT_TIERS[PAYMENT_TIERS.length - 1].maxBytes;
    const tierId = order.tierId || 'small';
    return res.json({
      orderId: order.orderId,
      status: 'paid',
      tierId,
      maxBytes,
      expiresAt: exp,
      verifiedBy: order.verifiedBy,
      downloadToken: signToken({ type: 'download', orderId: order.orderId, tierId, maxBytes, exp })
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
      headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15000)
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
        const exp = Date.now() + DOWNLOAD_TOKEN_TTL_MS;
        const maxBytes = Number(order.maxBytes) || PAYMENT_TIERS[PAYMENT_TIERS.length - 1].maxBytes;
        const tierId = order.tierId || 'small';
        return res.json({
          orderId: order.orderId,
          status: 'paid',
          tierId,
          maxBytes,
          expiresAt: exp,
          verifiedBy: 'paypal',
          downloadToken: signToken({ type: 'download', orderId: order.orderId, tierId, maxBytes, exp })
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
    tierId: order.tierId || 'small',
    maxBytes: Number(order.maxBytes) || PAYMENT_TIERS[0].maxBytes,
    paidAt: order.paidAt,
    verifiedBy: order.verifiedBy
  };
  if (order.status === 'paid') {
    const exp = Date.now() + DOWNLOAD_TOKEN_TTL_MS;
    const maxBytes = Number(order.maxBytes) || PAYMENT_TIERS[PAYMENT_TIERS.length - 1].maxBytes;
    response.expiresAt = exp;
    response.downloadToken = signToken({
      type: 'download',
      orderId: order.orderId,
      tierId: order.tierId || 'small',
      maxBytes,
      exp
    });
  }
  return res.json(response);
});

// Verify signed download token on the server before authorizing save/export download
app.post('/api/payments/verify-download', rateLimit('verify-dl', 60, 60_000), (req, res) => {
  const token = String(req.body?.downloadToken || '');
  const reqBytes = Math.max(0, Math.floor(Number(req.body?.fileSizeBytes) || 0));
  const payload = verifyToken(token, 'download');
  if (!payload) return res.status(403).json({ error: 'Token unduhan tidak valid atau kedaluwarsa.' });
  const order = orders[payload.orderId];
  if (!order || order.status !== 'paid') {
    return res.status(403).json({ error: 'Pembayaran belum terverifikasi di server.' });
  }
  const allowedMax = Number(payload.maxBytes || order.maxBytes) || PAYMENT_TIERS[PAYMENT_TIERS.length - 1].maxBytes;
  if (reqBytes > 0 && reqBytes > allowedMax) {
    return res.status(402).json({
      error: 'Ukuran file melebihi kapasitas paket pembayaran aktif.',
      requiredBytes: reqBytes,
      maxBytes: allowedMax
    });
  }
  return res.json({
    ok: true,
    orderId: order.orderId,
    tierId: payload.tierId || order.tierId || 'small',
    maxBytes: allowedMax,
    verifiedBy: order.verifiedBy,
    paidAt: order.paidAt
  });
});

// AI design assistant (server-side Gemini API key only, never exposed to client)
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  try {
    return new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
  } catch { return null; }
}

app.get('/api/ai/status', rateLimit('ai-status', 60, 60_000), (_req, res) => {
  const configured = Boolean(process.env.GEMINI_API_KEY?.trim());
  return res.json({
    configured,
    imageGenerationEnabled: false
  });
});

app.post('/api/ai/design-assistant', rateLimit('ai-design', 20, 60_000), async (req, res) => {
  const ai = getGeminiClient();
  const lang = req.body?.language === 'en' ? 'en' : (req.body?.language === 'he' ? 'he' : 'id');
  const pick = (id, en, he) => (lang === 'en' ? en : (lang === 'he' ? he : id));
  if (!ai) {
    return res.status(503).json({
      error: pick(
        'Layanan konsultasi otomatis sedang tidak tersedia. Anda tetap dapat menggunakan studio moodboard, palet warna, dan 3D Preview secara langsung.',
        'The automated consultation service is temporarily unavailable. You can continue using the visual moodboard, palette studio, and 3D preview right away.',
        'שירות הייעוץ האוטומטי אינו זמין כרגע. ניתן להמשיך להשתמש מיד בלוח ההשראה, פלטות הצבעים ובתצוגת התלת-ממד.'
      )
    });
  }
  const prompt = String(req.body?.prompt || '').trim().slice(0, 1200);
  if (!prompt) {
    return res.status(400).json({
      error: pick(
        'Silakan masukkan pertanyaan atau ide desain terlebih dahulu.',
        'Please enter a design question or brief.',
        'נא להזין תחילה שאלה או רעיון לעיצוב.'
      )
    });
  }
  const patternSummary = String(req.body?.patternSummary || '').trim().slice(0, 800);
  const fabric = ['cotton', 'linen', 'silk', 'denim', 'batik', 'stripe', 'plaid'].includes(req.body?.fabric) ? req.body.fabric : 'cotton';
  const color = /^#[0-9a-fA-F]{6}$/.test(String(req.body?.color || '')) ? String(req.body.color) : '#2563eb';
  const silhouette = ['auto', 'tee', 'shirt', 'skirt', 'dress'].includes(req.body?.silhouette) ? req.body.silhouette : 'auto';

  const systemInstruction = pick(
    'Anda adalah desainer busana senior dan konsultan patronase CAD di FASHION STYLE ESTEHTIAN. Berikan saran praktis dan ringkas tentang karakteristik kain, harmoni warna, kampuh, grading, konstruksi jahit, serta estimasi kebutuhan kain. Jawab dalam Bahasa Indonesia yang jelas dengan poin-poin singkat (tanpa tabel markdown atau blok kode).',
    'You are a senior fashion designer and CAD pattern-making consultant inside FASHION STYLE ESTEHTIAN. Give crisp, practical advice on fabric drape, color harmony, seam allowances, grading balance, garment construction, and estimated fabric consumption. Answer concisely in clear English with short bullet points (no markdown tables, no code blocks).',
    'אתה מעצב אופנה בכיר ויועץ תדמיתנות CAD ב-FASHION STYLE ESTEHTIAN. תן עצות מעשיות וקצרות על נפילת בד, הרמוניית צבעים, עודפי תפירה, דירוג מידות, בניית הבגד וצריכת בד משוערת. ענה בעברית ברורה ותמציתית עם נקודות קצרות (ללא טבלאות markdown או בלוקים של קוד).'
  );

  const fullInput = [
    `Garment context: silhouette=${silhouette}, fabric=${fabric}, color=${color}.`,
    patternSummary ? `Active 2D pieces: ${patternSummary}` : 'No active 2D pattern pieces yet.',
    `User request: ${prompt}`
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: fullInput,
      store: false
    });
    const reply = String(interaction.output_text || '').trim();
    if (!reply) {
      return res.status(502).json({
        error: pick(
          'Respon kosong dari layanan.',
          'Empty response from service.',
          'התקבלה תשובה ריקה מהשירות.'
        )
      });
    }
    return res.json({ ok: true, reply });
  } catch (err) {
    const httpStatus = Number(err?.status || err?.statusCode) || 502;
    let rpcStatus = '';
    let rpcReason = '';
    let rpcMsg = '';
    const errText = String(err?.body || err?.message || '');
    try {
      let parsed = typeof err?.body === 'string' ? JSON.parse(err.body) : (err?.body || err?.error || null);
      if (!parsed) {
        const jsonStart = errText.indexOf('{');
        if (jsonStart >= 0) parsed = JSON.parse(errText.slice(jsonStart));
      }
      const inner = parsed?.error || parsed;
      rpcStatus = String(inner?.status || '').slice(0, 64);
      rpcMsg = String(inner?.message || '').slice(0, 200);
      const details = Array.isArray(inner?.details) ? inner.details : [];
      const errInfo = details.find(d => String(d?.['@type'] || '').includes('ErrorInfo'));
      rpcReason = String(errInfo?.reason || '').slice(0, 64);
    } catch {
      rpcMsg = errText.slice(0, 200);
    }
    const isKeyErr = /API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|API_KEY_EXPIRED|UNAUTHENTICATED/i.test(rpcReason + ' ' + rpcStatus + ' ' + errText)
      || /api[_\s-]?key/i.test(rpcMsg)
      || httpStatus === 401;
    if (isKeyErr) {
      return res.status(503).json({
        code: 'AI_KEY_INVALID',
        error: pick(
          'Layanan konsultasi otomatis sedang tidak tersedia. Anda tetap dapat menggunakan studio moodboard, palet warna, dan 3D Preview secara langsung.',
          'The automated consultation service is temporarily unavailable. You can continue using the visual moodboard, palette studio, and 3D preview right away.',
          'שירות הייעוץ האוטומטי אינו זמין כרגע. ניתן להמשיך להשתמש מיד בלוח ההשראה, פלטות הצבעים ובתצוגת התלת-ממד.'
        )
      });
    }
    return res.status(httpStatus >= 400 && httpStatus < 600 ? httpStatus : 502).json({
      code: 'AI_UPSTREAM_ERROR',
      error: pick(
        'Layanan sedang tidak dapat dihubungi saat ini.',
        'Service is temporarily unavailable.',
        'השירות אינו זמין כרגע.'
      )
    });
  }
});

// Fashion Studio structured garment concept & tech-spec endpoint (free-tier gemini-helium)
app.post('/api/studio/concept-sheet', rateLimit('studio-concept', 20, 60_000), async (req, res) => {
  const ai = getGeminiClient();
  const lang = req.body?.language === 'en' ? 'en' : (req.body?.language === 'he' ? 'he' : 'id');
  const pick = (id, en, he) => (lang === 'en' ? en : (lang === 'he' ? he : id));
  if (!ai) {
    return res.status(503).json({
      error: pick(
        'Layanan generator konsep otomatis sedang tidak tersedia. Semua alat kanvas, flat teknis, motif, colorway, dan try-on tetap dapat digunakan langsung.',
        'The automated concept generator is temporarily unavailable. All canvas, technical flat, motif, colorway, and try-on tools remain fully usable.',
        'מחולל הקונספט האוטומטי אינו זמין כרגע. כל כלי הקנבס, השרטוט הטכני, ההדפסים, הצבעים וההלבשה הווירטואלית זמינים לשימוש מלא.'
      )
    });
  }
  const brief = String(req.body?.brief || '').trim().slice(0, 800);
  if (!brief) {
    return res.status(400).json({
      error: pick(
        'Silakan tuliskan deskripsi atau brief desain terlebih dahulu.',
        'Please enter a design brief first.',
        'נא להזין תחילה תיאור עיצוב.'
      )
    });
  }
  const category = String(req.body?.category || 'dress').slice(0, 40);
  const fabric = String(req.body?.fabric || 'linen').slice(0, 40);
  const season = String(req.body?.season || 'SS27').slice(0, 24);
  const langName = pick('Bahasa Indonesia', 'English', 'Hebrew');

  const prompt = [
    `Create a production-ready fashion design concept sheet in ${langName}.`,
    `Garment category: ${category}. Preferred fabric: ${fabric}. Season: ${season}.`,
    `Designer brief: ${brief}`,
    'Provide cohesive hex colors (strictly #RRGGBB) suitable for the brief, realistic GSM weight, construction details, trims/BOM, seam allowance in cm, and garment care.'
  ].join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: `You are a senior fashion designer and technical pattern engineer. Respond strictly with valid JSON matching the schema, with all text written in ${langName}.`,
      input: prompt,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            summary: { type: 'string' },
            constructionDetails: { type: 'array', items: { type: 'string' } },
            fabricSpec: {
              type: 'object',
              properties: {
                weightGsm: { type: 'string' },
                weave: { type: 'string' },
                drape: { type: 'string' },
                finish: { type: 'string' }
              },
              required: ['weightGsm', 'weave', 'drape', 'finish']
            },
            colorway: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  hex: { type: 'string' },
                  role: { type: 'string' }
                },
                required: ['name', 'hex', 'role']
              }
            },
            trims: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  item: { type: 'string' },
                  qty: { type: 'string' },
                  placement: { type: 'string' }
                },
                required: ['item', 'qty', 'placement']
              }
            },
            seamAllowanceCm: { type: 'number' },
            suggestedCare: { type: 'string' }
          },
          required: ['title', 'summary', 'constructionDetails', 'fabricSpec', 'colorway', 'trims', 'seamAllowanceCm', 'suggestedCare']
        }
      }
    });
    const rawText = String(interaction.output_text || '').trim();
    if (!rawText) {
      return res.status(502).json({
        error: pick('Respon kosong dari layanan desain.', 'Empty response from design service.', 'התקבלה תשובה ריקה משירות העיצוב.')
      });
    }
    const spec = JSON.parse(rawText);
    if (Array.isArray(spec.colorway)) {
      spec.colorway = spec.colorway.slice(0, 6).map(c => ({
        name: String(c?.name || '').slice(0, 40),
        hex: /^#[0-9a-fA-F]{6}$/.test(String(c?.hex || '')) ? String(c.hex) : '#334155',
        role: String(c?.role || '').slice(0, 40)
      }));
    }
    return res.json({ ok: true, spec });
  } catch {
    return res.status(502).json({
      error: pick(
        'Layanan generator konsep sedang tidak dapat dihubungi saat ini.',
        'The concept generator is temporarily unavailable.',
        'מחולל הקונספט אינו זמין כרגע.'
      )
    });
  }
});

app.use('/api/fashion-ai', createFashionAiRouter({ rateLimitMiddleware: [rateLimit('fashion-ai-minute', 5, 60_000), rateLimit('fashion-ai-hour', 30, 3_600_000)] }));

// Serve local Three.js ESM bundle & public visual assets (zero CDN dependency)
app.use('/vendor/three/build', express.static(path.join(THREE_DIR, 'build'), { maxAge: '7d', dotfiles: 'ignore', fallthrough: false }));
app.use('/vendor/three/examples/jsm', express.static(path.join(THREE_DIR, 'examples', 'jsm'), { maxAge: '7d', dotfiles: 'ignore', fallthrough: false }));
app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets'), { maxAge: '1h', dotfiles: 'ignore', fallthrough: false }));
app.get('/robots.txt', (_req, res) => {
  res.type('text/plain; charset=utf-8').sendFile(path.join(PUBLIC_DIR, 'robots.txt'));
});
app.get('/sitemap.xml', (_req, res) => {
  res.type('application/xml; charset=utf-8').sendFile(path.join(PUBLIC_DIR, 'sitemap.xml'));
});
app.get('/site.webmanifest', (_req, res) => {
  res.type('application/manifest+json; charset=utf-8').sendFile(path.join(PUBLIC_DIR, 'site.webmanifest'));
});
app.get('/favicon.ico', (_req, res) => {
  const icoPath = path.join(PUBLIC_DIR, 'favicon.ico');
  if (fs.existsSync(icoPath)) return res.type('image/x-icon').sendFile(icoPath);
  return res.status(404).end();
});
app.get('/favicon-32x32.png', (_req, res) => {
  const p = path.join(PUBLIC_DIR, 'favicon-32x32.png');
  if (fs.existsSync(p)) return res.type('image/png').sendFile(p);
  return res.status(404).end();
});
app.get('/apple-touch-icon.png', (_req, res) => {
  const p = path.join(PUBLIC_DIR, 'apple-touch-icon.png');
  if (fs.existsSync(p)) return res.type('image/png').sendFile(p);
  return res.status(404).end();
});

// Block unknown /api routes cleanly
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// Serve only encrypted index.html (never expose src/, scripts/, data/, or .env)
app.use((_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Clean error handler: prevent leaking stack traces, internal paths, or HTML error pages
app.use((err, req, res, _next) => {
  const status = Number(err?.status || err?.statusCode) || 500;
  if (req.path.startsWith('/api/')) {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ error: 'Format JSON tidak valid.' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Ukuran data terlalu besar.' });
    }
    return res.status(status >= 400 && status < 600 ? status : 500).json({
      error: status === 404 ? 'Resource tidak ditemukan.' : 'Permintaan tidak dapat diproses.'
    });
  }
  return res.status(status >= 400 && status < 600 ? status : 500).type('text/plain; charset=utf-8').send(
    status === 404 ? 'Not Found' : 'Request Error'
  );
});

if (process.env.NODE_ENV === 'production') {
  if (!process.env.SESSION_SECRET?.trim()) {
    console.warn('[security] SESSION_SECRET is not set; download tokens will reset on server restart.');
  }
  if (!safeUrl(process.env.APP_URL || '')) {
    console.warn('[security] APP_URL is not set; defaulting canonical payment redirects to https://aguscad.online.');
  }
}

const sslCertPath = process.env.SSL_CERT_PATH?.trim();
const sslKeyPath = process.env.SSL_KEY_PATH?.trim();
let server;
if (sslCertPath && sslKeyPath && fs.existsSync(sslCertPath) && fs.existsSync(sslKeyPath)) {
  const tlsOptions = {
    cert: fs.readFileSync(sslCertPath),
    key: fs.readFileSync(sslKeyPath),
    minVersion: 'TLSv1.2'
  };
  server = https.createServer(tlsOptions, app).listen(PORT, '0.0.0.0', () => {
    console.log(`FASHION STYLE HTTPS server listening on https://0.0.0.0:${PORT}`);
  });
} else {
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`FASHION STYLE server listening on http://0.0.0.0:${PORT}`);
  });
}

server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;
server.requestTimeout = 30_000;

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5_000).unref();
  });
}
