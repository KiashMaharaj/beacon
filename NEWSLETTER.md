# Beacon Neighbourhood draft studio

This candidate has no delivery adapter, address export, scheduling or campaign jobs. Welcome, security, service and care messages are independent. The sample digest on the device never creates a subscription.

## Review boundary

- Keep NEXT_PUBLIC_NEWSLETTER_DRAFTS unset. Only use 1 for an approved test build. The flag hides both entry points. Applying SQL independently exposes the authenticated RPC even if the UI is off, so both steps need approval.
- The rehearsal applied supabase/ops/newsletter.sql after insights in the isolated test project as newsletter_drafts (20270102051234). SHA-256 is 6057928f3ad30b505c203154ee42d6f8cdd90b46708f4437a4c1280459af28e4. No seed, backfill or existing list import.
- More → Newsletter preferences records an explicit choice tied to the current confirmed account and address. Consent includes the stated frequency and sponsor scope. Unknown province and reader type stay unknown. Both are voluntary reader selections, never inferred from pet, provider or location data. Counts represent matching account choices, never deliverability. Treat the address binding and consent history as personal data.
- Operations → Newsletter studio requires the active founder seat and MFA. Review aggregate counts and plain text drafts only. Never paste personal information into an edition. No permission for employee analysts to open the editor.
- Run node scripts/newsletter-db.cjs. Use NEWSLETTER=1 for the family and insights browser fixtures against a local build with the flag enabled. Browser identities are simulated. Repeat stale session, role removal, address change and refusal tests using genuine test logins before enabling.

## Before any rollout

Require independent privacy and legal review of the consent wording and evidence, matching notice, operator disclosures, monitored unsubscribe and support, retention and suppression, and applicable direct marketing registry obligations. Existing accounts start unsubscribed. Never count historic signups as consent.

A future delivery adapter needs separate review. Keep recipient resolution server-only and recheck current identity, address, consent version and scope, segment, withdrawals, objections, bounces, duplicate addresses, deleted accounts and applicable registry exclusions immediately before each dispatch. Handle concurrent withdrawal and retries, include working free unsubscribe and sender details, and require explicit approval per campaign. No such dispatch path exists here.

For rollback before collecting choices, restore the preceding app and revoke execution on both newsletter functions from authenticated. Retain data and table protections. After any live consent collection, stop new enrolment and delivery first, preserve accessible withdrawal and monitored suppression handling, and keep audit evidence under the approved retention policy. Do not simply hide preferences from people who opted in.
