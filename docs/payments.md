# Paymob Egypt payments (Unified Checkout + Intention API)

This project uses Paymob's hosted **Unified Checkout** with server-created
payment intentions. Order state is updated only by a server-side
**Transaction Processed** callback whose HMAC has been verified.

Official references used for this integration:

- Create Intention: https://developers.paymob.com/paymob-docs/intention-apis/create-intention.md
- Unified Checkout redirect: https://developers.paymob.com/paymob-docs/checkout-experiences/unified-checkout-redirection.md
- Transaction callbacks: https://developers.paymob.com/paymob-docs/webhook-callbacks-and-hmac/transaction-callbacks.md
- Transaction HMAC: https://developers.paymob.com/paymob-docs/webhook-callbacks-and-hmac/hmac/hmac-transaction-callback.md
- Transaction inquiry overview: https://developers.paymob.com/paymob-docs/transaction-inquiry-apis/transaction-inquiry.md
- Inquiry by order ID or reference: https://developers.paymob.com/paymob-docs/transaction-inquiry-apis/transaction-inquiry/by-order-id-or-reference.md
- Inquiry by transaction ID: https://developers.paymob.com/paymob-docs/transaction-inquiry-apis/transaction-inquiry/by-transaction-id.md
- Generate auth token: https://developers.paymob.com/paymob-docs/developers/authentication-request-generate-auth-token-1.md
- Test credentials: https://developers.paymob.com/paymob-docs/need-help/faq/test-credentials.md
- Getting integration credentials: https://developers.paymob.com/paymob-docs/need-help/faq/getting-integration-credentials.md

## Configuration

Set these variables in the deployment environment or in an untracked local env
file. Never commit values or print them in logs.

| Variable | Purpose |
| --- | --- |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` | Application database connection. |
| `ORDER_ACCESS_TOKEN_SECRET` | Server-only HMAC secret for the guest order-access cookie, at least 32 bytes. |
| `APP_BASE_URL` | Public origin of the app, without path/query/fragment. Used for Paymob `notification_url` and `redirection_url`. Must be HTTPS in production. |
| `PAYMOB_SECRET_KEY` | Paymob Secret Key for the selected mode (Test/Live), sent as `Authorization: Token ...` to `POST https://accept.paymob.com/v1/intention/`. |
| `PAYMOB_PUBLIC_KEY` | Paymob Public Key for the same mode, used in the Unified Checkout redirect URL. |
| `PAYMOB_HMAC_SECRET` | Paymob HMAC Secret for the same account/mode. Used to verify POST transaction callbacks. |
| `PAYMOB_INTEGRATION_IDS` | Comma-separated Payment Integration IDs for the selected mode (for example Card and Wallet). IDs are parsed as positive integers, de-duplicated, and sent as numeric values in the Intention `payment_methods` array. |

`PAYMOB_API_KEY` is **not** required by the application runtime. It is only
needed by an operator performing the documented manual inquiry fallback below.

Paymob only exposes payment methods that are enabled and eligible on the
merchant account in the same mode as the selected key. If a method is missing
from the returned intention `payment_methods`, verify its Integration ID in
**Settings → Payment Integrations** (Test/Live mode must match the key) and
confirm the integration itself is active. Do not add client-side placeholders
for methods that Paymob has not returned.

The Test/Live mode is determined by the keys and integration IDs used. Use a
Test-mode Secret Key, Public Key, HMAC Secret, and Test Integration IDs while
testing. Do not mix Test and Live credentials.

## Database changes

New databases can be created from `database/schema.sql`.

Existing databases need these migrations applied once, in order:

1. `database/migrations/001_payment_events_review_required.sql` — adds
   `review_required` to `payment_events.processing_status`.
2. `database/migrations/002_payments_provider_client_secret.sql` — adds
   `payments.provider_client_secret` so an active attempt can resume its
   existing Paymob hosted checkout instead of creating a second intention.
3. `database/migrations/003_newsletter_subscribers.sql` — adds the
   `newsletter_subscribers` table that stores newsletter sign-ups.

Back up the database first, then apply each pending migration with your MySQL
client (use the database credentials already configured for the app; do not
paste real values into shared logs):

