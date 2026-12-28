# Private provider connections (draft)

Stack on business/visit-workspace at c6af1fa. No hosted changes. Require the privacy work in #15 before a real pilot. Do not deploy a frontend preview against real customer data for testing.

## Review flow

1. In Business → New request use the intended account email. A current independently verified listing enables an in-person QR alongside the private invitation. Never post this single-recipient code. The browser draws it locally and sends no content to a QR service. The existing locator travels in the fragment and the original tab holds the continuation. A device opening a confirmation email in another browser may need to reopen the original invitation.
2. Accept with the invited account, choose or save a pet, review the name, species and recipient and explicitly opt in. One pet per invitation. A different pet or a new connection after unlinking requires a fresh invitation. No ongoing permission is required to send a pack.
3. More → My providers groups each page by category. Unlink ends future roster reads immediately. An open screen refreshes on focus, manual refresh or a visible 30-second poll. Information already seen cannot be recalled. A separate timed pack can be reviewed and revoked in My record requests. Removing the request does not end a consented identity link.
4. Business → Clients shows a read-only list of name, species and connection date above active shares. It contains no email or stable pet key and cannot disambiguate identical names. Never infer a medical match. Existing search and metrics cover timed shares only.

## Data and release boundaries

After 0018 and the workspace SQL, separately review supabase/ops/provider_connections.sql. Run as a single transaction only on an approved target. It creates a private RLS table and two functions. No historical population. A revoked row retains the consent snapshot and request identifier for replay protection. Decide retention before public rollout. A directory mismatch or verification lapse pauses roster visibility. Re-verifying the same listing restores visibility unless unlinked. The identity snapshot stays fixed even if a pet is renamed or removed from care. No live history, new visit, record, contact or messaging rights.

To disable, revoke execute on both public.pet_connections(text,uuid,uuid,jsonb,integer) and beacon_pilot.connections(text,uuid,uuid,jsonb,integer) from authenticated in one transaction and revert the UI. Keep the table private. Restore owner unlink access before enabling roster reads. Never restore old broad report permissions.

When integrating #15 at 76f370f, keep both sets of RPC definitions and browser adapters, including allowlists. Use its privacy-db.cjs setup in pilot-db.cjs and load provider_workspace.sql then provider_connections.sql after that setup. Test in isolation before a release.

## Local proof

Use the fictional build and browser instructions from PILOT.md with pngjs and jsqr available on the test NODE_PATH. Run scripts/pilot-db.cjs, scripts/workspace-db.cjs and scripts/connection-db.cjs with Node and PGlite. The pilot browser decodes a rendered QR in memory, opens the decoded destination, simulates authentication, tests consent, sends and revises a separate pack, checks the roster, revokes the pack, then unlinks. Only use fictional identities. Do not retain QR or link screenshots. Physical camera handoff, real email confirmation, hosted permissions and deployment remain untested.

## Service follow-ups and privacy

This revision replaces the unshipped provider_connections.sql draft. Use the final script once on a fresh test candidate after the workspace SQL. Do not rerun it over an installed table. No hosted change is part of this PR.

* Owner → More → My providers → Sharing preferences. Permission defaults off per connection. The missing flag is an independent seven-day owner statement. Clearing it removes it from subsequent reads. No public report is created or copied. It carries no contact, photo or coordinates.
* Verified business → Clients → Manage connection. Choose a South African date from today through day 90. A fixed follow-up appears immediately in the owner's My providers until dismissed, withdrawn, disabled or past due. No appointment, free-text message, background job, push or email. A separate record-request nudge remains part of the time-limited pack workflow.
* The server checks the actor, current verified listing, link and version under a row lock. The UUID returned to a business is a connection handle, never a pet or user ID. A per-business transaction lock protects rolling caps of 20 posts per day and one per owner/pet/business each week, including disconnected links. Either side can end the connection. Existing shares have separate expiry and revocation. When disabling this revision use the function-level rollback above, keeping private state inaccessible.
* Pet Rewind shows confirmed, uncancelled household visits from the existing owner-only history RPC. Counts describe only the current page. No matching by pet name. Deleting a share can remove its associated history.
* Beacon Neighbourhood is a fictional monthly layout with a temporary tip editor and an account-specific device preference. It is not a mailing list. Private flags never populate it. There is no promotional delivery, analytics, sponsor booking or general-purpose message permission.

The owner-first homepage, business entry, shared authentication and destination allowlist remain unchanged. For staging, preserve #15's exact report routes, profile feed states, dependency upgrades and privacy harness when resolving the three conflicts listed above. No live users or customer data are needed.
