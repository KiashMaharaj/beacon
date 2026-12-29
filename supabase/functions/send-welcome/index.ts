import { welcome } from "./template.ts";
import { claim } from "../_shared/claim.ts";
// Beacon - send-welcome Edge Function (Deno).
//
// Triggered by a Supabase Database Webhook on INSERT into public.profiles
// (a profile row is created for every new user - email and Google alike, via the
// handle_new_user trigger). Sends a warm, on-brand welcome email through Resend.
//
// Secrets to set:
//   RESEND_API_KEY   a Resend API key (Resend dashboard -> API Keys)
//   MAIL_FROM        optional, e.g. "Beacon <no-reply@usebeacon.co.za>"
//   APP_URL          optional, e.g. https://www.usebeacon.co.za
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected automatically.
//
// deno-lint-ignore-file no-explicit-any

const APP_URL = Deno.env.get("APP_URL") ?? "https://www.usebeacon.co.za";
const MAIL_FROM = Deno.env.get("MAIL_FROM") ??
  "Beacon <no-reply@usebeacon.co.za>";
const REPLY_TO = Deno.env.get("MAIL_REPLY_TO") ?? "support@usebeacon.co.za";

Deno.serve(async (req: Request) => {
  const record = await claim(req, ["profiles"]);
  if (record instanceof Response) return record;
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    });

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const resendKey = Deno.env.get("RESEND_API_KEY");
  if (!resendKey) return json({ error: "RESEND_API_KEY not set" }, 500);

  // The profile row has the name; the email lives on the auth user.
  const userRes = await fetch(
    `${supabaseUrl}/auth/v1/admin/users/${record.id}`,
    {
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` },
    },
  );
  const user = await userRes.json().catch(() => null);
  const email = user?.email as string | undefined;
  if (!email) return json({ skipped: "no email for user" });

  // Profile creation can precede verification and provider setup.
  // Only use the closed copy selector from the fetched auth user.
  if (
    !userRes.ok || user?.id !== record.id || user.is_anonymous ||
    user.deleted_at
  ) {
    return json({ skipped: "unavailable user" });
  }
  const message = welcome(
    user.user_metadata?.welcome_journey,
    Boolean(user.email_confirmed_at),
    APP_URL,
  );

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${resendKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: MAIL_FROM,
      to: [email],
      reply_to: REPLY_TO,
      ...message,
    }),
  });

  if (!res.ok) {
    console.warn(`[send-welcome] Resend failed status=${res.status}`);
    return json({ sent: false, status: res.status }, 502);
  }
  return json({ sent: true });
});