```bash
mysql --host="$DB_HOST" --port="${DB_PORT:-3306}" \
  --user="$DB_USER" --password "$DB_NAME" \
  < database/migrations/001_payment_events_review_required.sql

mysql --host="$DB_HOST" --port="${DB_PORT:-3306}" \
  --user="$DB_USER" --password "$DB_NAME" \
  < database/migrations/002_payments_provider_client_secret.sql
```

If a migration was already applied, skip it instead of running it twice
(`001` changes an enum in place, while `002` adds a column and will fail if the
column already exists). Verify after applying:

```sql
SHOW COLUMNS FROM payment_events LIKE 'processing_status';
SHOW COLUMNS FROM payments LIKE 'provider_client_secret';
```

## Paymob Dashboard setup

1. Sign in to the Paymob Dashboard and select the **Test** mode while testing.
2. Open **Settings → API Keys** (under Developers):
   - copy the **Secret Key**, **Public Key**, and **HMAC Secret** for the
     selected mode into the corresponding server-only variables;
   - the **API Key** is the same for Test and Live and is only needed for
     manual transaction inquiry by an operator.
3. Open **Settings → Payment Integrations**:
   - confirm Test mode is selected;
   - copy the Integration ID(s) for the payment methods you want to offer
     (for example the Cards integration, and Wallet if enabled) into
     `PAYMOB_INTEGRATION_IDS`, comma-separated;
   - open each relevant integration and set:
     - **Webhook URL** / Transaction Processed Callback:
       `${APP_BASE_URL}/api/webhooks/paymob`
     - **Redirect URL** / Transaction Response Callback:
       `${APP_BASE_URL}/en/checkout/return` (or `/ar/...`). This is the
       integration-level fallback. Each created intention sends its own
       `redirection_url` override with the order UUID in the path, for example
       `${APP_BASE_URL}/en/checkout/return/<orderId>`, which Card and Wallet
       methods use. The app also serves `/checkout/return?orderId=<orderId>`
       as a fallback locator route.
       Return pages never trust Paymob redirect query parameters as payment
       confirmation; they validate the order UUID, fetch trusted status from
       `/api/orders/<orderId>/payment-status`, and ignore all other redirect
       query parameters.
   - save changes.
4. Make sure `${APP_BASE_URL}/api/webhooks/paymob` is publicly reachable over
   HTTPS. For local testing, use a tunnel (for example `cloudflared tunnel
   --url http://localhost:3000`) and set `APP_BASE_URL` to the tunnel origin.
   Callbacks cannot reach `localhost`.
5. Before going live, repeat with Live mode keys and Live integration IDs and
   use an HTTPS production `APP_BASE_URL`.

## Application flow

1. `POST /api/orders` validates the order server-side, reads product prices
   from application code, commits the order, and adds a signed per-order token
   to the HttpOnly guest cookie `cuk_order_access` scoped to `/api/orders`.
   The cookie stores a bounded collection of individually HMAC-verified tokens
   (while still accepting the previous single-token format), so creating a new
   order for the same guest does not remove access to earlier orders. The
   checkout then clears the cart and navigates to the stable order URL
   `/{lang}/checkout/order/{orderId}`. Refreshing that URL restores the order
   number, total, and trusted payment status from
   `GET /api/orders/[orderId]/payment-status` without creating a new order.
   "Continue shopping" returns to the store with a fresh cart for a new order.
2. `POST /api/orders/[orderId]/payments` verifies the guest cookie, allocates
   or reuses one active payment attempt under an order row lock, commits the
   claim (`initiated → pending`) before calling Paymob, and creates the
   intention at `POST https://accept.paymob.com/v1/intention/`.
   - Amount and currency come from the database, not the browser.
   - `special_reference` is the attempt's unique `merchant_reference`.
   - The response returns a minimal payload containing only `orderId`,
     `paymentPhase`, and the official checkout URL
     `https://eg.checkout.paymob.com/?publicKey=...&clientSecret=...`.
   - The client secret is stored on the attempt so a repeated request resumes
     the same hosted checkout while the attempt is active.
   - `PAYMOB_INTEGRATION_IDS` are sent as numeric IDs in `payment_methods`.
     Paymob's response `payment_methods` contains only the integrations it
     actually accepted; if an enabled integration is not returned, correct the
     Integration ID or account configuration in the Paymob Dashboard.
   - If the provider rejects the request definitively, the attempt is marked
     failed. If the outcome is ambiguous (timeout, connection loss, 5xx,
     invalid response), the attempt stays pending and requires reconciliation;
     the app does not blindly retry intention creation.
