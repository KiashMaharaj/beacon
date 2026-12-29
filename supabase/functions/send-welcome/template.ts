// Only fixed editorial content is rendered. No names, arbitrary URLs or profile data.
const copy = {
  owner: {
    subject: "Welcome to Beacon · Your pet’s first profile",
    label: "For pet owners",
    title: "One home for your pet’s story",
    lead:
      "Start with a name and species. As your pet grows, add a favourite photo, a birthday or the little things that make them yours.",
    steps: [
      [
        "Plan everyday care",
        "Log a visit or add a reminder for the next one. Keep milestones and records together.",
      ],
      [
        "Find care nearby",
        "Explore clinics and groomers in Discover. You choose whether to connect or share records.",
      ],
      [
        "Look out for one another",
        "Community brings lost and found reports together. If your pet goes missing, start Lost Mode from their profile.",
      ],
    ],
    action: "Set up my pet’s ID",
    path: "/care",
  },
  business: {
    subject: "Welcome to Beacon for Businesses · Set up your workspace",
    label: "For businesses",
    title: "Start with one client and their pet",
    lead:
      "Set up your business profile, then invite a client you already know. You can start with a private request before your business is listed.",
    steps: [
      [
        "Ask for what you need",
        "Choose a checklist and send the private invitation link directly to your client.",
      ],
      [
        "Review shared records",
        "Your client chooses what to share. Check the expiry date and flag anything missing before a visit.",
      ],
      [
        "Keep in touch",
        "After business verification, owners can link their pets and opt in to service reminders. Follow up with their permission.",
      ],
    ],
    action: "Set up my workspace",
    path: "/business",
  },
  neutral: {
    subject: "Welcome to Beacon",
    label: "Getting started",
    title: "Find your place in pet care",
    lead:
      "Beacon brings pet owners, local businesses and neighbours together. Choose where to start and switch later in More.",
    steps: [
      [
        "At home",
        "Keep a pet’s story, care dates and favourite moments in one profile.",
      ],
      [
        "At work",
        "Set up a business workspace to invite clients and review what they choose to share.",
      ],
      [
        "In your community",
        "Discover local places and look out for lost pets. If you received a private invitation, reopen it after signing in.",
      ],
    ],
    action: "Open Beacon",
    path: "/",
  },
};
const escape = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");

export function welcome(journey: unknown, confirmed: boolean, origin: string) {
  const c =
    copy[journey === "business" || journey === "owner" ? journey : "neutral"];
  // Avoid turning a misconfigured base URL into a token-bearing link or redirect.
  const root = origin.replace(/\/$/, "");
  if (
    ![
      "https://www.usebeacon.co.za",
      "https://usebeacon.co.za",
      "https://app.invalid",
    ].includes(root)
  ) {
    throw Error("Unexpected Beacon origin");
  }
  const url =
    (root === "https://usebeacon.co.za"
      ? "https://www.usebeacon.co.za"
      : root) + c.path;
  const note = confirmed
    ? ""
    : "First, confirm your email using the separate verification message. Then open Beacon.";
  const footer =
    "This account message was sent because someone signed up for Beacon. If you didn’t sign up, you can ignore this message.";
  const text = [
    "Beacon · " + c.label,
    c.title,
    c.lead,
    ...c.steps.map(([title, body]) => title + "\n" + body),
    note,
    c.action + "\n" + url,
    footer,
  ].filter(Boolean).join("\n\n");
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(c.subject)}</title></head>
<body style="margin:0;background:#f6f4ed;color:#183d35;font:16px/1.5 Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#f6f4ed"><tr><td align="center" style="padding:20px 10px">
<!--[if mso]><table role="presentation" width="540"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="max-width:540px;border-radius:18px;text-align:left">
<tr><td bgcolor="#134b40" style="padding:18px 22px;border-radius:18px 18px 0 0;color:#ffffff;font:bold 20px Arial,sans-serif">Beacon <span style="font-size:14px;color:#d8f2e6"> &nbsp; / &nbsp; ${
    escape(c.label)
  }</span></td></tr>
<tr><td style="padding:22px;color:#183d35;font:16px/24px Arial,sans-serif">
<h1 style="font-size:24px;line-height:30px;margin:0 0 12px">${
    escape(c.title)
  }</h1>
<p style="margin:0 0 20px">${escape(c.lead)}</p>
${
    c.steps.map(([title, body]) =>
      `<p style="margin:0 0 16px"><strong>${escape(title)}</strong><br>${
        escape(body)
      }</p>`
    ).join("")
  }
${
    note
      ? `<p style="padding:12px;background:#edf6f1;margin:18px 0">${
        escape(note)
      }</p>`
      : ""
  }
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#134b40" style="border-radius:10px;mso-padding-alt:14px 18px"><a href="${
    escape(url)
  }" style="display:inline-block;padding:14px 18px;font:bold 16px/22px Arial,sans-serif;color:#ffffff;text-decoration:none">${
    escape(c.action)
  }</a></td></tr></table>
</td></tr><tr><td style="padding:16px 22px;border-top:1px solid #d4e2dc;font:14px/21px Arial,sans-serif;color:#4b625b">${
    escape(footer)
  }</td></tr>
</table><!--[if mso]></td></tr></table><![endif]-->
</td></tr></table></body></html>`;
  return { subject: c.subject, html, text };
}
