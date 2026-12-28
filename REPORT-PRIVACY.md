> For the combined candidate, follow RELEASE-CANDIDATE.md instead of the standalone SQL step below. The combined transaction also installs the workspace, connections and account controls.

# Report privacy release candidate

Integrated with main 91ef3883cce3925e49991748d7a1acd167ec5114 (PR #16) from privacy head 5933c7ccaedc36aa8b98ed9d86deb576a263d3b3. The only application changes from main are the homepage, its styles and the business landing page. Security code and SQL are unchanged. The required database baseline remains 0857990 after restrict_delivery_rpc_execution, scope_profile_and_sighting_access and scope_pet_photo_listing. scripts/checkpoint.sql models those grants in the isolated fixture only. Never run it on production.

This replaces overlapping report work from the older PR stack. Do not apply 0019–0022 wholesale or merge the stack on top. The operator SQL incorporates the matching and permission prerequisites from 0019, the 0020 projection and storage switch, the contact limit from 0021 and consent guard from 0022. It omits notification delivery, retirement jobs and cleanup. Future migrations must reconcile this history.

## Before promotion

1. Use a private isolated environment with synthetic objects. Deploy report-photo to the isolated Supabase target using only index.ts, handler.ts and image.ts. Keep JWT verification enabled. Verify the managed URL, anon and service-role environment names are available to the worker. No privileged key belongs in Vercel or on a preview. Use only the matching project URL and browser key in the app. Validate with an authenticated image request. A successful build alone only validates configuration shape.
2. Test owner, guest, unrelated user and sighting author. Verify existing UUID JPG, PNG and WebP paths in the original owner's folder, new JPEG uploads, EXIF removal, cache headers, invalid paths, revocation and direct public URL denial after cache expiry. The database fixture models object metadata only. Public copies previously downloaded cannot be recalled.
3. Prepare two validated compatible deployments before promotion, including a private fallback. The old application expects public photos and unrestricted tables. Do not use it as a post-commit rollback.
4. During a maintenance window hold traffic and writes. Apply supabase/ops/report-privacy.sql in one operator transaction with migration history. Abort on any failed check. Promote the paired build only after verifying policies, bucket settings, projection grants and publication membership. Invalidate stale caches, refresh old clients and check guest links and signed-in flows before reopening.
5. Before commit roll back the open transaction on failure. After commit retain private policies and bucket, switch to the compatible fallback or hold traffic and fix forward. Do not reopen raw reads. No deletion, retirement, email or webhook operations are part of this release.

## Rehearsal

Run scripts/privacy-db.cjs and scripts/pilot-db.cjs with Node 24 and PGlite 0.6. Run the pilot browser script against a fictional pilot.invalid build on port 3040 with Playwright and @sparticuz/chromium. Authentication and HTTP transport are test doubles. The route tests use a mock transport. Generate private synthetic files and run the actual decoder and handler tests with Node and Deno 2 from the repository root.

```sh
export PHOTO_FIXTURES="$(node scripts/photo-fixtures.cjs)"
deno test --node-modules-dir=none --allow-env=PHOTO_FIXTURES --allow-read="$PHOTO_FIXTURES" supabase/functions/report-photo/photo_test.ts
```

## Deployment boundaries

The same-origin app route forwards only the caller session and browser key to the fixed function. Edge checks Auth and confirmed identity. It uses the caller context for the active report projection or sighting RLS, reads the authorized original with a managed credential and rechecks the mapping after conversion. The old public locator is parsed as a stored identifier only. No redirect, raw object URL, signed URL or original bytes go to the viewer. Granting viewers object reads directly would allow downloading originals with metadata.

The private endpoint requires the new projection. Deploying the database restriction alone would strand old clients and deploying the app first would leave it without the projection. Do not split promotion. Treat a missing private fallback or isolated storage test as a stop condition. Never roll the bucket back to public. Check private CDN and browser behavior with the synthetic paths only.

Edge accepts up to 8 MiB, 5 million pixels and 4096 per side. New uploads are already resized to 1600. Unsupported legacy files stay untouched and return an empty 404. Exercise genuine hosted JWTs, private downloads, worker memory, CPU under concurrent load, and the WASM package in a non-production target before approval. An active report available to members does not authorize unrelated sightings. No hosted accounts or notification sends are part of local verification.

References [managed secrets](https://supabase.com/docs/guides/functions/secrets), [image processing](https://supabase.com/docs/guides/functions/examples/image-manipulation), [worker limits](https://supabase.com/docs/guides/functions/limits) and [Storage access control](https://supabase.com/docs/guides/storage/security/access-control).
