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
