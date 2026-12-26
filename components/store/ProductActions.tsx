"use client";

import { useCart } from "@/components/cart/CartProvider";
import Icon from "@/components/ui/Icon";
import type { ProductId } from "@/data/products";
import { format } from "@/lib/format";

type ProductActionsProps = {
  productId: ProductId;
  addLabel: string;
  inCartLabel: string;
};

export default function ProductActions({
  productId,
  addLabel,
  inCartLabel,
}: ProductActionsProps) {
  const { items, addItem } = useCart();
  const quantity = items.find((item) => item.id === productId)?.quantity ?? 0;

  return (
    <div className="flex flex-col items-stretch gap-2 sm:items-end">
      <button
        type="button"
        onClick={() => addItem(productId)}
        className="inline-flex items-center justify-center gap-2.5 rounded-full bg-cuk-orange px-7 py-4 text-sm font-bold text-white shadow-[0_14px_30px_rgba(244,120,0,0.22)] transition duration-300 hover:-translate-y-0.5 hover:bg-[#d96800] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cuk-orange"
      >
        <Icon name="cart" className="h-5 w-5" strokeWidth={2} />
        {addLabel}
        {quantity > 0 && (
          <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-white px-1.5 text-xs font-black text-cuk-orange">
            {quantity}
          </span>
        )}
      </button>

      {quantity > 0 && (
        <span aria-live="polite" className="text-xs font-bold text-cuk-navy/55">
          {format(inCartLabel, { count: quantity })}
        </span>
      )}
    </div>
  );
}
