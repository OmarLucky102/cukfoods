import type { Locale } from "@/lib/locale";

export type PluralForms = {
  zero: string;
  one: string;
  two: string;
  few: string;
  many: string;
  other: string;
};

export function format(template: string, values: Record<string, string | number>) {
  return Object.entries(values).reduce(
    (result, [key, value]) => result.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

export function formatPlural(
  locale: Locale,
  forms: PluralForms,
  count: number,
) {
  const rule = new Intl.PluralRules(locale).select(count) as keyof PluralForms;
  const template = forms[rule] ?? forms.other;

  return format(template, { count });
}
