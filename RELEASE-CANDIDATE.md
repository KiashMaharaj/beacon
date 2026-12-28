# Connected pilot | review and dry run

**Hold production.** This branch combines main 91ef3883, #15 76f370f, #17 2fb1d06 and #18–21 through 498a824. Review this diff against main. Do not merge the component PRs separately. The homepage metadata uses a generic image. Report previews remain controlled by #15. The three conflicts preserve both sets of RPC types and browser adapters, with a single database fixture.

## Target ledger

Read-only project metadata checked on 28 December 2026. Recheck before any write. Both projects had the same 17 public and beacon_pilot tables with RLS enabled. This alone proves neither policy equivalence nor working session isolation. No application rows were queried.

* Test only, xfhfbuaubyxxazasrghi. History 20261227162237 fictional_fresh_install_no_admin_seed and 20261227164957 isolated_private_image_fixture. report-photo v1 and isolated-photo-check v1 list JWT verification. isolated-bootstrap v1 lists no gateway JWT check. Review its own access controls and restrict the test surface before hosted exercises. Never promote test helpers.
* Production, lecazegxgmjzolkvtbyf. 20261224055900 pet_care, 20261224082702 care_requests, 20261224115512 provider_pilot, 20261224125028 connected_care and 20261224173124 provider_followups correspond to 0014–18. Preserve 20261227120206 restrict_delivery_rpc_execution, 20261227120357 scope_profile_and_sighting_access and 20261227120529 scope_pet_photo_listing. Do not infer earlier migrations are missing. No report-photo deployment listed. Existing notify-nearby v11 and send-welcome v1 list no gateway JWT verification.
* Test has 20261228064121 connected_private_reports_and_claims_v2. On that baseline apply only supabase/ops/launch-permissions.sql as launch_permissions_v3. Never push the filesystem history wholesale. The test fixture uses scripts/checkpoint.sql only to reproduce the production guards in memory. Before any hosted operation compare grants, functions, policies, publication, bucket, existing object compatibility and triggers by metadata. Stop on drift. Do not recreate missing prerequisites without separate review.

## Candidate database transaction followed by a separate signed sender cutover

Run `node scripts/release-sql.cjs > /tmp/beacon-review.sql` from the repository root. This command only assembles SQL. Inspect the body. SHA256 must be `a44b9ed274cd6f7024392fa7aeaa8de14086d29560a9bc529b55cb4448fcc2ed`. End the rehearsal on any mismatch. The script removes only the standalone transaction wrapper of provider_connections.sql. Only on the original pre-v2 baseline, apply the entire body in **one** migration transaction named connected_private_reports_and_claims_v3. Record the actual version returned on each project. Do not separately apply any of these files.

1. supabase/ops/report-privacy.sql narrows grants, restricts realtime and photos, and adds safe projection and consent controls.
2. supabase/ops/provider_workspace.sql defines the caller-scoped workspace read.
3. supabase/ops/provider_connections.sql adds private linked identities, consent, follow-up dates and rate limits.
4. supabase/ops/account_settings.sql adds private fixed-size portraits, preferences and trial guards.

5. supabase/ops/delivery-claims.sql adds the private claim ledger and service-only RPC. There is no purge. Monitor ledger growth and review retention before scaling.

6. supabase/ops/launch-permissions.sql requires current identity for original photo access and restricts match delivery to opted-in owners of active missing reports.

## Hosted gates in order

1. Obtain the native approval specifically for the **isolated test** transaction above after verifying the target, not a stale card for different SQL. No live authorisation is implied. Confirm isolation from all outbound transports. Compare report-photo v1 source to supabase/functions/report-photo/{index,handler,image}.ts at this revision. Deploy only that worker if approved and necessary, JWT check enabled. Use its platform-managed credentials. No service role in the frontend or Vercel. Confirm WASM loads within hosted limits. The frontend must use the matching project URL and client key.
2. Rehearse rollback on the test baseline first. Then commit on test only under approval. Verify the migration ledger, private bucket, direct object access denial including cached legacy URLs, JWT and RLS boundaries, consent and revocation, image metadata stripping and no-store responses. Check a preserved synthetic legacy object and report. Run the walkthrough below with controlled fictional identities only when separately permitted. Local mocks do not verify hosted signup, email confirmation, recovery, device changes, upload limits or gateway behaviour.
3. Block public launch until notification delivery is independently secured. See below. Establish a tested privacy-compatible fallback build with the same contract and confirm a maintenance hold on traffic and writes. The old public-photo build cannot serve as rollback after the privacy commit.
4. Only with a separate production decision, repeat preflight on the production ref. Hold traffic and writes. Deploy the verified JWT-protected report-photo worker first, then run the reviewed migration transaction. Check metadata, migration history and synthetic authorisation probes before promoting the paired frontend. Invalidate stale responses, require old clients to refresh, verify normal entry points and hold if any gate fails. Never issue real alerts as a canary.
5. Before commit abort the entire transaction on failure. After commit retain all restrictions and switch only to a tested compatible private build. Without one, hold traffic and fix forward. Do not restore public objects, grants or broad realtime. No purge, account deletion, historical cleanup or billing action belongs in this procedure.

## Signed webhook prerequisite

