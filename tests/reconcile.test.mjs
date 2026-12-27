import assert from "node:assert/strict";
import { test } from "node:test";

import {
  ReconciliationError,
  isDefiniteRejectionStatus,
  parseCliArgs,
  validateInquiryDecision,
  validateRejectionEvidence,
} from "../scripts/reconcile-payment.mjs";

const paymentId = "7457b142-f248-472d-b5a3-2e453e00e5b2";
const orderId = "7457b142-f248-472d-b5a3-2e453e00e5b3";

function payment(overrides = {}) {
  return {
    id: paymentId,
    order_id: orderId,
    status: "pending",
    merchant_reference: "CUKPAY-test-reference",
    provider_intention_id: null,
    provider_order_id: null,
    provider_client_secret: null,
    provider_transaction_id: null,
    integration_id: null,
    amount_minor: 24500,
    currency: "EGP",
    failure_code: null,
    failure_message: null,
    ...overrides,
  };
}

function order(overrides = {}) {
  return {
    id: orderId,
    status: "pending_payment",
    total_minor: 24500,
    currency: "EGP",
    ...overrides,
  };
}

function inquiry(overrides = {}) {
  return {
    id: 603234983,
    pending: false,
    success: true,
    is_refunded: false,
    is_voided: false,
    amount_cents: 24500,
    currency: "EGP",
    integration_id: 6125322,
    order: {
      id: 686713650,
      merchant_order_id: "CUKPAY-test-reference",
    },
    ...overrides,
  };
}

const configuredIntegrationIds = [6125322, 6125746];

test("rejection evidence only accepts definite 4xx statuses and stale attempts with no provider identifiers", () => {
  assert.equal(isDefiniteRejectionStatus(406), true);
  assert.equal(isDefiniteRejectionStatus(404), true);
  assert.equal(isDefiniteRejectionStatus(408), false);
  assert.equal(isDefiniteRejectionStatus(429), false);
  assert.equal(isDefiniteRejectionStatus(500), false);

  const result = validateRejectionEvidence({
    payment: payment(),
    order: order(),
    httpStatus: 406,
  });
  assert.equal(result.decision, "failed");
  assert.equal(result.failureCode, "PAYMOB_REJECTED_406");

  assert.throws(
    () =>
      validateRejectionEvidence({
        payment: payment(),
        order: order(),
        httpStatus: 429,
      }),
    ReconciliationError
  );
  assert.throws(
    () =>
      validateRejectionEvidence({
        payment: payment({ provider_intention_id: "pi_existing" }),
        order: order(),
        httpStatus: 406,
      }),
    ReconciliationError
  );
  assert.throws(
    () =>
      validateRejectionEvidence({
        payment: payment({ provider_order_id: "686713650" }),
        order: order(),
        httpStatus: 406,
      }),
    ReconciliationError
  );
  assert.throws(
    () =>
      validateRejectionEvidence({
        payment: payment({ provider_client_secret: "secret" }),
        order: order(),
        httpStatus: 406,
      }),
    ReconciliationError
  );
  assert.throws(
    () =>
      validateRejectionEvidence({
        payment: payment({ status: "failed" }),
        order: order(),
        httpStatus: 406,
      }),
    ReconciliationError
  );
  assert.throws(
    () =>
      validateRejectionEvidence({
        payment: payment(),
        order: order({ status: "paid" }),
        httpStatus: 406,
      }),
    ReconciliationError
  );
});

test("verified inquiry maps definite success, failure, pending, and reversal states", () => {
  const succeeded = validateInquiryDecision({
    inquiry: inquiry(),
    payment: payment(),
    order: order(),
    configuredIntegrationIds,
  });
  assert.deepEqual(succeeded, {
    decision: "succeeded",
    transactionId: "603234983",
    providerOrderId: "686713650",
    integrationId: 6125322,
  });

  const pending = validateInquiryDecision({
    inquiry: inquiry({ pending: true, success: false }),
    payment: payment(),
    order: order(),
    configuredIntegrationIds,
  });
  assert.deepEqual(pending, {
    decision: "pending",
    transactionId: "603234983",
  });
  const pendingWithPartialSuccess = validateInquiryDecision({
    inquiry: inquiry({ pending: true, success: true }),
    payment: payment(),
    order: order(),
    configuredIntegrationIds,
  });
  assert.equal(pendingWithPartialSuccess.decision, "pending");

  const failed = validateInquiryDecision({
    inquiry: inquiry({ success: false }),
    payment: payment(),
    order: order(),
    configuredIntegrationIds,
  });
  assert.deepEqual(failed, {
    decision: "failed",
    transactionId: "603234983",
    failureCode: "RECONCILED_NO_SUCCESS",
    failureMessage: "Verified via Paymob transaction inquiry",
  });

  assert.equal(
    validateInquiryDecision({
      inquiry: inquiry({ is_refunded: true }),
      payment: payment(),
      order: order(),
      configuredIntegrationIds,
    }).decision,
    "review"
  );
  assert.equal(
    validateInquiryDecision({
      inquiry: inquiry({ is_voided: true }),
      payment: payment(),
      order: order(),
      configuredIntegrationIds,
    }).decision,
    "review"
  );
});

test("verified inquiry rejects mismatched amount, currency, reference, provider order, and integration", () => {
  const rejectCases = [
    { inquiry: inquiry({ amount_cents: 100 }) },
    { inquiry: inquiry({ currency: "USD" }) },
    {
      inquiry: inquiry({
        order: { id: 686713650, merchant_order_id: "CUKPAY-other" },
      }),
    },
    {
      payment: payment({ provider_order_id: "686700000" }),
    },
    {
      inquiry: inquiry({ integration_id: 999999 }),
    },
    {
      payment: payment({ integration_id: 6125746 }),
    },
    {
      inquiry: inquiry({ pending: "false" }),
    },
    {
      order: order({ total_minor: 100 }),
    },
  ];

  for (const testCase of rejectCases) {
    assert.throws(
      () =>
        validateInquiryDecision({
          inquiry: testCase.inquiry ?? inquiry(),
          payment: testCase.payment ?? payment(),
          order: testCase.order ?? order(),
          configuredIntegrationIds,
        }),
      ReconciliationError
    );
  }
});

test("CLI requires one explicit recovery mode and a valid payment UUID", () => {
  const args = parseCliArgs([
    "--payment-id",
    paymentId,
    "--rejected-http-status",
    "406",
    "--apply",
  ]);
  assert.equal(args.paymentId, paymentId);
  assert.equal(args.rejectedHttpStatus, 406);
  assert.equal(args.apply, true);

  assert.throws(() => parseCliArgs([]), ReconciliationError);
  assert.throws(
    () => parseCliArgs(["--payment-id", paymentId]),
    ReconciliationError
  );
  assert.throws(
    () =>
      parseCliArgs([
        "--payment-id",
        paymentId,
        "--rejected-http-status",
        "406",
        "--fetch-inquiry",
      ]),
    ReconciliationError
  );
  assert.throws(
    () =>
      parseCliArgs([
        "--payment-id",
        "not-a-uuid",
        "--rejected-http-status",
        "406",
      ]),
    ReconciliationError
  );
});
