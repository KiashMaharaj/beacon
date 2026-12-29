# Signed welcome delivery

Use the paired cutover in RELEASE-CANDIDATE.md. Only the reviewed database sender signs a minimal profile insert. The function checks the signature and freshness before claiming a committed row through the service-only RPC. Never install a second webhook, forward a profile payload, or use the retired optional shared header. Use isolated sink transports for rehearsal. No live email is authorised by this change.

The event fires at profile creation. It can precede email confirmation. The separate Auth confirmation link remains the only verification action. The account email contains no private details, subscription or promotion. The marketing checkbox remains off by default. Do not resend to existing users.

The email signup form passes welcome_journey in editable Auth metadata. Only literal owner and business choose specific copy. Explore, invite, Google without a hint, and unknown values use the neutral message. The hint never grants privileges or verifies a business. Set APP_URL to https://www.usebeacon.co.za. Check other environments before deployment because unrecognised origins are rejected.

Run node scripts/welcome-preview.mjs with an optional local output directory. Run scripts/delivery-test.mjs with the existing isolated PGlite setup. Deploy send-welcome/index.ts, send-welcome/template.ts and the unchanged _shared/claim.ts together before promoting the matching app. Preserve the existing signed gateway configuration. No migration, trigger changes or resend. For rollback restore the previous function bundle and frontend without replaying claims.
