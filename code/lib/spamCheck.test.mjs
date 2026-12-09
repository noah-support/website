import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSpam, flowSpamInput, ruleCheck } from "./spamCheck.ts";

const base = { formName: "test", fields: {} };

test("blocks an email whose local part is only digits", () => {
  const result = ruleCheck({ ...base, email: "123456@gmail.com", fullName: "Jan Peeters" });
  assert.equal(result?.field, "email");
});

test("allows digits mixed with letters", () => {
  assert.equal(ruleCheck({ ...base, email: "jan123@gmail.com", fullName: "Jan Peeters" }), null);
});

test("blocks known spam domains and their subdomains", () => {
  for (const email of ["a@litec.ac.at", "a@dakl.org", "a@mail.mypolkschools.net", "a@DAKL.ORG"]) {
    assert.equal(ruleCheck({ ...base, email: email.toLowerCase(), fullName: "Jan Peeters" })?.field, "email", email);
  }
  assert.equal(ruleCheck({ ...base, email: "a@notdakl.org", fullName: "Jan Peeters" }), null);
});

test("reads extra domains from SPAM_DOMAINS", () => {
  process.env.SPAM_DOMAINS = "spam.example, other.example";
  try {
    assert.equal(ruleCheck({ ...base, email: "a@other.example" })?.field, "email");
  } finally {
    delete process.env.SPAM_DOMAINS;
  }
});

test("blocks a missing first or last name", () => {
  assert.equal(ruleCheck({ ...base, firstName: "Jan", lastName: "" })?.field, "lastName");
  assert.equal(ruleCheck({ ...base, firstName: "", lastName: "Peeters" })?.field, "firstName");
  assert.equal(ruleCheck({ ...base, fullName: "Jan" })?.field, "name");
});

test("blocks names like whatsapp", () => {
  assert.equal(ruleCheck({ ...base, firstName: "WhatsApp", lastName: "Peeters" })?.field, "firstName");
  assert.equal(ruleCheck({ ...base, fullName: "Jan whatsapp" })?.field, "name");
});

test("flow answers map split and labelled name fields", () => {
  const { input, fieldIds } = flowSpamInput("landing_x", [
    { fieldId: "f1:first", label: "First name", value: "Jan", key: "name" },
    { fieldId: "f1:last", label: "Last name", value: "", key: "name" },
    { fieldId: "f2", label: "Email", value: "jan@noah.example", key: "email" },
  ]);
  assert.equal(input.email, "jan@noah.example");
  assert.equal(ruleCheck(input)?.field, "lastName");
  assert.equal(fieldIds.lastName, "f1");
});

test("flow form without name fields skips the name rule", () => {
  const { input } = flowSpamInput("landing_x", [
    { fieldId: "f2", label: "Email", value: "jan@noah.example", key: "email" },
  ]);
  assert.equal(ruleCheck(input), null);
});

test("classifier verdict blocks, classifier failure lets the lead through", async () => {
  const previousFetch = globalThis.fetch;
  process.env.AI_API_KEY = "test";
  const input = { ...base, email: "jan@noah.example", fullName: "Jan Peeters", fields: { Message: "hi" } };
  try {
    globalThis.fetch = async () =>
      Response.json({ choices: [{ message: { content: '{"spam": true, "reason": "seo pitch"}' } }] });
    assert.equal((await checkSpam(input)).ok, false);

    globalThis.fetch = async () => new Response("down", { status: 503 });
    assert.equal((await checkSpam(input)).ok, true);
  } finally {
    globalThis.fetch = previousFetch;
    delete process.env.AI_API_KEY;
  }
});
