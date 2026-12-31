-- CUK! Store order and payment foundation.
-- Target: MySQL 8+ / MariaDB 10.2+ (InnoDB, utf8mb4).
-- Run this file against the application database selected in Hostinger.
--
-- Conventions:
--   * Product catalog and prices intentionally remain in the application code.
--   * All monetary values are integer piastres (EGP minor units).
--   * Identifier columns use ASCII binary collation for exact matching.
--   * Timestamps are stored as UTC DATETIME(3) values.

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  order_number VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  idempotency_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  status ENUM(
    'pending_payment',
    'paid',
    'cancelled',
    'expired',
    'refunded'
  ) NOT NULL DEFAULT 'pending_payment',
  fulfillment_status ENUM(
    'new',
    'confirmed',
    'preparing',
    'out_for_delivery',
    'delivered',
    'cancelled'
  ) NOT NULL DEFAULT 'new',
  payment_method ENUM('online', 'cash_on_delivery') NOT NULL DEFAULT 'online',
  customer_name VARCHAR(160) NOT NULL,
  phone_e164 VARCHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  email VARCHAR(254) NULL,
  locale ENUM('ar', 'en') NOT NULL DEFAULT 'ar',
  country_code CHAR(2) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EG',
  governorate VARCHAR(100) NOT NULL,
  city VARCHAR(100) NOT NULL,
  address_line1 VARCHAR(255) NOT NULL,
  address_line2 VARCHAR(255) NULL,
  building VARCHAR(50) NULL,
  floor VARCHAR(20) NULL,
  apartment VARCHAR(30) NULL,
  landmark VARCHAR(255) NULL,
  delivery_notes VARCHAR(500) NULL,
  subtotal_minor INT UNSIGNED NOT NULL,
  delivery_fee_minor INT UNSIGNED NOT NULL DEFAULT 0,
  discount_minor INT UNSIGNED NOT NULL DEFAULT 0,
  total_minor INT UNSIGNED NOT NULL,
  currency CHAR(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EGP',
  expires_at DATETIME(3) NULL,
  paid_at DATETIME(3) NULL,
  cancelled_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_orders_order_number (order_number),
  UNIQUE KEY uq_orders_idempotency_key (idempotency_key),
  KEY idx_orders_status_created_at (status, created_at),
  KEY idx_orders_created_at (created_at),
  KEY idx_orders_status_expires_at (status, expires_at),
  CONSTRAINT chk_orders_currency CHECK (currency = 'EGP'),
  CONSTRAINT chk_orders_totals CHECK (
    total_minor > 0
    AND total_minor + discount_minor = subtotal_minor + delivery_fee_minor
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_items (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  order_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  product_id VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  product_name VARCHAR(160) NOT NULL,
  unit_price_minor INT UNSIGNED NOT NULL,
  quantity SMALLINT UNSIGNED NOT NULL,
  line_total_minor INT UNSIGNED NOT NULL,
  currency CHAR(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EGP',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_order_items_order_product (order_id, product_id),
  KEY idx_order_items_product_id (product_id),
  CONSTRAINT fk_order_items_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE CASCADE
    ON UPDATE RESTRICT,
  CONSTRAINT chk_order_items_currency CHECK (currency = 'EGP'),
  CONSTRAINT chk_order_items_quantity CHECK (quantity BETWEEN 1 AND 99),
  CONSTRAINT chk_order_items_totals CHECK (
    unit_price_minor > 0
    AND line_total_minor = unit_price_minor * quantity
  )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payments (
  id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  order_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  attempt_no SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  provider VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'paymob',
  method VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NULL,
  status ENUM(
    'initiated',
    'pending',
    'succeeded',
    'failed',
    'expired',
    'cancelled',
    'refunded'
  ) NOT NULL DEFAULT 'initiated',
  merchant_reference VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  provider_intention_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  provider_order_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  provider_client_secret VARCHAR(255) CHARACTER SET ascii COLLATE ascii_bin NULL,
  provider_transaction_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  integration_id BIGINT UNSIGNED NULL,
  amount_minor INT UNSIGNED NOT NULL,
  currency CHAR(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'EGP',
  failure_code VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL,
  failure_message VARCHAR(255) NULL,
  processed_at DATETIME(3) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_payments_order_attempt (order_id, attempt_no),
  UNIQUE KEY uq_payments_merchant_reference (merchant_reference),
  UNIQUE KEY uq_payments_provider_intention_id (provider_intention_id),
  UNIQUE KEY uq_payments_provider_order_id (provider_order_id),
  UNIQUE KEY uq_payments_provider_transaction_id (provider_transaction_id),
  KEY idx_payments_order_status (order_id, status),
  KEY idx_payments_status_created_at (status, created_at),
  CONSTRAINT fk_payments_order
    FOREIGN KEY (order_id) REFERENCES orders (id)
    ON DELETE RESTRICT
    ON UPDATE RESTRICT,
  CONSTRAINT chk_payments_currency CHECK (currency = 'EGP'),
  CONSTRAINT chk_payments_amount CHECK (amount_minor > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per verified Paymob callback. Insert only after HMAC verification;
-- an invalid callback must not consume a provider_event_key.
-- A duplicate callback is detected by the unique provider_event_key index.
-- review_required marks a verified event that must not be applied
-- automatically, such as an unexpected additional successful payment.
CREATE TABLE IF NOT EXISTS payment_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  payment_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
  provider VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL DEFAULT 'paymob',
  provider_event_key VARCHAR(191) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  event_type VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  provider_transaction_id VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NULL,
  payload JSON NOT NULL,
  hmac_valid TINYINT(1) NOT NULL DEFAULT 0,
  processing_status ENUM('received', 'processed', 'ignored', 'failed', 'review_required') NOT NULL DEFAULT 'received',
  error_message VARCHAR(255) NULL,
  received_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  processed_at DATETIME(3) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_payment_events_provider_event_key (provider_event_key),
  KEY idx_payment_events_payment_id (payment_id),
  KEY idx_payment_events_provider_transaction_id (provider_transaction_id),
  KEY idx_payment_events_status_received_at (processing_status, received_at),
  CONSTRAINT fk_payment_events_payment
    FOREIGN KEY (payment_id) REFERENCES payments (id)
    ON DELETE SET NULL
    ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS newsletter_subscribers (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  locale ENUM('ar', 'en') NOT NULL DEFAULT 'ar',
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (id),
  UNIQUE KEY uq_newsletter_subscribers_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
