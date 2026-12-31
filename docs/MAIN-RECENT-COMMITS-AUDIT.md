# Audit of the five latest commits on main

Audit date: 2026-12-31. Scope: read-only review of the five newest commits on `main`; no main-branch writes.

| Commit | Change observed | Billing integration impact |
|---|---|---|
| `afee6184ebd503e7480eb0836b914ab2b7087c01` | Merge PR #3, titled `Create style3d-ai-modular`. | Current main includes the Style3D integration milestone; preserve it when reconciling the payment branch. |
| `529297329e2468239285f6a065510b5f98cda28f` | Merge of main into a feature branch; updates lint coverage and integrates the fitting/marker/avatar modules and tests. | `package.json`, generated HTML source and engine modules have changed since the payment branch base. |
| `4f56352d32ff6b7e26008f5c995d685302b6b448` | Adds marker engine/UI, virtual fitting engine/UI, real-avatar engine/UI, related tests and assets; expands build bundling and server/payment configuration. | Keep the full engineering feature set intact; the server and build pipeline are shared integration points. |
| `53b6434d726f201cadb11d5ecd447ee8369fff01` | Merge commit bringing additional main changes into the feature branch; includes fashion-AI routing/provider modules and related server/UI changes. | Reconcile server.js and build changes carefully; do not overwrite newer payment/webhook or AI routes. |
| `ab201156658efa21599f8165f5b5776d6f52b446` | Adds avatar import fallback loaders, offline asset bundling, and a 50 MB avatar upload guard. | Preserve the offline asset loading and existing avatar validation. |

## Branch relationship
At the time of the comparison, the payment branch was 7 commits ahead and 5 commits behind `main`; the merge base was `ab201156658efa21599f8165f5b5776d6f52b446`. The 7 ahead commits include this payment branch's staged changes. The feature branch has not been rebased or merged with main in this step because shared server/build files need a deliberate conflict review.

## Compatibility review
- The existing server is Express and listens on `process.env.PORT`, which matches Hostinger's Node.js web-app runtime model.
- Current Hostinger documentation lists Node.js 18, 20, 22 and 24 and lists Express as a supported backend framework for Web/Cloud Node.js web apps. The account's exact plan and dashboard eligibility remain unverified.
- Hostinger Web/Cloud MySQL connection guidance supports `mysql2` and recommends the Database Connect Wizard's `DATABASE_URL`; manual connections should use `127.0.0.1:3306`.
- Hostinger Web/Cloud database service is MariaDB-compatible rather than a separately managed MySQL server. The migration must be checked against the actual database version before execution.
- Hostinger Web/Cloud Node.js request timeout is 120 seconds; inbound WebSockets and always-running workers are unsupported. The planned webhook approach uses normal HTTPS requests and short transactions.

## Blocking findings before wallet/subscription routes can be safely activated
1. The current payment implementation stores orders in `data/payments-store.json`; it has not yet been replaced by a durable MySQL repository.
2. The current `/api/payments/orders` route accepts client-provided amounts. The new server-owned product catalog is not yet wired into checkout.
3. The reviewed `server.js` payment flow does not expose an authenticated application-user identity. Wallet balances and subscriptions cannot safely be assigned to a person until the app's authentication/session model is established.
4. Midtrans notification processing currently updates the JSON order store. MySQL webhook idempotency, amount/currency reconciliation and transactional entitlement grants are not yet connected.
5. The MySQL migration has not been applied and no live Hostinger DB connection has been tested.
6. Sandbox credentials are not configured or tested. Do not paste keys into chat or commit them.
7. Proposed catalog prices require owner approval before payment checkout is enabled.

## Test status
No claim of passing tests is made. The repository's Node test suite, lint, build, MySQL migration and Midtrans Sandbox end-to-end test have not been executed in a runtime connected to this repository. The added catalog tests are committed but still need to be run.
