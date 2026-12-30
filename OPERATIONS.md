# Beacon Operations • release review

Separate /operations entry. No consumer store, push listeners, public analytics or automatic grant. Separate in-memory password session with an existing verified TOTP factor. Reload requires sign-in again. Test hosted Auth session visibility and MFA before provisioning. No factor enrolment, invitation delivery or recovery in this draft.

## Data contract

One audited database snapshot per read. SAST display. Manual refresh, foreground return and every 60 seconds while visible. Locked at five minutes. Revocation blocks future reads. Already rendered totals may remain until the next check. Screenshots are confidential.

- Account grain is one non-anonymous, non-deleted auth user including staff and providers. Confirmed means confirmed email. Recent is last sign-in within 30 days, not recurring use or daily activity. Four adjacent seven-day cohorts use account creation and current roles. They cover 28 days, exclude since-deleted accounts and can overlap across roles. They cannot date adoption.
- Owner means a nonempty care book. Pet grain is one current JSON profile. Only dog, cat and other/unknown counts leave SQL. Business means a provider profile. A verified business has an active listing binding and matching approved name. Profile sector and listing category are separate. Historical first pet and business profile timestamps are absent.
- Connections count unrevoked links, including multiple pets. Distinct participants count each side once. Recent links are surviving links created in 30 days. Logging counts businesses writing visit logs on open links in 30 days by logged timestamp. Confirmed visits count noncancelled owner confirmations from activity, separate from staff logs. Opt-in is a preference. Reports count current statuses, never a causal impact estimate.
- Location is for public listings only. Join current verification IDs to the bundled OSM directory by exact ID. Deduplicate, excluding parks. Hubs are approximate 35 km catchments, not administrative boundaries. Outside and unknown are separate. No customer geography, profile towns, report coordinates or digest settings are used. No small private cells are released. The public export uses only public national directory counts. No time deltas, customer or private verification metrics appear in that artifact. Review before sharing.

## Decisions and limits

Investigate weak pet setup in matured signup cohorts before increasing acquisition spend. Where listing supply is high but verified coverage is low, check listing quality first. Verify actual opt-in, repeated confirmed visits and consented local demand before considering rewards. No readiness score.

This first version scans current rows including JSON pet arrays. The directory is loaded once per mounted comparison. Public listing IDs scale with verified listings. No per-business calls. Measure p95, read audit growth and plans with representative volumes before increasing access. Consider private hourly cohort and species aggregates with reconciliation if warranted. Always check membership on each request.

## Security and release

Run scripts/insights-db.cjs with PGlite, Jest, then scripts/insights-browser.cjs with Playwright and local Chrome against a local build at port 3050 configured only for https://pilot.invalid and a dummy publishable key. Browser responses are synthetic. Database fixtures simulate JWT, session and factor fields. Neither test verifies hosted sign-in.

Apply supabase/ops/insights.sql after client_directory.sql. Keep beacon_pilot unexposed. Verify RLS, denied anonymous access and no direct grants. No bootstrap. Only after separate approval, independently verify the named owner's identity, MFA and email before an operator assigns one owner seat bound to account ID and SHA-256 of lowercase confirmed email. No role inherited from moderators. Invitations require an existing confirmed account, use a fragment with a hashed single-use random token, and expire after 24 hours. Keep links private. Use internal references without personal details. Revoke expired seats to reissue. Recheck grants on owner rotation. Audit holds actor, time, action and grant reference for successful actions. Decide retention before activation. Suspend by revoking authenticated EXECUTE on public.insights and beacon_pilot.insights (text,text,text), verify denial and revert app without dropping data.
