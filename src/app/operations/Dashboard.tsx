"use client";
import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  supabaseUrl,
  supabaseAnonKey,
  isSupabaseConfigured,
} from "@/lib/config";
import { directory, group, publicReport, type Place } from "@/lib/coverage";
import type { Json } from "@/lib/database.types";
import dynamic from "next/dynamic";
import { QRCodeSVG } from "qrcode.react";
import Reviews from "./Reviews";
import s from "./ops.module.css";
const Studio = dynamic(() => import("./Studio"));
const Events = dynamic(() => import("../community/Events"));

type Snapshot = {
  owner: boolean;
  asOf: string;
  accounts: number;
  confirmed: number;
  recent: number;
  newAccounts: number;
  pets: number;
  owners: number;
  links: number;
  providers: number;
  verifiedBusinesses: number;
  confirmedVisits: number;
  opted: number;
  verified: string[];
  reports: number[];
  species: number[];
  connected: number[];
  logging: number;
  sectors: Record<string, number>;
  cohorts: number[][];
  team: { id: string; label: string; state: string }[];
};
const num = (n: number) => n.toLocaleString("en-ZA");
function Coverage({ ids, date }: { ids: string[]; date: string }) {
  const [places, set] = useState<Place[]>(),
    [failed, fail] = useState(false),
    [retry, bump] = useState(0);
  const [sector, filter] = useState(""),
    [region, focus] = useState("");
  useEffect(() => {
    const c = new AbortController();
    fail(false);
    fetch("/places.json", { signal: c.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((v) => {
        if (!Array.isArray(v)) throw Error();
        set(v);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [retry]);
  const all = useMemo(() => directory(places || [], ids), [places, ids]);
  if (failed)
    return <button onClick={() => bump(retry + 1)}>Retry directory</button>;
  if (!places) return <p role="status">Preparing coverage…</p>;
  if (!all.length) return <p>No business listings in this snapshot.</p>;
  function chart(rows: ReturnType<typeof group>) {
    return (
      <table>
        <thead>
          <tr>
            <th>Market</th>
            <th>Listed</th>
            <th>Verified</th>
            <th>Other</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.name}>
              <th scope="row">
                {x.name}
                <span
                  className={s.bar}
                  style={{ width: (100 * x.total) / rows[0].total + "%" }}
                >
                  <i style={{ width: (100 * x.verified) / x.total + "%" }} />
                </span>
              </th>
              <td>{num(x.total)}</td>
              <td>{num(x.verified)}</td>
              <td>{num(x.total - x.verified)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  const report = publicReport(all, date),
    verified = all.filter((x) => x.verified).length;
  return (
    <>
      <div className={s.heading}>
        <h2>Network coverage</h2>
        <span>
          {num(verified)} of {num(all.length)} places verified
        </span>
      </div>
      <p>
        Bars compare listing counts. Green shows the verified share. Other
        listings have no current verification and may include pending claims.
      </p>
      <div className={s.split}>
        <article>
          <h3>Regional reach</h3>
          <label>
            Business category
            <select value={sector} onChange={(e) => filter(e.target.value)}>
              <option value="">All categories</option>
              {group(all, "sector").map((x) => (
                <option key={x.name}>{x.name}</option>
              ))}
            </select>
          </label>
          {chart(
            group(
              all.filter((p) => !sector || p.sector === sector),
              "region",
            ),
          )}
        </article>
        <div>
          <article>
            <h3>Provider mix</h3>
            <label>
              Service area
              <select value={region} onChange={(e) => focus(e.target.value)}>
                <option value="">South Africa</option>
                {group(all, "region").map((x) => (
                  <option key={x.name}>{x.name}</option>
                ))}
              </select>
            </label>
            {chart(
              group(
                all.filter((p) => !region || p.region === region),
                "sector",
              ),
            )}
          </article>
          <article>
            <h3>Customer density · unavailable</h3>
            <p>
              Beacon has no consented customer regions for analytics. Provider
              locations cannot tell us where owners live.
            </p>
          </article>
        </div>
      </div>
      <p>
        Nearest of 11 city centres within approximately 35 km. Outside hubs
        covers remaining locations. Parks excluded. December 2026 directory,{" "}
        <a href="/places-credits.txt">© OpenStreetMap contributors</a>.{" "}
        {ids.length - verified} verified IDs outside this directory.
      </p>
      <details>
        <summary>Public report preview</summary>
        <p>
          National public listing counts only. Filters and internal activity are
          excluded. Nothing is sent.
        </p>
        <pre>{report}</pre>
        <a
          download="Beacon-coverage.txt"
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(report)}
        >
          Download summary
        </a>
      </details>
    </>
  );
}
function Summary({ d }: { d: Snapshot }) {
  const date = new Date(d.asOf).toLocaleDateString("en-ZA", {
    timeZone: "Africa/Johannesburg",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return (
    <>
      <div className={s.heading}>
        <h1>Network overview</h1>
        <span>
          {date} ·{" "}
          {new Date(d.asOf).toLocaleTimeString("en-ZA", {
            timeZone: "Africa/Johannesburg",
          })}{" "}
          SAST
        </span>
      </div>
      <div className={s.grid}>
        {(
          [
            [
              "Accounts",
              d.accounts,
              num(d.confirmed) +
                " confirmed · " +
                num(d.newAccounts) +
                " new in 30 days",
            ],
            ["Recent sign-ins", d.recent, "Accounts signed in within 30 days"],
            ["Pet profiles", d.pets, "Saved in owner care records"],
            [
              "Verified businesses",
              d.verifiedBusinesses,
              "Of " + num(d.providers) + " business profiles",
            ],
            ["Pet connections", d.links, "Links still open across providers"],
            [
              "Reunited reports",
              d.reports[2],
              num(d.reports[0]) +
                " missing · " +
                num(d.reports[1]) +
                " found still open",
            ],
          ] as const
        ).map(([title, value, note]) => (
          <article key={title}>
            <b>{title}</b>
            <strong>{num(value)}</strong>
            <small>{note}</small>
          </article>
        ))}
      </div>
      <div className={s.split}>
        <article>
          <h3>Account acquisition</h3>
          <p>
            Rolling weeks · current profiles of new accounts. One account may
            use both roles.
          </p>
          <table>
            <thead>
              <tr>
                <th>Days ago</th>
                <th>New</th>
                <th>Owners</th>
                <th>Business</th>
              </tr>
            </thead>
            <tbody>
              {d.cohorts.map(([i, n, o, b]) => (
                <tr key={i}>
                  <th scope="row">
                    {i * 7}–{i * 7 + 6}
                    <span
                      className={s.bar}
                      style={{
                        width:
                          (100 * n) /
                            Math.max(1, ...d.cohorts.map((a) => a[1])) +
                          "%",
                      }}
                    />
                  </th>
                  <td>{n}</td>
                  <td>{o}</td>
                  <td>{b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </article>
        <article>
          <h3>Participation</h3>
          <p>
            <b>{d.owners} owners with pets</b> · {d.species[0]} dogs,{" "}
            {d.species[1]} cats, {d.species[2]} other or unknown.
          </p>
          <p>
            {d.connected[0]} owners and {d.connected[1]} providers have open
            links. {d.connected[2]} current links began in the past 30 days.{" "}
            {d.logging} providers logged visits on open links in that window.
          </p>
          <b>Registered businesses</b>
          <p>
            {Object.entries(d.sectors)
              .map(([k, n]) => k + " " + n)
              .join(" · ") || "No business profiles yet"}
          </p>
        </article>
      </div>
      <Coverage ids={d.verified} date={date} />
      <article>
        <h3>Loyalty pilot · insufficient data</h3>
        <p>
          {d.opted} business profiles opted in · {d.confirmedVisits} confirmed,
          uncancelled visits nationally. Staff logs are excluded. Local repeat
          demand is unknown. Rewards remain inactive.
        </p>
      </article>
      <details>
        <summary>How to read these figures</summary>
        <p>
          Accounts include all roles except deleted and anonymous users. Sign-in
          recency is a proxy for activity. Pet and connection counts may include
          multiple pets per household. Verification matches a current listing
          and approved business name. Report totals count reports by current
          status, not unique pets or proven outcomes.
        </p>
      </details>
    </>
  );
}
// Preserve only the PKCE verifier across redirects. Each page gets an isolated
// broadcast channel. Sessions and MFA setup material never go into Web Storage.
function staffClient() {
  const memory = new Map<string, string>();
  const storageKey = "beacon-operations-" + crypto.randomUUID();
  const slot = (k: string) => "beacon.staff.pkce" + k.slice(storageKey.length);
  const storage = {
    getItem: (k: string) =>
      k.endsWith("-code-verifier")
        ? sessionStorage.getItem(slot(k))
        : (memory.get(k) ?? null),
    setItem(k: string, v: string) {
      if (k.endsWith("-code-verifier")) sessionStorage.setItem(slot(k), v);
      else memory.set(k, v);
    },
    removeItem(k: string) {
      if (k.endsWith("-code-verifier")) sessionStorage.removeItem(slot(k));
      else memory.delete(k);
    },
  };
  return createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      flowType: "pkce",
      storageKey,
      storage,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
export default function Dashboard() {
  const [open, toggle] = useState(false);
  const [client] = useState(() =>
    typeof window !== "undefined" && isSupabaseConfigured
      ? staffClient()
      : null,
  );
  const [studio, setStudio] = useState(false);
  const [moderate, setModerate] = useState(false);
  const eventCall = useCallback(
    async (op: string, args: Json) => {
      const r = await client?.rpc("events", { op, args });
      return r?.error ? null : r?.data;
    },
    [client],
  );
  const review = useCallback(
    async (op: string, item: string, code: string) => {
      if (!client) throw Error();
      const { data, error } = await client.rpc("branch_review", {
        op,
        item,
        code,
      });
      if (error) throw Error();
      return data;
    },
    [client],
  );
  const [phase, set] = useState("login"),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [data, show] = useState<Snapshot>(),
    [link, give] = useState(""),
    [ref, confirm] = useState("");
  const [setup, seed] = useState<{ uri: string; secret: string }>();
  const [account, identify] = useState("");
  const [invited, isInvite] = useState(false);
  const token = useRef(""),
    factor = useRef(""),
    generation = useRef(0);
  useEffect(() => {
    if (/^#[a-f0-9-]{36}$/.test(location.hash)) {
      token.current = location.hash.slice(1);
      isInvite(true);
      history.replaceState(null, "", location.pathname);
    }
    function hide() {
      generation.current++;
      seed(undefined);
      show(undefined);
      give("");
    }
    window.addEventListener("pagehide", hide);
    const timer =
      phase !== "login"
        ? setTimeout(() => {
            hide();
            location.replace("/operations");
          }, 300000)
        : undefined;
    return () => {
      window.removeEventListener("pagehide", hide);
      clearTimeout(timer);
    };
  }, [phase]);
  const rpc = useCallback(
    async (op: string, arg = "", tag = "") => {
      if (!client) throw Error();
      const { data, error } = await client.rpc("insights", { op, arg, tag });
      if (error) throw Error();
      return data;
    },
    [client],
  );
  const read = useCallback(async () => {
    const g = ++generation.current;
    try {
      const d = await rpc("read");
      if (g !== generation.current) return;
      if (!d) {
        show(undefined);
        give("");
        set("denied");
        return;
      }
      show(d);
      set("desk");
      say("");
    } catch {
      if (g === generation.current) {
        show(undefined);
        give("");
        say("Snapshot unavailable. Refresh to retry.");
      }
    }
  }, [rpc]);
  const loaded = !!data;
  useEffect(() => {
    if (!loaded || busy) return;
    let active = false;
    async function update() {
      if (active || document.hidden) return;
      active = true;
      await read();
      active = false;
    }
    const poll = setInterval(update, 60000);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(poll);
      document.removeEventListener("visibilitychange", update);
    };
  }, [loaded, busy, read]);
  async function run(job: () => Promise<void>) {
    if (busy) return;
    generation.current++;
    wait(true);
    say("");
    try {
      await job();
    } catch {
      say(
        "Could not complete this action. Check your access and connection, then try again.",
      );
    } finally {
      wait(false);
    }
  }
  async function login(f: FormData) {
    if (!client) throw Error();
    const { error } = await client.auth.signInWithPassword({
      email: String(f.get("email")).trim(),
      password: String(f.get("password")),
    });
    if (error) {
      say("Sign-in failed. Check your details.");
      return;
    }
    await factorsForUser();
  }
  async function factorsForUser() {
    if (!client) throw Error();
    const factors = await client.auth.mfa.listFactors();
    if (factors.error) throw Error();
    factor.current = factors.data?.totp[0]?.id || "";
    if (factor.current) {
      set("code");
      return;
    }
    const user = await client.auth.getUser();
    if (!user.data.user?.email_confirmed_at || !user.data.user.email)
      throw Error();
    identify(user.data.user.email);
    set("setup");
  }
  async function enrol() {
    if (!client) throw Error();
    const r = await client.auth.mfa.enroll({
      factorType: "totp",
      issuer: "Beacon",
      friendlyName: "Beacon " + Date.now(),
    });
    if (r.error) throw Error();
    factor.current = r.data.id;
    seed(r.data.totp);
    set("code");
  }
  async function google() {
    if (!client) throw Error();
    const result = await client.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: location.origin + "/auth/callback",
        skipBrowserRedirect: true,
        queryParams: { prompt: "select_account" },
      },
    });
    if (result.error) throw Error();
    sessionStorage.setItem("beacon.staff.started", String(Date.now()));
    location.assign(result.data.url);
  }
  useEffect(() => {
    if (!client || !location.hash.startsWith("#staff=")) return;
    const code = new URLSearchParams(location.hash.slice(1)).get("staff");
    history.replaceState(null, "", "/operations");
    const started = Number(sessionStorage.getItem("beacon.staff.started"));
    sessionStorage.removeItem("beacon.staff.started");
    if (!code || !started || Date.now() - started > 300000) {
      say("Google sign-in expired or was cancelled. Please retry.");
      return;
    }
    void run(async () => {
      const r = await client.auth.exchangeCodeForSession(code);
      if (r.error) throw Error();
      await factorsForUser();
    });
    // Consume the callback once per page, including in Strict Mode.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);
  function clearSetup() {
    seed(undefined);
    identify("");
  }
  async function verify(f: FormData) {
    if (!client) throw Error();
    const { error } = await client.auth.mfa.challengeAndVerify({
      factorId: factor.current,
      code: String(f.get("code")).trim(),
    });
    if (error) {
      say("Check your authenticator code and try again.");
      return;
    }
    clearSetup();
    if (token.current) set("accept");
    else {
      set("desk");
      await read();
    }
  }
  const exit = () => {
    generation.current++;
    show(undefined);
    give("");
    location.replace("/operations");
  };
  return (
    <main className={s.root}>
      <header>
        <b>
          Beacon <span> / Operations</span>
        </b>
        {phase !== "login" && <button onClick={exit}>Lock workspace</button>}
      </header>
      <section aria-busy={busy}>
        {phase === "desk" ? (
          <>
            <div className={s.heading}>
              <b>
                {data
                  ? (data.owner ? "Owner" : "Analyst") + " · Internal use"
                  : "Private workspace"}
              </b>
              <button disabled={busy} onClick={() => run(read)}>
                Refresh
              </button>
            </div>
            {data && (
              <>
                {data.owner && (
                  <details onToggle={(e) => toggle(e.currentTarget.open)}>
                    <summary>Business verification</summary>
                    {open && <Reviews call={review} />}
                  </details>
                )}
                {data.owner && (
                  <details onToggle={(e) => setModerate(e.currentTarget.open)}>
                    <summary>Event moderation</summary>
                    {moderate && <Events review={eventCall} />}
                  </details>
                )}
                {data.owner && process.env.NEXT_PUBLIC_NEWSLETTER_DRAFTS === "1" && (
                  <details onToggle={(e) => setStudio(e.currentTarget.open)}>
                    <summary>Newsletter studio</summary>
                    {studio && <Studio call={async (op,args) => {
                      const result=await client?.rpc("newsletter",{op,args});
                      if (!result || result.error) throw Error();
                      return result.data;
                    }} />}
                  </details>
                )}
                <Summary d={data} />
                {data.owner && (
                  <details>
                    <summary>Staff access · {data.team.length}</summary>
                    <p>
                      Analysts can read national totals and directory coverage.
                      Use an existing confirmed account with an authenticator.
                      Share the single-use link privately. It expires after 24
                      hours.
                    </p>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        e.currentTarget.reset();
                        void run(async () => {
                          give("");
                          const t = await rpc(
                            "invite",
                            String(f.get("email")),
                            String(f.get("tag")),
                          );
                          if (!t) throw Error();
                          give(location.origin + "/operations#" + t);
                          await read();
                        });
                      }}
                    >
                      <label>
                        Staff account email
                        <input
                          type="email"
                          name="email"
                          autoComplete="off"
                          required
                        />
                      </label>
                      <label>
                        Internal staff reference
                        <input name="tag" maxLength={36} required />
                      </label>
                      <button disabled={busy}>Create analyst link</button>
                    </form>
                    {link && (
                      <label>
                        Private link · select to copy
                        <input
                          readOnly
                          value={link}
                          onFocus={(e) => e.target.select()}
                        />
                      </label>
                    )}
                    {data.team.map((x) => (
                      <div className={s.heading} key={x.id}>
                        <span>
                          {x.label} · {x.state}
                        </span>
                        <button
                          disabled={busy}
                          onClick={() => {
                            if (ref !== x.id) {
                              confirm(x.id);
                              return;
                            }
                            void run(async () => {
                              give("");
                              if (!(await rpc("revoke", x.id))) throw Error();
                              confirm("");
                              await read();
                            });
                          }}
                        >
                          {ref === x.id ? "Confirm revocation" : "Revoke"}
                        </button>
                      </div>
                    ))}
                  </details>
                )}
              </>
            )}
            <small>
              Updates every minute while visible. Snapshot locks after five
              minutes.
            </small>
          </>
        ) : (
          <article className={s.login}>
            <h1>
              {phase === "denied"
                ? "Access denied"
                : phase === "accept"
                  ? "Join as analyst"
                  : phase === "code"
                    ? "Verify sign-in"
                    : "Staff sign-in"}
            </h1>
            {phase === "setup" ? (
              <>
                <p>
                  Set up an authenticator for {account}. This changes your
                  Beacon account security. Staff access requires separate
                  approval.
                </p>
                <button disabled={busy} onClick={() => run(enrol)}>
                  Set up authenticator
                </button>
              </>
            ) : phase === "denied" ? (
              <p>
                Your authenticator is verified. This account needs a current
                staff grant. Contact the workspace owner.
              </p>
            ) : phase === "accept" ? (
              <>
                <p>
                  Accept read-only access to Beacon’s internal metrics on this
                  account?
                </p>
                <button
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (!(await rpc("accept", token.current))) {
                        set("denied");
                        return;
                      }
                      token.current = "";
                      set("desk");
                      await read();
                    })
                  }
                >
                  Accept analyst access
                </button>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  e.currentTarget.reset();
                  void run(() => (phase === "login" ? login(f) : verify(f)));
                }}
              >
                {phase === "login" ? (
                  <>
                    <p>
                      For authorised Beacon staff only. Use your individual
                      account and authenticator.
                    </p>
                    {!invited && (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => run(google)}
                        >
                          Continue with Google
                        </button>
                        <p>Or use your Beacon password</p>
                      </>
                    )}
                    <label>
                      Work email
                      <input
                        name="email"
                        type="email"
                        autoComplete="username"
                        required
                      />
                    </label>
                    <label>
                      Password
                      <input
                        type="password"
                        name="password"
                        autoComplete="current-password"
                        required
                      />
                    </label>
                  </>
                ) : (
                  <>
                    {setup && (
                      <div>
                        <p>
                          Scan in your authenticator app. Keep this QR and setup
                          key private.
                        </p>
                        <QRCodeSVG
                          value={setup.uri}
                          size={192}
                          marginSize={4}
                          title="Authenticator setup"
                        />
                        <details>
                          <summary>
                            Using this phone? Show manual setup key
                          </summary>
                          <code style={{ overflowWrap: "anywhere" }}>
                            {setup.secret}
                          </code>
                        </details>
                      </div>
                    )}
                    <label>
                      Six-digit authenticator code
                      <input
                        name="code"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        required
                      />
                    </label>
                  </>
                )}
                <button disabled={busy}>
                  {phase === "login" ? "Continue" : "Verify"}
                </button>
              </form>
            )}
          </article>
        )}
        {busy && <p role="status">Checking access…</p>}
        {msg && <p role="alert">{msg}</p>}
      </section>
    </main>
  );
}
