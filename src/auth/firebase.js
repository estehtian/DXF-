import crypto from 'node:crypto';

const CERT_URL = 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certificateCache = { values: null, expiresAt: 0, pending: null };

function decodePart(value) {
  return Buffer.from(value, 'base64url').toString('utf8');
}

async function getCertificates(fetchImpl = fetch, now = Date.now()) {
  if (certificateCache.values && now < certificateCache.expiresAt) return certificateCache.values;
  if (certificateCache.pending) return certificateCache.pending;
  certificateCache.pending = (async () => {
    const response = await fetchImpl(CERT_URL, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error('Firebase signing certificates are unavailable.');
    const values = await response.json();
    if (!values || typeof values !== 'object' || Array.isArray(values)) throw new Error('Invalid Firebase certificate response.');
    const cacheControl = response.headers?.get?.('cache-control') || '';
    const maxAge = Number(cacheControl.match(/max-age=(\d+)/i)?.[1] || 300);
    certificateCache = { values, expiresAt: Date.now() + Math.max(60, Math.min(maxAge, 3600)) * 1000, pending: null };
    return values;
  })();
  try { return await certificateCache.pending; }
  finally { certificateCache.pending = null; }
}

export function createFirebaseTokenVerifier({ projectId, fetchImpl = fetch, clock = () => Date.now() } = {}) {
  const expectedProject = String(projectId || '').trim();
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(expectedProject)) {
    throw new Error('FIREBASE_PROJECT_ID is missing or invalid.');
  }

  return async function verifyFirebaseIdToken(token) {
    if (typeof token !== 'string' || token.length > 8192) throw new Error('Invalid Firebase ID token.');
    const parts = token.split('.');
    if (parts.length !== 3) throw new Error('Invalid Firebase ID token.');
    let header;
    let claims;
    try {
      header = JSON.parse(decodePart(parts[0]));
      claims = JSON.parse(decodePart(parts[1]));
    } catch { throw new Error('Malformed Firebase ID token.'); }

    if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
      throw new Error('Unsupported Firebase ID token signing method.');
    }
    const nowSeconds = Math.floor(clock() / 1000);
    const issuer = `https://securetoken.google.com/${expectedProject}`;
    if (claims?.aud !== expectedProject || claims?.iss !== issuer ||
        typeof claims?.sub !== 'string' || !claims.sub || claims.sub.length > 128 ||
        !Number.isFinite(claims.exp) || claims.exp <= nowSeconds ||
        !Number.isFinite(claims.iat) || claims.iat > nowSeconds + 300 ||
        !Number.isFinite(claims.auth_time) || claims.auth_time > nowSeconds + 300) {
      throw new Error('Firebase ID token claims are invalid or expired.');
    }

    const certs = await getCertificates(fetchImpl, clock());
    const cert = certs[header.kid];
    if (typeof cert !== 'string') throw new Error('Unknown Firebase signing key.');
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    if (!verifier.verify(cert, Buffer.from(parts[2], 'base64url'))) {
      throw new Error('Firebase ID token signature is invalid.');
    }
    return Object.freeze({ userId: claims.sub, claims });
  };
}

export function requireFirebaseAuth({ projectId = process.env.FIREBASE_PROJECT_ID, fetchImpl = fetch } = {}) {
  const verify = createFirebaseTokenVerifier({ projectId, fetchImpl });
  return async function firebaseAuthMiddleware(req, res, next) {
    const header = String(req.headers.authorization || '');
    const match = /^Bearer ([^\s]+)$/.exec(header);
    if (!match) return res.status(401).json({ error: 'Login diperlukan.' });
    try {
      const identity = await verify(match[1]);
      req.auth = Object.freeze({ userId: identity.userId });
      return next();
    } catch {
      return res.status(401).json({ error: 'Token login tidak valid atau kedaluwarsa.' });
    }
  };
}
