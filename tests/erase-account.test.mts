// Regression tests for erasing an account (lib/erase-account.ts): "Delete My Account" and the admin's
// "remove user" must erase health records, uploaded files, passkeys and the user record, and leave other
// people's data alone. Storage is a fake in-memory bucket; all ids and data are made up. Run: npm run test:unit
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  S3Client,
  GetObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from "@aws-sdk/client-s3";

// A tiny stand-in for the R2 bucket, so no real storage is touched.
const bucket = new Map<string, string>();
const notFound = () => Object.assign(new Error("NoSuchKey"), { name: "NoSuchKey" });
S3Client.prototype.send = async function (cmd: any) {
  const i = cmd.input;
  if (cmd instanceof GetObjectCommand) {
    if (!bucket.has(i.Key)) throw notFound();
    const text = bucket.get(i.Key)!;
    return { Body: { transformToString: async () => text } };
  }
  if (cmd instanceof PutObjectCommand) return void bucket.set(i.Key, String(i.Body));
  if (cmd instanceof DeleteObjectCommand) return void bucket.delete(i.Key);
  if (cmd instanceof DeleteObjectsCommand) return void i.Delete.Objects.forEach((o: { Key: string }) => bucket.delete(o.Key));
  if (cmd instanceof ListObjectsV2Command)
    return { Contents: [...bucket.keys()].filter((k) => k.startsWith(i.Prefix)).sort().slice(0, 1000).map((Key) => ({ Key })) };
  throw new Error(`fake bucket: unexpected ${cmd.constructor.name}`);
} as any;

let eraseAccount: (userId: string) => Promise<void>;
before(async () => {
  process.env.R2_BUCKET = "test-bucket";
  ({ eraseAccount } = await import("../lib/erase-account.ts"));
});

function seed(userId: string, email: string) {
  bucket.set(`health-app/users/${userId}.json`, JSON.stringify({ userId, email, name: "Test", role: "user" }));
  bucket.set(`health-data/${userId}/persons.json`, "[]");
  bucket.set(`health-data/${userId}/account.json`, JSON.stringify({ firstName: "Test" }));
  bucket.set(`health-data/${userId}/events.json`, "[]");
  bucket.set(`health-data/${userId}/person/kid1/events.json`, "[]");
  bucket.set(`health-uploads/${userId}/f1_lab_report.pdf`, "pdf");
  bucket.set(`health-uploads/${userId}/f2_imaging_scan.png`, "png");
  bucket.set(`webauthn/${userId}/credentials.json`, "[]");
}

test("erasing an account removes health records, uploads, passkeys and the user record", async () => {
  bucket.clear();
  seed("user-a", "a@example.com");
  seed("user-b", "b@example.com");
  bucket.set("health-app/users-index.json", JSON.stringify([
    { email: "a@example.com", userId: "user-a" },
    { email: "b@example.com", userId: "user-b" },
  ]));
  bucket.set("webauthn/cred-index.json", JSON.stringify({ credA: "user-a", credB: "user-b" }));

  await eraseAccount("user-a");

  const left = [...bucket.keys()].filter((k) => k.includes("user-a"));
  assert.deepEqual(left, [], "nothing stored under the erased account");
  assert.deepEqual(JSON.parse(bucket.get("health-app/users-index.json")!).map((e: { userId: string }) => e.userId), ["user-b"]);
  assert.deepEqual(JSON.parse(bucket.get("webauthn/cred-index.json")!), { credB: "user-b" }, "their passkeys can't sign in any more");
});

test("erasing one account leaves everyone else's data alone", async () => {
  const otherBefore = [...bucket.keys()].filter((k) => k.includes("user-b")).sort();
  assert.ok(otherBefore.length >= 7);
  await eraseAccount("user-a"); // running it twice is harmless
  assert.deepEqual([...bucket.keys()].filter((k) => k.includes("user-b")).sort(), otherBefore);
});

test("a user id that could reach other folders is refused", async () => {
  for (const bad of ["", "../user-b", "user-b/..", "a b", "user*"])
    await assert.rejects(eraseAccount(bad), /Bad user id/, JSON.stringify(bad));
  assert.ok(bucket.has("health-data/user-b/persons.json"));
});

test("both delete paths (Delete My Account and admin remove user) use the full erase", () => {
  for (const f of ["app/api/auth/account/route.ts", "app/api/admin/users/route.ts"])
    assert.match(readFileSync(f, "utf8"), /eraseAccount\(/, f);
});
