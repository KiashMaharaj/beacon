// Run locally with Node 24. No network or email transport.
import { welcome } from "../supabase/functions/send-welcome/template.ts";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
const output = process.argv[2];
const base = "https://www.usebeacon.co.za";
if (output) mkdirSync(output, { recursive: true });
for (
  const [journey, path] of [["owner", "/care"], ["business", "/business"], [
    "neutral",
    "/",
  ]]
) {
  const { subject, html, text } = welcome(
    journey,
    false,
    "https://usebeacon.co.za/",
  );
  assert.equal(html.match(/href=/g).length, 1);
  assert(html.includes('href="' + base + path + '"'));
  assert(text.includes(base + path + "\n"));
  assert(html.includes("separate verification"));
  assert(!welcome(journey, true, base).text.includes("separate verification"));
  assert(
    !/<(img|script|form|iframe)\b|token=|unsubscribe|tracking/i.test(html),
  );
  if (output) {
    writeFileSync(output + "/" + journey + ".html", html);
    writeFileSync(output + "/" + journey + ".txt", subject + "\n\n" + text);
  }
}
for (
  const hint of [undefined, null, "explore", "__proto__", "<script>", {
    role: "business",
  }]
) {
  assert.deepEqual(welcome(hint, false, base), welcome("neutral", false, base));
}
for (
  const domain of [
    base + ".invalid",
    base + "/?token=example",
    "http://usebeacon.co.za",
    "https://example.invalid",
  ]
) {
  assert.throws(() => welcome("owner", false, domain));
}
console.log("PASS three welcome routes, safe fallbacks and canonical URLs");
