// Regression tests for Cleary Health's privacy and account rules. Run: npm run test:unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateFirstName, validateDoctorName, detectPiiInText, redactPiiFromText } from "../lib/pii-validator";
import { validatePassword } from "../lib/password-rules";

test("first-name fields refuse last names, phone numbers and very long text", () => {
  assert.equal(validateFirstName("Sarah"), null);
  assert.ok(validateFirstName("Sarah Jones"));
  assert.ok(validateFirstName("919-555-1234"));
  assert.ok(validateFirstName("x".repeat(51)));
  assert.ok(validateFirstName("   "));
});

test("doctor names allow 'Dr. First' but not last names or phone numbers", () => {
  assert.equal(validateDoctorName("Dr. Sarah"), null);
  assert.equal(validateDoctorName("Sarah"), null);
  assert.equal(validateDoctorName(""), null);
  assert.ok(validateDoctorName("Dr. Sarah Jones"));
  assert.ok(validateDoctorName("(919) 555-1234"));
});

test("notes with a phone number or street address get a warning", () => {
  assert.equal(detectPiiInText("Knee felt better after physical therapy").length, 0);
  assert.equal(detectPiiInText("Call the clinic at 919-555-1234").length, 1);
  assert.equal(detectPiiInText("Went to 123 Main Street for the scan").length, 1);
});

test("redaction removes SSNs, phones, emails and addresses", () => {
  const { redacted, changes } = redactPiiFromText(
    "SSN 123-45-6789, phone (919) 555-1234, email a.b@example.com, lives at 42 Oak Ave. BP 120/80."
  );
  assert.ok(changes >= 4);
  assert.doesNotMatch(redacted, /123-45-6789|555-1234|example\.com|42 Oak Ave/);
  assert.match(redacted, /BP 120\/80/, "normal health numbers must survive redaction");
});

test("passwords need length, upper, lower, number and a symbol", () => {
  assert.equal(validatePassword("Str0ng!pass").valid, true);
  for (const weak of ["short1!", "alllower1!", "ALLUPPER1!", "NoNumber!!", "NoSymbol123"])
    assert.equal(validatePassword(weak).valid, false, weak);
});
