# Community events release notes

Requires the Operations audit and access tables. Apply supabase/ops/community_events.sql once before promoting the app. Verify no ordinary account has table privileges, anonymous callers cannot execute either RPC, and only the MFA Operations owner can review other people's events. Do not activate submissions until a separately approved moderator is available.

The featured Padel Paws listing is curated separately. Confirm the event with the organiser before release. The supplied rescheduling artwork also contains prize messaging and a partially visible second contact, so this version uses text and the approved public entry number only. The card expires at 20:00 SAST on 23 January 2027. Changes to this card require an editorial build.

For community listings, authenticated members may submit the event name, public venue and town, and SAST start within the next year. Three submissions per rolling day. No outbound messages, private contacts or user-uploaded links. The reviewer must check public venue, dates, permissions and misleading content manually. Plain text filtering alone cannot guarantee safety. Only approved upcoming submissions appear to signed-in members. Cancel and submit a replacement for date changes. Decisions, author identifiers and prior submissions remain in the restricted schema. No purge job. Open views refresh at most a minute after a change under normal conditions, or on return to the tab. Recheck before leaving for an event.

Suspend by reverting to the earlier UI and revoking EXECUTE from authenticated on public.events(text,jsonb) and beacon_pilot.events(text,jsonb). Preserve the submission and audit tables. No launch email or sponsor communication is part of the release.
