import "server-only";

import type { Locale } from "@/lib/locale";
import { getDbPool } from "@/lib/server/db";

/** Stores a subscriber. Subscribing twice keeps the original row. */
export async function saveSubscriber(
  email: string,
  locale: Locale
): Promise<void> {
  await getDbPool().execute(
    `INSERT INTO newsletter_subscribers (email, locale)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE email = email`,
    [email, locale]
  );
}
