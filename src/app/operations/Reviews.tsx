import { useState, useEffect } from "react";
import type { Venue } from "@/lib/discovery";
type Entry = {
  id: string;
  business: string;
  town: string;
  sector: string;
  branch: string;
  submitted: string;
};
export default function Reviews({
  call,
}: {
  call: (op: string, item: string, code: string) => Promise<unknown>;
}) {
  const [tab, set] = useState("Pending"),
    [page, go] = useState(0),
    [rows, show] = useState<Entry[]>(),
    [all, places] = useState<Venue[]>([]),
    [busy, wait] = useState(false),
    [error, fail] = useState(false),
    [reload, bump] = useState(0);
  useEffect(() => {
    let live = true;
    show(undefined);
    fail(false);
    Promise.all([
      call("queue", String(page), tab),
      fetch("/places.json").then((r) => r.json()),
    ])
      .then(([list, v]) => {
        if (!Array.isArray(list) || !Array.isArray(v)) throw Error();
        if (live) {
          show(list);
          places(v);
        }
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [call, tab, page, reload]);
  async function decide(op: string, id: string, proof: string) {
    wait(true);
    fail(false);
    try {
      if ((await call(op, id, proof)) !== true) throw Error();
      bump((n) => n + 1);
    } catch {
      fail(true);
      show(undefined);
    } finally {
      wait(false);
    }
  }
  return (
    <article>
      <label>
        Review history
        <select
          disabled={busy}
          value={tab}
          onChange={(e) => {
            show(undefined);
            go(0);
            set(e.target.value);
          }}
        >
          <option>Pending</option>
          <option>Approved</option>
        </select>
      </label>
      <p>
        Confirm control through an independently sourced public business number.
        Ask the authorised representative for their branch code. Never rely on
        the application or a Google link alone. Approval lasts 90 days.
      </p>
      {error ? (
        <p role="alert">
          Request unavailable, changed, expired or already bound.
        </p>
      ) : !rows ? (
        <p role="status">Loading requests…</p>
      ) : !rows.length ? (
        <p>No more applications.</p>
      ) : (
        rows.slice(0, 20).map((row) => {
          const v = all.find((a) => a[0] === row.branch);
          const pending = tab === "Pending";
          return (
            <details key={row.id}>
              <summary>
                {row.business} · {row.town} · {row.sector}
              </summary>
              <p>
                Submitted {new Date(row.submitted).toLocaleDateString("en-ZA")}{" "}
                ·{" "}
                {v ? v[1] + " · " + v[4] + " · " + v[5] : "Listing unavailable"}
              </p>
              {pending && v && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    void decide(
                      "approve",
                      row.id,
                      String(f.get("proof")).trim(),
                    );
                  }}
                >
                  <label>
                    Private branch code
                    <input
                      name="proof"
                      pattern="[a-f0-9]{12}"
                      required
                      autoComplete="off"
                    />
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      required
                      style={{ display: "inline", width: 20, minHeight: 20 }}
                    />{" "}
                    I independently confirmed the exact branch, category and
                    representative through a public contact.
                  </label>
                  <button disabled={busy}>Approve for 90 days</button>
                </form>
              )}
              <button
                disabled={busy}
                onClick={() => {
                  if (
                    window.confirm(
                      pending
                        ? "Decline this request?"
                        : "End verification and block future verified access?",
                    )
                  )
                    void decide(pending ? "decline" : "revoke", row.id, "");
                }}
              >
                {pending ? "Decline" : "Revoke verification"}
              </button>
            </details>
          );
        })
      )}
      <button disabled={busy || page === 0} onClick={() => go(page - 1)}>
        Previous
      </button>{" "}
      <button disabled={busy} onClick={() => bump(reload + 1)}>
        Reload reviews
      </button>{" "}
      <button
        disabled={busy || !rows || rows.length <= 20}
        onClick={() => go(page + 1)}
      >
        Next
      </button>
    </article>
  );
}
