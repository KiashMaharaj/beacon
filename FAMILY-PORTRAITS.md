# Optional Family portraits

This candidate is off unless both `NEXT_PUBLIC_PET_FAMILY=1` and `NEXT_PUBLIC_FAMILY_PORTRAITS=1` are present at build time. No sharing is selected when a family is created or joined.

## Audience and lifecycle

- Family tree → My photo in this family. Each participant chooses independently for each household. Consent includes current and future active members of that household and only the current photo. Keep the option separate from joining and from permission to help with pets.
- The owner already knows the accepted invitation ID. Only the owner receives it alongside a consenting caregiver's picture. Caregivers see shared pictures labelled Owner or Caregiver. Other caregivers' names, emails, identities and pet scopes stay private. A face can identify someone. Other people could save a copy.
- Leaving or losing the last linked pet ends access. Caregiver consent is tied to the accepted invitation so rejoining does not restore it. Remaining members' choices still apply to newly joined members. Detaching or replacing a picture ends its visibility across all families. Replacing it requires fresh consent. No old portrait is deleted.
- The server keeps one choice per household/account, bound to a private portrait row and the accepted invitation where applicable. It checks both sides against current memberships and active accounts and checks the viewer's live Auth session. Business access, a pending invite and a login alone grant nothing.
- Reads use POST with private, no-store responses. Only fixed 128×128 RGB crops are rendered on canvas. No object URL, additional upload, new storage grant or public photo. A page holds at most eight crops (64 KiB of base64 each). The client caps each household at ten pages. Already received bytes cannot be recalled. Visible screens refresh every minute and on return, and discard the peer list when hidden or on failure. New requests check access immediately.

## Review and release

1. Review the audience, including future members, and obtain explicit release approval. Until then leave production and flags unchanged.
2. After household.sql and account_settings.sql, apply supabase/ops/family_portraits.sql once in a transaction as written. SHA256 `0d7c1d902c58d0379aed83bd1b0022caabbc393a5a0708d6d6d6726dda127bc0`. No backfill. Verify zero choices, RLS on, no anonymous execute, no direct table access, and no change to exposed schemas or bucket policies. The flag controls UI only. Deployment of the SQL itself makes the consent RPC callable by authenticated users.
3. Enable the flag only for the reviewed app build. Verify with authorized fictional accounts. Check save, accept, share, withdrawal, removal, revoked access, active session and denied anonymous access. Never use real photos for a smoke test.
4. To suspend immediately, revoke execute on both public.family_portraits(text,jsonb) and beacon_pilot.family_portraits(text,jsonb) from authenticated. Disable the flag and redeploy the previous build. Leave choices and photos intact. Before re-enabling after suspension, review retained choices and obtain fresh permission if scope has changed.

## Evidence

Run scripts/portrait-db.cjs with PGlite and scripts/family-browser.cjs against the flagged fictional pilot build with both flags set. Browser auth and network are doubles. The database checks include revoked membership and expired sessions, wrong email, a banned account, anonymous denial, rejoining, cross-household isolation, consent withdrawal, peer projection and no-store settings. The isolated hosted rehearsal used migration 20270102003617 and three independent Auth sessions. It exercised the actual API, independently of the simulated browser.
