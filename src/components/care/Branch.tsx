"use client";
import { useEffect, useState } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import { normal, type Venue } from "@/lib/discovery";
type Request = {
  id?: string;
  branch?: string;
  state?: string;
  proof?: string;
  submitted?: string;
  decided?: string;
};
export function BranchPicker({ select }: { select: (x: Venue) => void }) {
  const [rows, set] = useState<Venue[]>([]),
    [q, query] = useState(""),
    [failed, error] = useState(false),
    [retry, again] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    error(false);
    fetch("/places.json", { signal: c.signal })
      .then((r) => r.json())
      .then((v: Venue[]) =>
        set(v.filter((a) => !["Parks", "Dog parks"].includes(a[4]))),
      )
      .catch(() => {
        if (!c.signal.aborted) error(true);
      });
    return () => c.abort();
  }, [retry]);
  const term = normal(q);
  const matches =
    term.length < 3
      ? []
      : rows
          .filter((v) =>
            term
              .split(" ")
              .every((t) => normal(v[1] + " " + v[5] + " " + v[4]).includes(t)),
          )
          .slice(0, 8);
  return (
    <div className="space-y-2">
      <label className="block font-bold">
        Find your branch in South Africa
        <input
          type="search"
          className="block w-full rounded-xl border border-current/30 bg-transparent p-3"
          value={q}
          onChange={(e) => query(e.target.value)}
          placeholder="Name, area or category"
          maxLength={70}
        />
      </label>
      {failed ? (
        <button type="button" onClick={() => again(retry + 1)}>
          Directory unavailable · Retry
        </button>
      ) : (
        <p role="status">
          {!rows.length
            ? "Loading…"
            : term.length < 3
              ? "Type at least three characters."
              : matches.length
                ? "Select the exact branch."
                : "Not listed? Enter your business manually. Directory coverage is incomplete."}
        </p>
      )}
      {matches.map((v) => (
        <button
          type="button"
          className="block min-h-12 w-full border-b border-current/15 py-2 text-left"
          key={v[0]}
          onClick={() => {
            select(v);
            query("");
          }}
        >
          <b>{v[1]}</b>
          <span className="block text-sm">
            {v[4]} · {v[5] || "Area unavailable"}
          </span>
        </button>
      ))}
    </div>
  );
}
export function BranchApplication({ verified }: { verified?: string }) {
  const [current, set] = useState<Request>(),
    [choice, choose] = useState<Venue>(),
    [busy, wait] = useState(false),
    [failed, error] = useState(false);
  async function send(op: string, item = "") {
    wait(true);
    error(false);
    try {
      const r = await getBrowserClient()?.rpc("branch_review", { op, item });
      if (!r?.data || r.error) throw Error();
      set(r.data as Request);
      choose(undefined);
    } catch {
      error(true);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void send("mine");
  }, []);
  const pending = current?.state === "Pending";
  return (
    <div className="space-y-3">
      <b>Branch verification</b>
      {busy && <p role="status">Checking…</p>}
      {failed && (
        <p role="alert">
          Unable to complete review request. Check your role and branch.{" "}
          <button
            className="underline"
            type="button"
            onClick={() => send("mine")}
          >
            Reload status
          </button>
        </p>
      )}
      {verified ? (
        <p>Verified Beacon listing · {verified}</p>
      ) : pending ? (
        <>
          <p>Review pending · {current.branch}</p>
          <p>
            Keep this branch code private. Give it only to Beacon during an
            independent check through your published business contact.
          </p>
          <strong className="block font-mono text-xl">{current.proof}</strong>
          <p>Requests expire after 14 days. Withdraw to reapply.</p>
          <button
            className="min-h-11 underline"
            disabled={busy}
            type="button"
            onClick={() => send("withdraw", current.id)}
          >
            Withdraw request
          </button>
        </>
      ) : (
        current && (
          <>
            {current.state && (
              <p>Last review · {current.state}. Verification is not active.</p>
            )}
            {current.state !== "Revoked" && current.state !== "Approved" ? (
              <>
                <BranchPicker select={choose} />
                {choice && (
                  <div className="space-y-2">
                    <p>
                      <b>{choice[1]}</b> · {choice[4]} · {choice[5]}
                    </p>
                    <p>
                      Request review only for a branch you own or manage. Beacon
                      will see your business name, town and category. No Google
                      link or directory match proves ownership.
                    </p>
                    <button
                      className="min-h-11 font-bold underline"
                      type="button"
                      disabled={busy}
                      onClick={() => send("apply", choice[0])}
                    >
                      Request independent review
                    </button>
                  </div>
                )}
              </>
            ) : (
              <p>
                Contact Beacon to review an expired or withdrawn verification.
              </p>
            )}
          </>
        )
      )}
    </div>
  );
}
