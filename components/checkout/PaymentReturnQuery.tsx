"use client";

import { useSearchParams } from "next/navigation";
import PaymentReturnStatus from "@/components/checkout/PaymentReturnStatus";
import type { Dictionary } from "@/lib/i18n";
import type { Locale } from "@/lib/locale";
import { readReturnOrderId } from "@/lib/payment-client";

type PaymentReturnQueryProps = {
  lang: Locale;
  labels: Dictionary["checkout"];
};

/**
 * Reads only an order UUID locator from the return URL. Payment state is always
 * fetched from the trusted status endpoint, never inferred from redirect query
 * parameters such as success or hmac.
 */
export default function PaymentReturnQuery({
  lang,
  labels,
}: PaymentReturnQueryProps) {
  const searchParams = useSearchParams();
  const orderId = readReturnOrderId(searchParams);

  return <PaymentReturnStatus lang={lang} orderId={orderId} labels={labels} />;
}