3. The browser is redirected to Paymob Unified Checkout.
4. Paymob sends the server-side Transaction Processed callback as
   `POST /api/webhooks/paymob?hmac=...` with a JSON body.
   - The route checks HMAC-SHA512 over the documented field order
     (`amount_cents`, `created_at`, `currency`, `error_occured`,
     `has_parent_transaction`, `obj.id`, `integration_id`, `is_3d_secure`,
     `is_auth`, `is_capture`, `is_refunded`, `is_standalone_payment`,
     `is_voided`, `order.id`, `owner`, `pending`, `source_data.pan`,
     `source_data.sub_type`, `source_data.type`, `success`) with a
     timing-safe comparison before parsing or changing state.
   - It validates the payment reference, provider order ID, amount, EGP
     currency, integration ID, and transaction identifiers against the stored
     payment and order.
   - Events are deduplicated by `payment_events.provider_event_key`; order and
     payment rows are locked in a consistent order to handle concurrent and
     out-of-order callbacks.
   - A failure callback never downgrades a succeeded payment or paid order.
     A verified success that arrives after an earlier failed/expired/cancelled
     callback for an attempt is authoritative and is applied if no other
     successful payment exists, covering e.g. a retry inside the same hosted
     checkout. Additional successful transactions for the same order/payment
     are recorded with `processing_status = 'review_required'` and are not
     applied to the order. Refund/void callbacks are recorded as ignored
     events here and never downgrade a verified success; a success for an
     already refunded payment is recorded as `review_required` instead of
     overwriting it.
   - Duplicate callbacks are deduplicated by the unique event key; late or
     out-of-order callbacks are handled under the same row locks and
     no-downgrade rules.
5. Paymob redirects the browser back to
   `/{lang}/checkout/return/{orderId}` (or the fallback query locator
   `/{lang}/checkout/return?orderId=<orderId>`). Those pages ignore Paymob
   confirmation query parameters and fetch
   `GET /api/orders/[orderId]/payment-status` using the HttpOnly guest cookie.
   The status endpoint returns only `orderNumber`, `orderStatus`, `totalMinor`,
   `currency`, and `paymentPhase`, with `Cache-Control: no-store`. The pages
   poll every 3 seconds while status is pending, expose a manual refresh
   button, support Arabic/English RTL/LTR text, and show confirmation only
   after the server has verified the callback. The same trusted status loads
   on the order confirmation page `/{lang}/checkout/order/{orderId}`, which
   also provides the "Pay now"/retry action and survives a page refresh.

## Protections summary

- Paymob keys, HMAC secret, integration IDs, and `APP_BASE_URL` are read on the
  server only; values are never returned to the client.
- Guest access is one or more signed, expiring, HttpOnly tokens bound to
  their order UUIDs inside `cuk_order_access`. Each token is HMAC-verified
  independently, and only the browser holding the token for that order can
  start payment or read its status. A new order adds a token without
  invalidating tokens for earlier orders.
- Amounts and currency are read from the database. The browser cannot change
  the charged amount or product price.
- Order allocation and attempt claiming use database transactions and row
  locks; only one active attempt can exist per order.
- Paymob intention creation happens outside DB transactions. There are no
  network calls inside database transactions.
- Webhook HMAC is verified before parsing transaction fields or inserting
  events. Invalid callbacks are rejected without consuming event keys.
- Redirect query parameters are never used to change or display payment state.
- The return/status responses contain no customer, phone, email, or address
  data.

## Manual reconciliation (ambiguous initiation or missed callback)

Use this only when a verified callback was missed or when an intention request
timed out ambiguously (an active `pending` attempt with
`provider_client_secret` and/or `provider_intention_id` still `NULL`). Do not
start a second attempt or manually mark an order paid without checking Paymob
first. Reconciliation uses only Paymob's documented Transaction Inquiry APIs,
or the application server log for a definite rejection response to that exact
attempt when no provider identifiers were stored.

