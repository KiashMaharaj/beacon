# Account settings candidate

Stacked on #20. Staging only. No paid plan is active or purchasable. Keep #15's privacy controls, route allowlist, profile feed errors, dependency updates and local privacy harness during integration. No dependency on public report photos or bucket URLs.

## Fictional demo

1. From the homepage, choose the business path, sign up through shared auth and complete a workspace. Open Business settings to review the founding end date and save or decline draft plan interest. Enter a direct public Maps place link. Opening Google requires an explicit click. Disconnect the link. It never claims the listing or changes directory verification.
2. From the owner path open More → Private profile photo. Use a small fictional PNG or JPEG, reload, then replace or remove it. Initials are the fallback. The owner picture is independent of pets and is excluded from reports, packs, provider screens and all public metadata.
3. In the isolated fixture, move a trial past its end. New requests and service reminders pause. Existing permissions remain governed by their own expiry, consent and unlink rules. A business user can still use their free personal account.

## Data and controls

* The private account RPC accepts no owner ID. Authentication, confirmed email and the account primary key determine access. Both private tables have RLS enabled with no direct client grants. The security-definer implementation pins its search path. The public wrapper is invoker-only for authenticated callers. No credential is sent to a new service.
* The browser decodes JPEG/PNG up to 4 MiB, checks dimensions and centre-crops to 128 square. Only raw RGB pixels leave the browser. The server accepts a fixed 49,152-byte payload, at most five saves per rolling day. No original file, embedded metadata, SVG or image URL is served. Replacement and removal detach the previous row. No historical bytes are purged. Decide retention and storage budgets before general release.
* Direct HTTPS www.google.com/maps/place/ paths and numeric Maps CID links are supported. Tracking queries, redirectors, shortened links and arbitrary hosts are rejected. No outgoing fetch, Google API or OAuth. This link is a workspace shortcut, not a public endorsement.
* A new provider starts a 2,160-hour trial on profile creation. Existing workspaces initialise on first plan access, role change, new invitation or reminder after installation. No historical backfill. The existing model has one account per workspace. Both initial and current Owner or Manager status are required for settings updates. There is no shared staff administration.
* The server gates new invitations and new connection reminder dates. Existing workflows including consent withdrawal, time-limited share review and request nudges remain available. Starter (R300/month) and Pro (R500/month) are hypotheses only. Preferences do not change entitlements or send anything. No automatic conversion, payment details, paid activation or merchant setup.

## Staged operations

Only after separate approval, test the final provider_workspace.sql, provider_connections.sql and then supabase/ops/account_settings.sql in that order on the isolated target. Wrap the last script in one transaction. It creates empty private tables, functions and three triggers, with no existing row updates. Verify all grants and role boundaries before a hosted rollout. Never rerun initial setup over existing tables.

Before commit, roll back the transaction on any error. After commit, restore the previous frontend and revoke authenticated execute on both public.account_setting(text,text) and beacon_pilot.account_setting(text,text) in a transaction to disable account changes. Keep private tables, trial guards and consent checks intact. Regrant only after verification. No destructive undo script.

Run scripts/account-db.cjs, workspace-db.cjs, connection-db.cjs, pilot-db.cjs and pilot-browser.cjs with the fictional PGlite and Playwright setup in CONNECTIONS.md. The workspace suite rehearses SQL rollback. Hosted auth, private delivery on a real device and billing are outside this demo.
