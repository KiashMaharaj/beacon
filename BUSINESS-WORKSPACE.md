# Founding partner workspace

This candidate targets main 91ef3883cce3925e49991748d7a1acd167ec5114. It is independent of the report and photo cutover. It does not make the public launch safe on its own.

## One weekly routine

1. Start at /for-business, set up one business account, and choose New request. Adapt the service checklist, verify permission and copy the invitation into the agreed private channel. Beacon sends no email.
2. On Overview, review submissions first. Ask for missing answers in the same request. Use an in-app reminder only after acceptance and subject to the existing 24-hour limit.
3. Check resubmissions and mark the pack reviewed. Verified businesses can suggest follow-up dates where eligible. Visit confirmation still requires opt-in and owner confirmation. These actions do not schedule appointments.
4. Use Clients to find a shared pet by name, owner email or service. Open only the pack for that visit. Use Inbox for other requests and invitation links.

## Boundaries

One provider account owns each workspace. No staff delegation. A self-declared role or business name grants nothing. The read-only function runs with the caller's permissions under existing request RLS, filters by auth.uid() and expiry and requires a provider profile. It returns at most 12 rows per page. No packet, health note, document, contact book, underlying pet profile or owner UUID is returned by the summary. Detail uses an additional provider ID filter and the existing RLS-protected request.

Each entry is a share. There is no stable shared pet identifier. Two animals with identical names are never merged. No personal directory survives owner revocation or expiration. The server denies subsequent reads immediately. An already open screen checks for changes on focus and every 30 seconds. Previously viewed copies cannot be recalled.

## Pilot measurement

Start with Malvern, Queensburgh and Chatsworth. Assess Westville, Morningside / Durban North and Umhlanga after local validation. Agree on one goal before a free 90-day pilot, for example the proportion of reviewed checklists completed on first submission. Owners remain free. Pricing is undecided. No enrolment, billing or automatic conversion.

The overview counts active requests only. Waiting combines unanswered and incomplete requests. First-pass completion counts reviewed requests at revision one over all active requests reviewed at least once. Resubmission counts requests with more than one submission. Sharing owners counts distinct submitting accounts with a pet label. No historical totals, time saved, signups, referrals or repeat-visit claims. To evaluate a pilot, compare consistently timed aggregate snapshots without adding overlapping weeks or retaining client details.

## Release and rollback

Review supabase/ops/provider_workspace.sql separately after 0018. Apply once in a transaction before the UI. It adds one stable invoker function, no tables, writes or policy changes. No migrations run on deployment. If unavailable, the workspace reports an error. Roll back the frontend first, then revoke execute on public.provider_workspace(text,text,text,integer) from authenticated if retiring the endpoint. The earlier inbox needs no new grants. Reconcile shared test harness and navigation files with PR 15 before a combined release.

Use Node 24 with PGlite 0.6, Playwright and @sparticuz/chromium available on NODE_PATH. Run scripts/workspace-db.cjs (full chain with simulated Auth and Storage schemas), scripts/pilot-db.cjs and scripts/pilot-browser.cjs against a fictional pilot.invalid build on port 3040. Never run fixture scripts on production.
