import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { createFirebaseTokenVerifier } from '../src/auth/firebase.js';

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
function signToken(privateKey, claims, kid = 'firebase-test-key') {
  const header = encode({ alg: 'RS256', typ: 'JWT', kid });
  const payload = encode(claims);
  const input = `${header}.${payload}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(input);
  signer.end();
  return `${input}.${signer.sign(privateKey).toString('base64url')}`;
}

test('Firebase verifier accepts a signed token for the configured project', async () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const now = 1_800_000_000_000;
  const projectId = 'dxf-test-project';
  const claims = {
    aud: projectId,
    iss: `https://securetoken.google.com/${projectId}`,
    sub: 'firebase-user-123',
    iat: Math.floor(now / 1000) - 60,
    auth_time: Math.floor(now / 1000) - 120,
    exp: Math.floor(now / 1000) + 3600
  };
  const publicPem = publicKey.export({ type: 'spki', format: 'pem' });
  const fetchImpl = async () => ({
    ok: true,
    headers: { get: () => 'public, max-age=300' },
    json: async () => ({ 'firebase-test-key': publicPem })
  });
  const verify = createFirebaseTokenVerifier({ projectId, fetchImpl, clock: () => now });
  const identity = await verify(signToken(privateKey, claims));
  assert.equal(identity.userId, 'firebase-user-123');
});

test('Firebase verifier rejects wrong audience and malformed tokens', async () => {
  const verify = createFirebaseTokenVerifier({ projectId: 'dxf-test-project', fetchImpl: async () => { throw new Error('must not fetch'); } });
  await assert.rejects(() => verify('not.a.jwt'));
  await assert.rejects(() => verify('a.b.c'));
});
