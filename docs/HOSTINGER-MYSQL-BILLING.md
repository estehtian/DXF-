# DXF- Hybrid Billing — MySQL Foundation

This change is deliberately staged. It does not replace the existing donation/payment routes and does not enable paid export in production.

## Database
- Target: the existing Hostinger MySQL database selected by the owner.
- Engine: MySQL 8.0+ with InnoDB and JSON support.
- Apply `database/migrations/001_billing_mysql.sql` only after confirming the correct database and taking a backup.
- Tables cover orders, wallet balance, append-only wallet ledger, subscriptions, format-specific export entitlements, and idempotent webhook events.
- Do not create a second database if an existing DXF database is available.

## Product catalog
`src/payments/catalog.js` is server-owned. Browser requests should send a product code, never a price or amount. Prices in this first catalog are proposed defaults and require business-owner approval before checkout is enabled.

## Hostinger environment
Set these privately in the hosting control panel (never commit real values). Prefer Hostinger's Database Connect Wizard, which injects `DATABASE_URL`; alternatively use separate variables:
- `DATABASE_URL` (recommended when using Hostinger Database Connect Wizard; `mysql://...`)
- `DB_HOST` (manual setup; use `127.0.0.1` on Hostinger Web/Cloud, not `localhost`)
- `DB_PORT` (usually 3306)
- `DB_NAME`
- `DB_USER`
- `DB_PASSWORD`
- `DB_SSL` (true when required by the database endpoint)
- `SESSION_SECRET` (stable random secret)
- `MIDTRANS_SERVER_KEY` (Sandbox key for testing)
- `MIDTRANS_IS_PRODUCTION=false`

Never paste credentials into GitHub issues, commits, or chat. Use a least-privilege MySQL account restricted to the selected database.

## Remaining integration gates
1. Confirm Hostinger plan and Node.js app support, Node version, persistent environment variables, and outbound HTTPS.
2. Confirm whether the existing MySQL database is already used by DXF- and inspect its schema before applying migration.
3. Add the MySQL pool/repository and wire payment routes with transactions.
4. Validate Midtrans notification signature, order ID, currency, exact amount, final payment status, and unique webhook event key.
5. Grant credits/subscription/format entitlements exactly once inside a DB transaction.
6. Enforce export entitlements server-side for DXF, PDF, SVG, and GLB.
7. Run unit/integration tests and Midtrans Sandbox end-to-end tests.
8. Keep production keys, deployment, and merge blocked until explicit approval.

## Hosting compatibility
- Hostinger Web/Cloud Node.js web apps support Express and Node.js 18.x, 20.x, 22.x, and 24.x according to current Hostinger documentation. Confirm that Node.js Web App creation is available in the actual plan dashboard before committing to a hosting route.
- Hostinger Web/Cloud MySQL is MariaDB-compatible. The migration uses InnoDB, `utf8mb4`, JSON columns, and a CHECK constraint; validate it against the actual MariaDB version before applying it.
- Web/Cloud Node.js has a 120-second request timeout and does not support inbound WebSockets or always-running background workers. This payment design uses HTTP webhooks and short database transactions, not persistent workers.

## Important
The current JSON order store remains active until the MySQL repository is fully integrated and verified. Do not switch production traffic to this schema by itself.
