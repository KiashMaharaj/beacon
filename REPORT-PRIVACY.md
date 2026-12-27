# Report privacy release candidate

Built against production 0857990 after restrict_delivery_rpc_execution, scope_profile_and_sighting_access and scope_pet_photo_listing. scripts/checkpoint.sql models those grants in the isolated fixture only. Never run it on production.

This replaces overlapping report work from the older PR stack. Do not apply 0019–0022 wholesale or merge the stack on top. The operator SQL incorporates the matching and permission prerequisites from 0019, the 0020 projection and storage switch, the contact limit from 0021 and consent guard from 0022. It omits notification delivery, retirement jobs and cleanup. Future migrations must reconcile this history.

## Before promotion

1. Use a private isolated environment with synthetic objects. Configure the server-only SUPABASE_SERVICE_ROLE_KEY in the protected deployment settings for the matching Supabase project. Never put production credentials on previews. Validate with an authenticated image request. A successful build alone only validates configuration shape.
2. Test owner, guest, unrelated user and sighting author. Verify existing UUID JPG, PNG and WebP paths in the original owner's folder, new JPEG uploads, EXIF removal, cache headers, invalid paths, revocation and direct public URL denial after cache expiry. The database fixture models object metadata only. Public copies previously downloaded cannot be recalled.
3. Prepare two validated compatible deployments before promotion, including a private fallback. The old application expects public photos and unrestricted tables. Do not use it as a post-commit rollback.
4. During a maintenance window hold traffic and writes. Apply supabase/ops/report-privacy.sql in one operator transaction with migration history. Abort on any failed check. Promote the paired build only after verifying policies, bucket settings, projection grants and publication membership. Invalidate stale caches, refresh old clients and check guest links and signed-in flows before reopening.
5. Before commit roll back the open transaction on failure. After commit retain private policies and bucket, switch to the compatible fallback or hold traffic and fix forward. Do not reopen raw reads. No deletion, retirement, email or webhook operations are part of this release.

## Rehearsal

Run scripts/privacy-db.cjs and scripts/pilot-db.cjs with Node 24 and PGlite 0.6. Run the pilot browser script against a fictional pilot.invalid build on port 3040 with Playwright and @sparticuz/chromium. Authentication and HTTP transport are test doubles. The photo route tests use synthetic image bytes and mock Supabase clients.
