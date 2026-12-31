import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

import { POST as subscribeRoute } from "@/app/api/subscribe/route";

import {
  __failNextSaves,
  __getSubscribers,
  __resetSubscribers,
} from "./fakes/newsletter-repository.mjs";

beforeEach(__resetSubscribers);

function subscribe(body) {
  return subscribeRoute(
    new Request("https://app.example.test/api/subscribe", {
      method: "POST",
      body: JSON.stringify(body),
    })
  );
}

test("a valid email is normalized and stored", async () => {
  const response = await subscribe({ email: " Fan@Example.com ", locale: "en" });
  assert.equal(response.status, 200);
  assert.deepEqual(__getSubscribers(), [
    { email: "fan@example.com", locale: "en" },
  ]);
});

test("subscribing twice succeeds without a duplicate", async () => {
  await subscribe({ email: "fan@example.com", locale: "ar" });
  const response = await subscribe({ email: "fan@example.com", locale: "en" });
  assert.equal(response.status, 200);
  assert.equal(__getSubscribers().length, 1);
});

test("invalid emails are rejected and not stored", async () => {
  for (const email of ["", "nope", `${"a".repeat(250)}@example.com`, 5]) {
    assert.equal((await subscribe({ email })).status, 400);
  }
  assert.equal(__getSubscribers().length, 0);
});

test("a storage failure is reported instead of a false success", async () => {
  __failNextSaves();
  assert.equal((await subscribe({ email: "fan@example.com" })).status, 500);
});