An executable, targeted recovery helper is available at
`scripts/reconcile-payment.mjs`. It requires one explicit payment UUID and one
evidence mode, locks the order and payment rows in a transaction, validates the
evidence against the stored attempt, and never performs bulk updates or
deletes. Always run it first without `--apply` for a dry run.

```bash
# Definite rejection recorded in the server log for this exact attempt
# (only allowed while the attempt has no provider IDs).
node --env-file=.env.local scripts/reconcile-payment.mjs \
  --payment-id <payment_uuid> --rejected-http-status 406

# Add --apply to commit the single targeted change.
node --env-file=.env.local scripts/reconcile-payment.mjs \
  --payment-id <payment_uuid> --rejected-http-status 406 --apply

# Authoritative Paymob inquiry using PAYMOB_API_KEY from the operator shell.
# This path requires database credentials in the environment and the API key.
PAYMOB_API_KEY=... node --env-file=.env.local scripts/reconcile-payment.mjs \
  --payment-id <payment_uuid> --fetch-inquiry

# Or validate a saved inquiry JSON response (never commit or paste the file).
node --env-file=.env.local scripts/reconcile-payment.mjs \
  --payment-id <payment_uuid> --inquiry-file /secure/tmp/inquiry.json
```

The helper prints only a sanitized decision/outcome line and never prints
secrets, customer data, or raw provider payloads. It records an
`event_type = 'RECONCILIATION'` event with `hmac_valid = 0` because operator
inquiry evidence is not an HMAC-signed callback. Use the manual checklist below
when performing an inquiry without the helper.

### 1. Inspect the stored attempt

Use a read-only query first. Do not select `provider_client_secret` in logs or
tickets.

```sql
SELECT
  p.id AS payment_id,
  p.order_id,
  o.order_number,
  o.status AS order_status,
  p.status AS payment_status,
  p.attempt_no,
  p.merchant_reference,
  p.provider_intention_id,
  p.provider_order_id,
  p.provider_transaction_id,
  (p.provider_client_secret IS NOT NULL) AS has_client_secret,
  p.amount_minor,
  p.currency,
  p.integration_id,
  p.updated_at
FROM payments p
JOIN orders o ON o.id = p.order_id
WHERE p.id = '<payment_uuid>'
   OR p.merchant_reference = '<merchant_reference>';
```

### 2. Obtain a short-lived Paymob auth token (documented Authentication Request)

Run this in an operator shell where `PAYMOB_API_KEY` is set from a secret
manager (never paste the value into source, tickets, or chat):

```bash
AUTH_TOKEN="$(
  curl -sS -X POST https://accept.paymob.com/api/auth/tokens \
    -H 'Content-Type: application/json' \
    -d "{\"api_key\":\"${PAYMOB_API_KEY}\"}" |
  jq -r '.token'
)"
```

The token expires after 60 minutes.

### 3. Query the last transaction (documented Transaction Inquiry)

By merchant reference (`special_reference` stored as `merchant_reference`):

```bash
curl -sS -X POST https://accept.paymob.com/api/ecommerce/orders/transaction_inquiry \
  -H 'Content-Type: application/json' \
  -d "{\"auth_token\":\"${AUTH_TOKEN}\",\"merchant_order_id\":\"<merchant_reference>\"}"
```

Or by Paymob order ID (`provider_order_id`) when known:

```bash
curl -sS -X POST https://accept.paymob.com/api/ecommerce/orders/transaction_inquiry \
  -H 'Content-Type: application/json' \
  -d "{\"auth_token\":\"${AUTH_TOKEN}\",\"order_id\":\"<provider_order_id>\"}"
```

Or by transaction ID:

```bash
curl -sS https://accept.paymob.com/api/acceptance/transactions/<transaction_id> \
  -H "Authorization: Bearer ${AUTH_TOKEN}"
```

### 4. Verify before changing state

From the inquiry response, confirm all of the following before applying any
result:

- `order.merchant_order_id` matches `payments.merchant_reference` exactly;
- `order.id` matches `payments.provider_order_id` if one is already stored
  (otherwise use the returned order ID);
- `amount_cents` equals both `payments.amount_minor` and
  `orders.total_minor`, and currency is `EGP`;
- `integration_id` is one of `PAYMOB_INTEGRATION_IDS` and matches
  `payments.integration_id` if already stored;
