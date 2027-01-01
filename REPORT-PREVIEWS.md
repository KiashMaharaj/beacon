# Opt-in guest previews — staged only

Base 390d73f. The reporter saves a member report first. On the report, open **Public link preview → Review**. Where necessary, **Prepare preview** uses the existing signed-in 480px worker. Inspect the derivative, add a province and optional pet label, confirm and publish. Use Share to copy the usual report URL. Prior recipients can view a new publication too. Revoke from the same control. Saving edits withdraws it and requires a fresh review.

## Boundary

- A link is public during approval, not a secret invitation. There is no browse endpoint. Exact UUID required. Unknown, unapproved and withdrawn IDs all return null. Known links can be forwarded. Keep social metadata generic. Screenshots, downloads and already-rendered views cannot be recalled.
- Only the service-prepared JPEG is eligible. No upload bytes or URL input to either RPC. Bind approval to the active reporter, report revision, source object version and exact prepared bytes. No fallback to the original. A missing derivative blocks publication for a photo report. No photo is required when the report has none. Stripping metadata does not hide faces, text or collars. The reporter must visually check the photo and text.
- Session and current confirmed identity required for management. Public display name is separate from the report and limited to letters, spaces, hyphens and apostrophes. Province is an explicit choice. Never derive it from coordinates. Age is whole days since the report was created. Seven days from opt-in, with server-side checks on every read. POST responses request private no-store. Guest UI clears and rechecks after visibility changes. Existing open pages are not live subscriptions.
- No grants on private tables or storage. The only change to legacy access is tightening the report projection to confirmed members. No bulk consent, email, outreach, paid resource or worker change.

- Use province only. The current report has a free-form location label and coordinates. There is no curated report-municipality identifier. Never infer a suburb from a street address or coordinates. The display name and photograph require human review and could still identify people if misused.

## Request budget and evidence

- The only callable guest projection is guest_report_preview. The database checks the UUID before looking up a preview. Each valid UUID maps to one of 128 shared counters, with 60 reads per fixed UTC minute per counter including misses. No network identifiers are retained. This bounds successful lookups, not incoming requests. Multiple links can share a counter. Heavy traffic on one link can briefly affect other links. Window boundaries can allow adjacent bursts. This is not per-person throttling, DDoS protection, or a guarantee against scraping a known link. Owner review and withdrawal remain separate.
- Test project rehearsals 20270101090837 and 20270101091656. The first draft temporarily granted the projection while the consent table was empty. The second revoked that access. The release file omits the temporary grant entirely, with the same final permissions. Fresh-chain local tests use the release files.
- Isolated, synthetic SQL role checks covered non-consent, expiry, wrong account, stale approval, edit, closure/reopening, photo change and withdrawal. No synthetic identity or customer data is needed for deployment.
- On the isolated hosted REST gateway, a guest POST returned only days, jpg, kind, name, province and species. The generated JPEG matched byte-for-byte. Repeating the identical request after withdrawal returned null. Both responses had private, no-store and DYNAMIC cache status. With the test counter seeded at 59, the next two requests gave HTTP 200 and 429 with Retry-After 60. Direct unmetered access returned HTTP 401. This samples one gateway path. No claims about other caches, already-open pages, original image processing or production latency.
- Run node scripts/preview-db.cjs in the PGlite setup. Local Chromium using simulated auth/REST and PGlite covered mobile consent, disclosure, withdrawal and sign-in return. The hosted browser callback and external sharing clients were not tested.

## Controlled release only after separate approval

1. Review whether seven-day access for everyone holding the existing URL, previous recipients included, and the shared request budget are acceptable. Verify the previous private deployment, current grants, confirmed-user helper, report touch trigger, UTC worker stamp, member_report_cards and report_cards. Stop on drift.
2. Apply supabase/ops/report_previews.sql (SHA256 2c65deced503152a0c1bd3f0e686fff11ecc3c6896903583679c92711add2304) then supabase/ops/report_preview_budget.sql (SHA256 f617d5703680bbd97e2f87f67e63a5ecbc599fb8740e87b2adc34b73e1d0a7ec) in order, each transactional, before deploying the app. No backfill. Verify zero approvals, internal and legacy guest denials, no direct table grants, confirmed member reads, no management for guests and null on unknown UUIDs. Older clients may show a generic guest error until refreshed.
3. Promote the reviewed app. Check unavailable link and sign-in return with no actual report publication. Monitor 429s and unexpected guest errors. No worker, storage, email or authentication configuration changes.
4. Suspend new reads and publications in one transaction using the following statements. Preserve private storage, the legacy restrictions and the withdrawal trigger. Roll back the app if needed. Keep the owner controls available if possible. Do not resume before outstanding approvals expire or are withdrawn.

```sql
begin;
revoke execute on function public.guest_report_preview(uuid),
 public.read_report_preview(uuid),
 public.manage_report_preview(uuid,text,text,text,text,boolean)
 from public, anon, authenticated, service_role;
commit;
```
