# DXF- Billing Authentication Gate

## Current repository finding

The current DXF- backend does not expose a verified application-user identity or an authentication middleware that billing routes can rely on. The existing Midtrans donation/order flow uses a JSON file store and per-order status tokens; those mechanisms are not user authentication and must not be reused as a wallet identity.

## Required identity contract

Before enabling wallet top-ups, subscriptions, or paid exports:

1. Select and implement an application authentication provider.
2. Verify the provider's session/token on the Express server (signature, issuer, audience, expiry).
3. Derive the immutable billing user ID only from the verified server-side identity.
4. Reject billing requests when the identity is absent or invalid (401).
5. Never accept `app_user_id`, wallet balance, entitlement, or product price from browser request data.
6. Bind every order, wallet ledger row, subscription, and export entitlement to that verified user ID.
7. Apply CSRF protections appropriate to the chosen cookie/session or bearer-token model, and rate-limit login and billing endpoints.

## Suggested implementation boundary

Use a small server middleware contract that populates `req.auth.userId` only after successful token/session verification. Billing handlers should call a shared `requireBillingUser` guard and must not infer identity from localStorage, IP address, donor name, order ID, or a browser-generated UUID.

Do not add a home-grown password system or trust unsigned JWT payloads. The authentication provider must be selected first so its verification keys, token issuer, audience, account lifecycle, and recovery behavior can be implemented correctly.

## Integration status

- MySQL schema and pool foundation: staged on `feat/aguscad-midtrans-hybrid-payment`.
- Firebase ID-token verification foundation: added in `src/auth/firebase.js` using Google's published signing certificates and project/audience/issuer/expiry checks.
- `GET /api/auth/me`: added; returns 503 until `FIREBASE_PROJECT_ID` is configured privately and 401 for missing/invalid bearer tokens.
- Firebase verifier unit tests: added in `tests/firebase-auth.test.mjs`; execution is still pending.
- Midtrans notification signature verification: existing donation webhook only; it is not yet connected to the MySQL billing ledger or idempotent grants.
- Product catalog: staged; proposed prices still require owner approval.
- Authenticated wallet checkout, subscriptions, and paid exports: not yet implemented; do not enable billing until user auth, DB transaction flow, and webhook idempotency are complete.
- Migration: not applied to any database.
- Sandbox end-to-end tests: not run.
- Production deployment and merge: explicitly out of scope.
