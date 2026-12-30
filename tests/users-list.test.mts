// A storage error while reading the user list must stop a sign-up, never replace the list.
// Made-up data, stand-ins for storage, no network. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const writes: string[] = [];
const real = { ...require("../lib/r2") };
require.cache[require.resolve("../lib/r2")]!.exports = {
  ...real,
  r2Get: async () => null,
  r2GetStrict: async () => { throw new Error("storage is down"); },
  r2Put: async (key: string) => void writes.push(key),
};
const users = require("../lib/users");

test("a storage error stops the sign-up and leaves the user list alone", async () => {
  await assert.rejects(() => users.createUser("made-up@example.test", "Made Up", "Long-made-up-pass-1"), /storage is down/);
  await assert.rejects(() => users.userCount(), /storage is down/);
  assert.deepEqual(writes.filter((k) => k.endsWith("users-index.json")), []);
});
