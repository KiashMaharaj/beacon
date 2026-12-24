# Beacon release review

Do not publish on the map approval alone. This work is staged on top of draft PR #6. No live accounts, messages, migrations, provider changes or releases in this review.

- [x] Map PR #6, head 5ecfda9. Vercel preview passed. Keep as a separate release decision.
- [x] 0019 delivery gates. Local PostgreSQL replay with synthetic roles and full SQL chain. Trusted token lookup only. Both webhook functions require the shared secret, public INSERT envelope and a fresh, unclaimed row. Five attempts per actor per topic per hour. At-most-once means delivery failures need operator review.
- [ ] 0020 community privacy, storage and sharing.
- [ ] Isolated browser and responsive checks, Home and More.
- [ ] Hosted account, recovery, cross-device exchange, push and deletion tests with separately authorised test accounts.
- [ ] Production review and approval.

For 0019 first verify the deployment has a nonblank WEBHOOK_SECRET configured in each Edge Function and the corresponding database webhook header. Do not put secrets in a migration, branch or browser. Check that webhooks are Supabase insert envelopes on profiles, matches and pet_reports. Apply 0019 transactionally, deploy notify-nearby and send-welcome together with _shared, and validate using a test project with mail and FCM transports intercepted. If delivery fails, disable webhooks and retain restrictive grants. Never revert to public token access. Review prior public access and any incident obligations separately.
