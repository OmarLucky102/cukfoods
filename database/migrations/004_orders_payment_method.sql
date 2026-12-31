-- Stores how the customer chose to pay. Orders placed before this were all
-- online. Existing databases need this once, before deployment.

ALTER TABLE orders
  ADD COLUMN payment_method ENUM('online', 'cash_on_delivery')
    NOT NULL DEFAULT 'online'
    AFTER fulfillment_status;
