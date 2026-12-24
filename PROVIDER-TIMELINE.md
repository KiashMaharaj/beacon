# Provider-linked care

Start in Discover, choose a clinic, groomer, boarding service or shelter and select **Add to pet timeline**. Check the selected pet, activity and date. You can also start from Home, choose a provider by name or area or type an unlisted business. You can attach the provider to reviewed scan items or past care. A directory reference is a convenience for the owner. It confers no verification, appointment or access rights. Calendar files, summary exports and pack dates omit these new tags. Existing explicitly selected fields remain shareable.

After reviewing an active clinic, grooming or boarding request, an operator-linked provider with a current verified listing and matching business name may suggest one date, today through 730 days ahead in South Africa. The owner can follow the Home link to the reviewed request and decline or select a matching pet and accept. No email, booking, treatment recommendation, imported external record or points award occurs. The existing visit confirmation and record-request nudge are independent. Connecting practice software requires authorised API access and consent.

Matching uses the shared name and species because older packets contain no private pet ID. The owner must choose the specific account pet. A renamed pet may no longer match. The business sees the decision while authorised, never the selected ID or the private timeline. Revocation deletes the proposal with its request. Accepted copies remain owner editable. Source labels describe the owner's saved copy and are not clinical attestations. Home shows the next ten pending dates across the household. Other proposals remain accessible in their reviewed requests.

## Release gate

Require separate approval. Verify migrations 0014 through 0017, the operator bindings and absence of conflicting objects. Apply only 0018_provider_followups.sql atomically via the migration runner before publishing the paired client. Verify migration history, private RLS, no direct table grants, authenticated-only function execution and schema cache refresh. Use controlled accounts only with permission. The public invoker calls a private definer with an empty search path. Acceptance locks the request and owner book, checks the proposed date and pet, appends one event and increments the existing optimistic revision together.

For emergency disable, revoke execute on both public.care_followup(text,uuid,date,uuid) and beacon_pilot.followup(text,uuid,date,uuid) from authenticated in one transaction. Retain the table and existing owner entries. Keep the tag-aware reader deployed. Older clients can strip new optional JSON fields on save, so refresh open tabs before rollout and avoid downgrading writers.

## Isolated checks

Use PILOT.md with PGlite and fictional auth transport only. Run node scripts/pilot-db.cjs and node scripts/network-db.cjs, then the browser harness with the fictional build in both colour schemes. No production credentials or third-party clinical API required.

## Discover, Community and Rewards

Discover uses local directory search and distances, device saves and independently linked provider badges. Directions open externally only on the user's action. Community keeps public reports in the existing moderated workflow. Questions are editorial guides. Moments combines existing reunions with a link to private pet milestones. No new public posting or replies are enabled. The current flag table requires a pet report, and a forum would need moderation, blocking, reporting and abuse controls for threads and replies.

Migration 0018 also exposes authenticated visit_history(before_id uuid) over existing 0017 credits. It returns at most 11 rows for the signed-in owner (ten shown and a cursor check), including cancelled confirmations, with no pet, packet or email fields. Revoke execute on public.visit_history(uuid) and beacon_pilot.visit_history(uuid) from authenticated to disable history. Levels at 1, 3 and 5 are display milestones based on current points, with no rewards contract, purchase or change to credit rules.
