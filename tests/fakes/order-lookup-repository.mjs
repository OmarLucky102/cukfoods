const orders = [];

export function __resetLookupOrders() {
  orders.length = 0;
}

export function __seedLookupOrder(phoneE164, order) {
  orders.push({ phoneE164, order });
}

export async function findOrderForCustomer(orderNumber, phoneE164) {
  return (
    orders.find(
      (entry) =>
        entry.order.orderNumber === orderNumber &&
        entry.phoneE164 === phoneE164
    )?.order ?? null
  );
}