- inspect `pending`, `success`, `is_refunded`, `is_voided`, and the
  transaction `id`;
- do not downgrade an existing `succeeded` payment or `paid` order.

Decision rules:

- **No transaction found, or `pending = false` with `success = false` /
  failed / expired / cancelled**: the host created no successful payment. In a
  DB transaction, lock the payment and order, verify the attempt is still
  active with no provider transaction ID, then mark only that attempt failed
  (for example `failure_code = 'RECONCILED_NO_SUCCESS'`,
  `failure_message = 'Verified via Paymob transaction inquiry'`,
  `processed_at = UTC_TIMESTAMP(3)`) so the customer can start a fresh
  attempt. Do not change the order status.
- **Definite rejection logged for the exact attempt (`4xx` other than
  `408`/`429`), no provider identifiers stored**: the provider rejected the
  intention request before creating one. Only when the server log ties that
  status to the specific payment attempt, mark that single attempt failed
  (`failure_code = 'PAYMOB_REJECTED_<status>'`) and record a sanitized
  reconciliation event. Do not use this shortcut if an intention ID, provider
  order ID, client secret, or transaction ID exists; use the inquiry path
  instead.
- **`pending = true` or inquiry unavailable/ambiguous**: leave the attempt
  pending and re-run the inquiry later. Do not create a second intention or
  mark the attempt failed.
- **`pending = false`, `success = true`, not refunded/voided**: a successful
  transaction exists. In a DB transaction:
  1. lock `orders` row then `payments` row;
  2. re-check that the payment has no stored transaction ID or still has
     transaction ID equal to the inquiry transaction ID, that no other
     successful payment exists for the order, and that the order is still
     `pending_payment`;
  3. set the payment to `succeeded` with `provider_transaction_id` equal to
     the inquiry transaction ID, fill `provider_order_id`/`integration_id`
     if null, set `processed_at`;
  4. set the order to `paid` with `paid_at = COALESCE(paid_at, UTC_TIMESTAMP(3))`;
  5. insert a `payment_events` row with a unique key such as
     `paymob:reconcile:transaction:<transaction_id>:succeeded`,
     `event_type = 'RECONCILIATION'`, sanitized payload, `hmac_valid = 0`
     (operator inquiry evidence is not a signed callback),
     `processing_status = 'processed'`;
  6. commit.
  If another successful payment already exists, record the inquiry as
  `payment_events.processing_status = 'review_required'` and do not change
  the order.
- **Refunded/voided transaction**: never downgrade a succeeded payment here;
  record it for finance/manual review.

Any late verified webhook will still be processed normally by
`POST /api/webhooks/paymob`; duplicate/late events are handled by
`payment_events` deduplication and the no-downgrade rules.

## Exact steps to test one payment end to end (TEST mode)

Prerequisites:

1. `.env.local` or deployment environment contains DB variables,
   `ORDER_ACCESS_TOKEN_SECRET`, `APP_BASE_URL` (public HTTPS origin),
   `PAYMOB_SECRET_KEY`, `PAYMOB_PUBLIC_KEY`, `PAYMOB_HMAC_SECRET`, and
   `PAYMOB_INTEGRATION_IDS`, all from Paymob **Test** mode.
2. Database schema and both migrations are applied.
3. Paymob Dashboard Test-mode integration has the processed callback URL
   `${APP_BASE_URL}/api/webhooks/paymob` and a response/redirect URL set, and
   the public URL reaches the running app.
4. Start the app (`npm run dev`, or `npm run build` then `npm start`).

Then:

1. Open the store in a browser, add a product to the cart, fill checkout
   customer/address fields with valid values (Egyptian mobile such as
   `01012345678`), and submit the order. Note the order number and wait for the
   order-created panel.
2. Click **Pay now**. The browser should call
   `POST /api/orders/<orderId>/payments` and redirect to
   `https://eg.checkout.paymob.com/?publicKey=...&clientSecret=...`.
3. On Paymob Unified Checkout use a documented test credential, for example:
   - Card: `4111111111111111`, cardholder `Test Account`, expiry `01/39`,
     CVV `123` (or Mastercard `5123456789012346` / `5123450000000008`, expiry
     `01/39`, CVV `123`);
   - Mobile Wallet (if configured): `01010101010`, MPin/OTP `123456`.
   Complete any 3-D Secure/OTP prompt with the test values shown.
