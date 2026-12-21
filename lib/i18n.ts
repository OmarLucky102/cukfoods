import ar from "@/messages/ar.json";
import enJson from "@/messages/en.json";
import type { Locale } from "@/lib/locale";

export type Dictionary = typeof ar;

const en: Dictionary = enJson;

const dictionaries: Record<Locale, Dictionary> = { ar, en };

export function getDictionary(locale: Locale): Dictionary {
  return dictionaries[locale];
}
