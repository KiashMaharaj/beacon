# Beacon release review

Do not publish on the map approval alone. This work is staged on top of draft PR #6. No live accounts, messages, migrations, provider changes or releases in this review.

- [x] Map PR #6, head 5ecfda9. Vercel preview passed. Keep as a separate release decision.
- [x] 0019 delivery gates. Local PostgreSQL replay with synthetic roles and full SQL chain. Trusted token lookup only. Both webhook functions require the shared secret, public INSERT envelope and a fresh, unclaimed row. Five attempts per actor per topic per hour. At-most-once means delivery failures need operator review.
- [x] 0020 local community privacy, storage and sharing checks. Hosted checks remain below.
- [x] Isolated browser and responsive checks, Home and More.
- [ ] Hosted account, recovery, cross-device exchange, push and deletion tests with separately authorised test accounts.
- [ ] Production review and approval.

For 0019 first verify the deployment has a nonblank WEBHOOK_SECRET configured in each Edge Function and the corresponding database webhook header. Do not put secrets in a migration, branch or browser. Check that webhooks are Supabase insert envelopes on profiles, matches and pet_reports. Apply 0019 transactionally, deploy notify-nearby and send-welcome together with _shared, and validate using a test project with mail and FCM transports intercepted. If delivery fails, disable webhooks and retain restrictive grants. Never revert to public token access. Review prior public access and any incident obligations separately.

## 0020 review gates

- [x] Local full-chain tests for direct/private row boundaries, guest and member projections, contact consent, reunion and publication exclusion. Run scripts/privacy-db.cjs with PGlite and scripts/delivery-test.mjs with Node 24.
- [ ] In a separate staging project verify server-only SUPABASE_SERVICE_ROLE_KEY availability for the authenticated photo handler. Never expose it to the browser. Validate private JPEG upload/download, legacy file names, resizing, deletion and CDN invalidation with test data. Existing cached public objects may remain available until purged. Private orphan cleanup after single report removal still needs a retention job.
- [ ] Apply 0019 before 0020. Pause community traffic during cutover, apply 0020 transactionally and release compatible web code and delete-account. Check anonymous exact-ID projection, member and admin access and publication membership. If unhealthy keep privacy restrictions, disable affected routes and fix forward. No hosted changes yet.
- [ ] Review member free-text disclosures, contact scraping controls and retention before real use. The feed loads 25 reports per page and at most 250 related sightings. Matching and statistics are limited to loaded reports. No realtime broadcasts.

## Owner Home and More
- [x] Compare 320, 360, 390, 1366 light and dark with fictional profiles. Check no horizontal overflow, keyboard focus, reduced motion, one pet, multiple pets, long name, overdue, provider tag, blank and error states. 56 captures saved privately.
- [x] Fictional browser flows in both themes, including visitor report to sign-in, offline tile retry, denied location, household selection, collapsed later dates, Lost Mode, Discover, provider request and visit settings.
- [ ] Physical phone, screen reader and real identity verification are outstanding. Browser transport and login were simulated locally. Do not infer hosted readiness.

## QA handoff
- [x] The same synthetic database factory now runs migrations 0001 through 0020 for the browser, provider exchange and privacy tests. Test roles include guest, unrelated member, report author, sighting author, provider, moderator and service. The browser only talks to localhost and intercepted fixtures.
- [x] Check consent, revoked and expired requests, private storage listing, moderator boundaries, pagination, duplicate delivery, throttle, invalid matching writes and publication removal. Test authenticated photo processing with fake transport and genuine image decoding, including rejection of wrong-owner paths and EXIF removal.
- [x] Browser guest link to sign-in, report sighting, author review, reunion and link closure. Offline and rate-limited map fallback, denied location and retry.
- [ ] Staging signoff for hosted storage, auth and push, monitoring of provider limits, accessibility review with assistive technology, and separate approval for production remain required before calling this pilot-ready.
