-- Stores Paymob's intention-scoped client secret so a repeated initiation
-- request can safely resume the same active intention without creating a
-- second Paymob order. Existing databases need this once before deployment.

ALTER TABLE payments
  ADD COLUMN provider_client_secret VARCHAR(255)
    CHARACTER SET ascii COLLATE ascii_bin NULL
    AFTER provider_order_id;