This revision includes both signed handlers and the service-only claim ledger. The sender is deliberately separate from the first transaction. Do not apply the older numbered patches 0019–22. Before promoting the frontend, complete the signed delivery steps below under the same write hold. A claim is at most once. A transport failure after claim is not retried automatically. Do not infer actual delivery from a claim. Monitor enqueue warnings, pg_net failures, transport exceptions, mail errors and push sent versus targeted counts separately. Never replay a failed claim.

* Confirm all three trigger bindings, pg_net, Vault, HMAC support and queue privileges. Keep credentials and personal data out of queued bodies and logs. Configure separate signing material per environment using protected Vault and Edge fields only. Never expose secrets to clients.
* Quiesce writes. Verify timestamped, signed minimal insert events with a five-minute validity window before claiming a committed row. Reject invalid, unsigned, stale, mismatched and replayed events. Test profile welcome, nearby and match branches with a synthetic sink and aggregate-only monitoring. Verify rate limits, claim isolation and fail-closed rollback without replay. Never resume unsigned delivery.

## Local proof and walkthrough

Use Node 24, npm ci, Jest, Next lint, tsc --noEmit and next build. Keep browser tests on a fictional build with NEXT_PUBLIC_SUPABASE_URL=https://pilot.invalid and a fictional anonymous key. Use the PGlite, Playwright, Chromium, jsqr and pngjs test dependencies described in CONNECTIONS.md. Run scripts/{privacy,pilot,network,connection,account,workspace}-db.cjs, scripts/verify-production-test.mjs and the Deno tests in REPORT-PRIVACY.md. The database rehearsal runs 0001–18 and local guards, checks whole-body rollback to a savepoint with a pre-existing fictional report and photo reference, and installs the same body for pilot mode. Storage metadata is simulated. Run scripts/pilot-browser.cjs against localhost port 3040 with PROVIDER_WIDTH=1366 OWNER_WIDTH=390 and again with DARK=1 PROVIDER_WIDTH=360 OWNER_WIDTH=1366.

1. Start on the owner-first homepage. Follow For businesses, register Willow Pet Care and review the trial, draft preferences and unverified Maps shortcut.
2. In the verified fictional workspace issue an email-bound invitation. Decode its QR locally. Open in the second browser context, sign up, accept and save Maple. Do not save invitation URLs or QR screenshots.
3. Review ongoing identity consent and share a separate seven-day record pack. Request a correction, resubmit, review and confirm the visit. Check expiry in the database suite.
4. Save a private avatar, reload and detach it. Open My providers, enable a service reminder and share a temporary private missing flag. Post a date from Visits. Dismiss it as the owner and withdraw both permissions.
5. Check household Rewind and the fictional local digest editor. Unsubscribe. Revoke the record pack and unlink separately. Verify the provider loses access. Simulate trial expiry and verify new invitations are disabled while existing authorised records remain available. No automatic payment.

## Pre-pilot access revision on 32750b0

This review replaces the unshipped SQL body of #22. Use the new hash above. Do not rerun it over a previously installed version. Verify the hosted Auth anonymous sign-in and confirmation settings by configuration only at the authorised test gate. No project auth configuration is checked into this branch and no hosted setting was accessed in this pass. Regardless of whether anonymous sign-in is enabled, a session UUID alone does not confer membership. The existing beacon_pilot.email() checks auth.users for a matching token email, confirmation, non-anonymous identity, no deletion and no active ban. Restrictive policies use that check together with all existing party, acceptance and expiry rules. Unverified viewers have only the guest projection of a specific active link.

Use the local browser command above with UNVERIFIED=1 for the ordinary invitation path. Run light and dark at 320 and 390 widths, plus the verified 1366 desktop path. Check a settings failure and retry, manual private invitation without QR, owner submission without persistent consent, provider review, empty roster, and More selected on My providers. Browser transport is simulated. Never use production credentials.

### Paired sender and handler cutover

Run node scripts/delivery-test.mjs with the isolated dependencies. This exercises the integrated SQL, real handlers and simulated transports. The sender is supabase/ops/signed-webhooks.sql in its own transaction. Check its SHA256 against the reviewed revision.

1. Check that the three enabled AFTER INSERT bindings match profiles.on_profile_created_welcome, pet_reports.trg_report_notify and matches.trg_match_notify. Check pg_net, Vault, extensions.hmac and queue privileges by metadata only. Stop on drift.
2. In the authorised isolated environment, keep delivery transports on a sink. Use protected secret fields only for matching project-specific Vault beacon_delivery_secret and Edge BEACON_DELIVERY_SECRET, plus Vault beacon_project_ref. Never copy values into scripts, logs, chat or SQL. No browser service key.
3. Hold writes, drain without replay, verify the claim ledger from the first transaction and verify app roles cannot execute the RPC. Deploy the reviewed paired notify-nearby and send-welcome with _shared/claim.ts. Confirm unsigned and stale requests fail closed before installing the reviewed signed-webhooks.sql sender transaction. The two webhook endpoints use HMAC in place of a user JWT. Check their gateway settings separately from report-photo, which still requires JWT verification. Keep legacy unsigned handlers disabled.
4. Verify all three synthetic event paths through the real test gateway against the sink, including committed-row lookup, maximum five-minute clock skew, replay rejection and per-actor limits. Stop on failure and retain restrictions. Do not resume writes until fixed. Separate review and approval are mandatory for any later production cutover.
