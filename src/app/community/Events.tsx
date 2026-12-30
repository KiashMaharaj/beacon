"use client";
import { useState, useEffect } from "react";
import { getBrowserClient } from "@/lib/supabase/client";
import type { Json } from "@/lib/database.types";
type Row = {
  id: string;
  title: string;
  venue: string;
  starts: string;
  state: string;
};
type Call = (op: string, args: Json) => Promise<unknown>;
async function member(op: string, args: Json) {
  const response = await getBrowserClient()?.rpc("events", { op, args });
  return response?.error ? null : response?.data;
}
const date = new Intl.DateTimeFormat("en-ZA", {
  timeZone: "Africa/Johannesburg",
  dateStyle: "medium",
  timeStyle: "short",
});
function Featured() {
  const [visible, set] = useState(false);
  useEffect(() => {
    const check = () =>
      set(Date.now() < Date.parse("2027-01-23T20:00:00+02:00"));
    check();
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, []);
  if (!visible) return null;
  return (
    <article className="rounded-2xl bg-harbor-900 p-5 text-white space-y-2">
      <p className="font-bold text-sm">
        Rescheduled · Saturday 23 January 2027
      </p>
      <h3 className="text-xl font-bold">Padel Paws charity tournament</h3>
      <p>15:00–20:00 SAST · Chiltern Park Padel Ace, Pitlochry Rd, Westville</p>
      <p>
        Beacon is sponsoring Padel Paws. Proceeds support Stray Paws and KZN
        Doghouse.
      </p>
      <details>
        <summary className="min-h-11 py-3 font-bold cursor-pointer">
          Family activities and entry
        </summary>
        <p>Games, a movie and snacks. Keep dogs on a leash. No alcohol.</p>
        <p className="mt-2">
          From the organiser’s updated poster. Confirm details before
          travelling.
        </p>
        <a className="inline-block py-3 mr-5 underline" href="tel:0842685777">
          Entry · 084 268 5777
        </a>
        <a
          className="inline-block py-3 underline"
          href="https://www.padelace.co.za/locations/"
          rel="noreferrer"
        >
          Venue details
        </a>
      </details>
    </article>
  );
}
export default function Events({ review }: { review?: Call }) {
  const call = review || member;
  const [mode, select] = useState(review ? "review" : "list"),
    [page, go] = useState(0),
    [rows, show] = useState<Row[]>(),
    [reload, refresh] = useState(0),
    [failed, fail] = useState(false),
    [busy, wait] = useState(false),
    [notice, say] = useState("");
  useEffect(() => {
    let current = true;
    const read = async () => {
      try {
        const result = await call(mode, { page });
        if (!Array.isArray(result)) throw Error();
        if (current) {
          show(result);
          fail(false);
        }
      } catch {
        if (current) {
          show(undefined);
          fail(true);
        }
      }
    };
    show(undefined);
    fail(false);
    void read();
    const focus = () => {
      if (!document.hidden) refresh((n) => n + 1);
    };
    const timer = setInterval(focus, 60000);
    document.addEventListener("visibilitychange", focus);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", focus);
    };
  }, [mode, page, call, reload]);
  async function run(op: string, args: Json, form?: HTMLFormElement) {
    if (
      !form &&
      !window.confirm(
        op === "approve"
          ? "I verified this event and its public venue. Publish in Community?"
          : "Confirm this event decision?",
      )
    )
      return;
    wait(true);
    say("");
    try {
      if ((await call(op, args)) !== true) throw Error();
      if (form) {
        form.reset();
        select("mine");
        go(0);
      }
      say(form ? "Submitted for review." : "Event updated.");
    } catch {
      say(
        form
          ? "Check your details and submissions limit. Check My events before retrying."
          : "Unable to confirm. Check the updated list.",
      );
    } finally {
      wait(false);
      refresh((n) => n + 1);
    }
  }
  const control = "min-h-11 px-3 rounded-xl font-bold underline";
  const field =
    "block w-full min-w-0 rounded-xl bg-transparent border border-current/30 p-3";
  return (
    <section className="my-4 space-y-4 text-sm leading-relaxed break-words">
      {!review && <Featured />}
      <div className="flex flex-wrap items-center">
        {(review
          ? [
              ["review", "Pending"],
              ["published", "Published"],
            ]
          : [
              ["list", "Upcoming"],
              ["mine", "My events"],
            ]
        ).map(([key, label]) => (
          <button
            key={key}
            disabled={busy}
            aria-pressed={key === mode}
            className={
              control + (key === mode ? " bg-harbor-100 text-harbor-900" : "")
            }
            onClick={() => {
              select(key);
              go(0);
              say("");
            }}
          >
            {label}
          </button>
        ))}
        <button
          className={control}
          disabled={busy}
          onClick={() => refresh((n) => n + 1)}
        >
          Reload
        </button>
      </div>
      {review && (
        <p>
          Confirm the event independently. Reject private addresses, contact
          details, unsafe or misleading content. Listings disappear at the start
          time.
        </p>
      )}
      <p role="status">{notice}</p>
      {failed ? (
        <p role="alert">Listings unavailable. Try reloading.</p>
      ) : !rows ? (
        <p role="status">Loading events…</p>
      ) : !rows.length ? (
        <p>
          {mode === "list"
            ? "No other upcoming listings."
            : "No events on this page."}
        </p>
      ) : (
        rows.slice(0, 10).map((r) => (
          <article key={r.id} className="border-t border-current/20 py-3">
            <p>
              {date.format(new Date(r.starts))} SAST · {r.state}
            </p>
            <h3 className="font-bold text-base">{r.title}</h3>
            <p>{r.venue}</p>
            {mode === "review" && (
              <>
                <button
                  className={control}
                  disabled={busy}
                  onClick={() => run("approve", { id: r.id })}
                >
                  Approve
                </button>
                <button
                  className={control}
                  disabled={busy}
                  onClick={() => run("decline", { id: r.id })}
                >
                  Decline
                </button>
              </>
            )}
            {(mode === "published" ||
              (mode === "mine" &&
                ["Pending", "Approved"].includes(r.state))) && (
              <button
                disabled={busy}
                className={control}
                onClick={() =>
                  run(review ? "cancel" : "withdraw", { id: r.id })
                }
              >
                Cancel listing
              </button>
            )}
          </article>
        ))
      )}
      {page > 0 && (
        <button
          className={control}
          disabled={busy}
          onClick={() => go(page - 1)}
        >
          Previous
        </button>
      )}
      {rows && rows.length > 10 && (
        <button
          className={control}
          disabled={busy}
          onClick={() => go(page + 1)}
        >
          Next
        </button>
      )}
      {!review && (
        <details>
          <summary className="cursor-pointer min-h-11 font-bold py-3">
            Submit an event
          </summary>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              void run(
                "submit",
                {
                  title: String(f.get("title")),
                  venue: String(f.get("venue")),
                  start: String(f.get("start")),
                  consent: true,
                },
                form,
              );
            }}
          >
            <p>
              Submit up to three events per 24 hours within the next year. Use
              plain text without links, phone numbers or private addresses. To
              reschedule, cancel in My events and submit again.
            </p>
            <label className="block">
              Event name
              <input
                className={field}
                name="title"
                required
                minLength={4}
                maxLength={80}
              />
            </label>
            <label className="block">
              Public venue and town
              <input
                className={field}
                name="venue"
                required
                minLength={5}
                maxLength={110}
              />
            </label>
            <label className="block">
              Starts (SAST)
              <input
                className={field}
                type="datetime-local"
                name="start"
                required
              />
            </label>
            <label className="block">
              <input type="checkbox" required /> I have permission to publish
              these details in Community after review. Listings expire at the
              start time.
            </label>
            <button className={control} disabled={busy}>
              Submit for review
            </button>
          </form>
        </details>
      )}
    </section>
  );
}
