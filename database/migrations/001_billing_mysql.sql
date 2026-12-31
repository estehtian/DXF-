-- DXF- billing foundation for Hostinger MySQL 8.0+
-- Apply manually to the selected existing database after backup.
-- All monetary values are integer minor units (IDR rupiah for this product catalog).

CREATE TABLE IF NOT EXISTS billing_orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id VARCHAR(40) NOT NULL,
  app_user_id VARCHAR(128) NOT NULL,
  product_code VARCHAR(64) NOT NULL,
  amount BIGINT UNSIGNED NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'IDR',
  payment_provider VARCHAR(24) NOT NULL DEFAULT 'midtrans',
  provider_transaction_id VARCHAR(128) NULL,
  provider_status VARCHAR(32) NOT NULL DEFAULT 'pending',
  status ENUM('pending','paid','failed','expired','refunded') NOT NULL DEFAULT 'pending',
  metadata JSON NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  paid_at TIMESTAMP(3) NULL,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_billing_orders_order_id (order_id),
  KEY idx_billing_orders_user_created (app_user_id, created_at),
  KEY idx_billing_orders_status_created (status, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS billing_wallets (
  app_user_id VARCHAR(128) NOT NULL,
  balance BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (app_user_id),
  CONSTRAINT chk_billing_wallet_nonnegative CHECK (balance >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS billing_wallet_ledger (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  app_user_id VARCHAR(128) NOT NULL,
  order_id VARCHAR(40) NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  entry_type ENUM('topup','spend','refund','adjustment') NOT NULL,
  amount BIGINT NOT NULL,
  balance_after BIGINT NOT NULL,
  description VARCHAR(255) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_wallet_ledger_idempotency (idempotency_key),
  KEY idx_wallet_ledger_user_created (app_user_id, created_at),
  KEY idx_wallet_ledger_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS billing_subscriptions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  app_user_id VARCHAR(128) NOT NULL,
  plan_code VARCHAR(64) NOT NULL,
  order_id VARCHAR(40) NOT NULL,
  status ENUM('active','expired','cancelled','pending') NOT NULL DEFAULT 'pending',
  starts_at TIMESTAMP(3) NULL,
  ends_at TIMESTAMP(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_subscription_order (order_id),
  KEY idx_subscription_user_status (app_user_id, status, ends_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS billing_export_entitlements (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  app_user_id VARCHAR(128) NOT NULL,
  order_id VARCHAR(40) NOT NULL,
  export_format ENUM('dxf','pdf','svg','glb') NOT NULL,
  uses_remaining INT UNSIGNED NOT NULL DEFAULT 1,
  expires_at TIMESTAMP(3) NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_export_entitlement (order_id, export_format),
  KEY idx_export_entitlement_user (app_user_id, export_format, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS billing_webhook_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  provider VARCHAR(24) NOT NULL,
  event_key VARCHAR(160) NOT NULL,
  order_id VARCHAR(40) NULL,
  payload_sha256 CHAR(64) NOT NULL,
  processing_status ENUM('received','processed','ignored','failed') NOT NULL DEFAULT 'received',
  received_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  processed_at TIMESTAMP(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_billing_webhook_event (provider, event_key),
  KEY idx_billing_webhook_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