4. Paymob redirects the browser to
   `/{lang}/checkout/return/<orderId>`. The page fetches trusted status from
   `GET /api/orders/<orderId>/payment-status` and polls while pending. It must
   show confirmed only after the server processed the verified POST callback;
   redirect query parameters such as `success=true` must not affect it.
5. Verify the database rows:

```sql
SELECT
  o.order_number,
  o.status AS order_status,
  o.paid_at,
  p.id AS payment_id,
  p.attempt_no,
  p.status AS payment_status,
  p.provider_intention_id,
  p.provider_order_id,
  p.provider_transaction_id,
  p.integration_id,
  p.amount_minor,
  p.currency,
  p.processed_at
FROM orders o
JOIN payments p ON p.order_id = o.id
WHERE o.id = '<order_uuid>'
ORDER BY p.attempt_no;
```

Expected: `order_status = 'paid'`, one payment with
`payment_status = 'succeeded'`, a non-null `provider_transaction_id`, and
amount/currency matching the order.

```sql
SELECT
  id,
  payment_id,
  provider_event_key,
  event_type,
  provider_transaction_id,
  hmac_valid,
  processing_status,
  error_message,
  received_at,
  processed_at
FROM payment_events
WHERE payment_id = '<payment_id>'
ORDER BY id;
```

Expected: a callback event with `hmac_valid = 1`,
`processing_status = 'processed'`, `provider_transaction_id` matching the
payment, and `error_message IS NULL`.

6. Reload or refresh `/{lang}/checkout/return/<orderId>` and confirm the page
   shows **Payment confirmed** in Arabic/English with the correct order number
   and total, and no customer/address data. Confirm the status API response
   contains only `orderNumber`, `orderStatus`, `totalMinor`, `currency`, and
   `paymentPhase`.
7. Optional callback safety check: replay the same verified callback JSON and
   `?hmac=...` to `/api/webhooks/paymob`. It should return
   `{"received":true,"outcome":"duplicate"}` (or an ignored outcome for an
   already-successful payment) and leave the paid order unchanged.

## Cash on delivery

The customer picks `cash_on_delivery` or `online` at checkout and the choice is
stored in `orders.payment_method` (migration 004). A cash order keeps the status
`pending_payment` until the money is collected, and it cannot start an online
payment, so nobody pays twice.

List cash orders with `WHERE payment_method = 'cash_on_delivery'`. An unpaid
`online` order must not be shipped.

## Kashier

Set `PAYMENT_PROVIDER=kashier` to send new payments to Kashier.

| Variable | Purpose |
| --- | --- |
| `KASHIER_MODE` | `test` or `live`. Must match the mode of the keys. |
| `KASHIER_MERCHANT_ID` | Merchant ID (`MID-...`) from the Kashier dashboard. |
| `KASHIER_PAYMENT_API_KEY` | Payment API key. Also verifies webhook signatures. |
| `KASHIER_SECRET_KEY` | Secret key, used for server-to-server calls. |

A payment is confirmed in one of two ways:

1. The signed webhook at `/api/webhooks/kashier`, whose URL is sent with every
   session.
2. A lookup: while an attempt is open, the payment-status endpoint asks Kashier
   for the session and the order, at most once every 5 seconds per order on each
   server instance. The order is marked paid only when Kashier reports
   `CAPTURED` and the merchant, reference, session, amount and currency all
   match. This covers a missed webhook, and localhost, which Kashier cannot
   reach.

The lookup response does not document a transaction id, so these payments are
stored as `kashier-order:<Kashier order id>`. The webhook for the same payment
is then recorded as ignored, not as a second charge.

Test cards: https://developers.kashier.io/docs/get-started/testing

## Deploying to a host that cannot reach your local database

A deployed site needs a MySQL-compatible database it can reach over the
internet. Create one, run `database/schema.sql` on it, and set the `DB_*`
variables, `DB_SSL=true`, `ORDER_ACCESS_TOKEN_SECRET`, `APP_BASE_URL` (the
site's own https address) and the payment variables in the host's settings.
`schema.sql` already includes the migrations; those are only for a database that
was created earlier.
