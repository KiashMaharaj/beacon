// Run from the repo root: node scripts/family-invite-preview.cjs
// Static crawler metadata and redirect-script regression checks; no real tokens or accounts.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const html = readFileSync('public/join-family.html', 'utf8');
const icon = readFileSync('public/icon-512.png');
const meta = (property) => html.match(new RegExp('<meta property="' + property + '" content="([^"]*)">'))?.[1];
assert.equal(meta('og:site_name'), 'Beacon');
assert.match(meta('og:title'), /Pet Family.*Beacon/);
assert.equal(meta('og:image'), 'https://www.usebeacon.co.za/icon-512.png');
assert.equal(meta('og:image:type'), 'image/png');
assert.equal(meta('og:image:width'), String(icon.readUInt32BE(16)));
assert.equal(meta('og:image:height'), String(icon.readUInt32BE(20)));
assert.match(html, /<meta name="robots" content="noindex,nofollow">/);
assert.match(html, /<meta name="referrer" content="no-referrer">/);
assert.match(html, /default-src 'none'/);
assert.match(html, /<h1>Pet Family invitation<\/h1>/);
assert(!/<(?:img|link|script)\b[^>]+(?:src|href)=/i.test(html));
assert(!meta('og:url')); // Do not canonicalise a share target to a fragmentless link.
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];

function simulate(hash, failStorage = false) {
  const state = new Map([
    ['beacon.family.invitation', 'old'],
    ['beacon.family.pass', 'old'],
  ]);
  let destination;
  let cleaned;
  const status = {};
  vm.runInNewContext(script, {
    location: {hash, pathname:'/join-family.html', replace: url => { destination = url; }},
    history: {replaceState: (_state, _title, url) => { cleaned = url; }},
    sessionStorage: {
      removeItem(key) { if (failStorage) throw Error('Storage unavailable'); state.delete(key); },
      setItem(key, value) { state.set(key, value); },
    },
    document: {getElementById(id) { assert.equal(id, 'status'); return status; }},
  });
  return {state, destination, cleaned, status};
}

const token = 'a'.repeat(64);
const valid = simulate('#' + token);
assert.equal(valid.cleaned, '/join-family.html');
assert.equal(valid.destination, '/family');
assert.equal(valid.state.get('beacon.family.pass'), token);
assert(!valid.state.has('beacon.family.invitation'));
for (const hash of ['', '#invalid', '#' + token + 'extra']) {
  const invalid = simulate(hash);
  assert.equal(invalid.cleaned, '/join-family.html');
  assert.equal(invalid.destination, undefined);
  assert.equal(invalid.state.size, 0);
  assert.match(invalid.status.textContent, /Incomplete invitation/);
}
assert.equal(simulate('#' + token, true).destination, undefined);
console.log('PASS branded metadata, logo dimensions, no network-loaded assets, valid/malformed invitation handoff and storage failure');
