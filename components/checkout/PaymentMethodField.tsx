import type { Dictionary } from "@/lib/i18n";
import { PAYMENT_METHODS, type PaymentMethod } from "@/lib/payment-method";

type PaymentMethodFieldProps = {
  labels: Dictionary["checkout"]["paymentMethod"];
  value: PaymentMethod;
  onChange: (method: PaymentMethod) => void;
};

export default function PaymentMethodField({
  labels,
  value,
  onChange,
}: PaymentMethodFieldProps) {
  return (
    <fieldset className="mt-7 border-t border-cuk-navy/10 pt-6">
      <legend className="float-start w-full text-lg font-black text-cuk-navy">
        {labels.title}
      </legend>

      <div className="clear-both grid gap-4 pt-4 sm:grid-cols-2">
        {PAYMENT_METHODS.map((method) => (
          <label
            key={method}
            className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-4 transition has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-cuk-orange ${
              value === method
                ? "border-cuk-orange bg-cuk-orange/10"
                : "border-cuk-navy/15 bg-cuk-cream hover:border-cuk-navy/30"
            }`}
          >
            <input
              type="radio"
              name="paymentMethod"
              value={method}
              checked={value === method}
              onChange={() => onChange(method)}
              className="mt-0.5 h-5 w-5 shrink-0 accent-cuk-orange outline-none"
            />
            <span>
              <span className="block text-sm font-bold text-cuk-navy">
                {labels.options[method].label}
              </span>
              <span className="mt-1 block text-xs leading-6 text-cuk-navy/65">
                {labels.options[method].description}
              </span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
