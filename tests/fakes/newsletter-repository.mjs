const subscribers = new Map();
let failing = false;

export function __resetSubscribers() {
  subscribers.clear();
  failing = false;
}

export function __getSubscribers() {
  return [...subscribers].map(([email, locale]) => ({ email, locale }));
}

export function __failNextSaves() {
  failing = true;
}

export async function saveSubscriber(email, locale) {
  if (failing) throw new Error("database unavailable");
  if (!subscribers.has(email)) subscribers.set(email, locale);
}
