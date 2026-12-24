# Provider pilot

Start at / → For businesses → Set up my business. Use a confirmed, individual work account. Business roles are self-declared and do not grant access to other accounts. One inbox belongs to one user. Daycare uses the boarding checklist. Shelters start with an editable clinical handover. Never share logins.

1. Save a profile. Ask permission to send a request. Select only necessary items and check the email with the owner.
2. Copy the invitation to the agreed private channel yourself. Beacon does not send it. For errors, cancel the pending request and create another. The link contains a random UUID in a fragment, no email or record contents. Treat it as private. Possession alone grants no access.
3. The owner opens the link, registers or logs in using the same confirmed email and accepts. After email confirmation, return to the same tab or reopen the original invitation. Once accepted, use Profile → My record requests. A lost link can be copied again from a pending request. Requests predating this release are already in the intended inbox.
4. Verify the sender outside Beacon. Select a saved pet or add one. Choose details or attach a photo, review the snapshot and consent. Only selected information plus pet name and species is sent. New answers and photos are pack-specific. My pets holds reusable records.
5. Refresh the inbox for updates. Ask for a missing item or mark reviewed. Resubmission replaces the snapshot. Access ends seven days after creation. Revoke and delete removes the snapshot for both parties, not copies already downloaded.
6. Measure unique submitting owners, active requests, first-review completion and follow-ups per inbox. These are active counts, not lifetime acquisition figures. Use a separate consent process for partner research. No directory data automatically becomes a recipient. Only an operator can mark an exact listing verified after independent checks. This does not attest an inbox sender.

## Release gate

Obtain approval to apply only supabase/migrations/0016_provider_pilot.sql to Beacon and deploy the reviewed PR. Stage both together. The migration requires 0014 and 0015. No bucket, external email service, billing or customer data migration is involved. Keep beacon_pilot outside exposed API schemas. Confirm email verification is enabled and test callback, login, replay and revocation with two controlled test accounts before inviting anyone. The preview alone cannot enable invitations on a database without 0016.

Apply in a single transaction. Roll back on failure. For an application rollback after commit, first disable new requests with REVOKE INSERT (business,owner_email,service,items) ON public.care_requests FROM authenticated and revoke EXECUTE on public.accept_record_invite(uuid) from authenticated. Keep the restrictive policy and private claim table in place until outstanding invites expire or are cancelled. Never remove the acceptance gate while unclaimed invites remain. Restore those two grants only with the compatible release. Existing data need not be dropped.

## Isolated tests

On a disposable Linux workspace with Node 24 and no production environment variables, run from repository root.

```sh
npm ci
npm test -- --runInBand
npm run typecheck
npm run lint
npm install --prefix /tmp/pilot @electric-sql/pglite@0.6.4 @sparticuz/chromium@158.0.1 playwright@1.62.1
export NODE_PATH=/tmp/pilot/node_modules
node scripts/pilot-db.cjs
export NEXT_PUBLIC_SUPABASE_URL=https://pilot.invalid NEXT_PUBLIC_SUPABASE_ANON_KEY=fictional
npm run build
npm start -- -H 127.0.0.1 -p 3040 &
server=$!
sleep 3
node scripts/pilot-browser.cjs
PROVIDER_WIDTH=1366 OWNER_WIDTH=360 node scripts/pilot-browser.cjs
kill "$server"
```

The database suite runs actual migrations on in-memory PostgreSQL with test auth roles. Chromium uses synthetic confirmed users and a restricted REST adapter over the same schema. It does not validate hosted Supabase Auth, production PostgREST, email delivery or OAuth. Screenshots contain fictional test data only.
