-- Adds an explicit terminal state for verified payment events that require
-- manual review, such as a second successful payment for one order.
-- Existing databases created from the previous schema.sql need this once.

ALTER TABLE payment_events
  MODIFY processing_status ENUM(
    'received',
    'processed',
    'ignored',
    'failed',
    'review_required'
  ) NOT NULL DEFAULT 'received';
