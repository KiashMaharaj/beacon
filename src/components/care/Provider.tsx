import { useEffect, useState } from 'react';
import Link from 'next/link';
import { normal, type Venue } from '@/lib/discovery';
import type { Task } from '@/lib/care';
export type Provider = NonNullable<Task['provider']>;
const kinds: Partial<Record<Venue[4], Provider['kind']>> = {
  Vets: 'Clinic',
  Groomers: 'Grooming',
  Boarding: 'Boarding',
  Shelters: 'Shelter',
};
let cached: Promise<Venue[]> | undefined;
export function directory() {
  return (cached ??= fetch('/places.json')
    .then((r) => r.json())
    .then((rows: Venue[]) => rows.filter((p) => kinds[p[4]]))
    .catch((e) => {
      cached = undefined;
      throw e;
    }));
}
const tag = (p: Venue): Provider => ({ name: p[1], id: p[0], kind: kinds[p[4]]! });
export async function resolveProvider(id: string) {
  const place = (await directory()).find((p) => p[0] === id);
  return place && tag(place);
}
const link = 'text-sm font-bold underline underline-offset-4 py-2';
const field = 'block rounded-xl border p-2 w-full bg-transparent dark:bg-stone-900';
export function Picker({ value, change }: { value?: Provider; change: (p?: Provider) => void }) {
  const [q, search] = useState(''),
    [rows, set] = useState<Venue[]>(),
    [failed, fail] = useState(false);
  const term = normal(q);
  useEffect(() => {
    if (term.length < 2) return;
    let active = true;
    directory()
      .then((data) => {
        if (active) set(data);
      })
      .catch(() => {
        if (active) fail(true);
      });
    return () => {
      active = false;
    };
  }, [term]);
  const matches =
    term.length < 2
      ? []
      : rows?.filter((p) => normal(p[1] + ' ' + p[5]).includes(term)).slice(0, 5);
  return (
    <fieldset className="space-y-2 text-sm min-w-0">
      <legend className="font-bold">Care provider · optional</legend>
      {value ? (
        <>
          {value.id ? (
            <p>{value.name} · Discover</p>
          ) : (
            <>
              <label>
                Business name
                <input
                  required
                  maxLength={120}
                  className={field}
                  value={value.name}
                  onChange={(e) => change({ ...value, name: e.target.value })}
                />
              </label>
              <label>
                Provider type
                <select
                  className={field}
                  value={value.kind}
                  onChange={(e) => change({ ...value, kind: e.target.value as Provider['kind'] })}
                >
                  {['Clinic', 'Grooming', 'Boarding', 'Shelter', 'Other'].map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <button type="button" className={link} onClick={() => change()}>
            Remove provider
          </button>
        </>
      ) : (
        <>
          <input
            className={field}
            aria-label="Find care provider"
            placeholder="Find a clinic, groomer or other provider"
            value={q}
            onChange={(e) => search(e.target.value)}
          />
          {term.length >= 2 && (
            <div aria-live="polite">
              {failed
                ? 'Directory unavailable'
                : !matches
                  ? 'Searching…'
                  : !matches.length
                    ? 'No matches'
                    : matches.map((p) => (
                        <button
                          type="button"
                          key={p[0]}
                          className="block text-left border-b py-2 w-full"
                          onClick={() => {
                            search('');
                            change(tag(p));
                          }}
                        >
                          <strong>{p[1]}</strong> · {p[4]}
                          <br />
                          {p[5]}
                        </button>
                      ))}
            </div>
          )}
          <button
            type="button"
            className={link}
            onClick={() => change({ name: '', kind: 'Clinic' })}
          >
            Enter an unlisted business
          </button>
        </>
      )}
      <p>Private to your timeline. This won’t book a visit or share records.</p>
    </fieldset>
  );
}
export function Details({
  task,
  pet,
  save,
}: {
  task: Task;
  pet: string;
  save: (provider?: Provider) => void;
}) {
  const p = task.provider;
  const [place, set] = useState<Venue | null>(),
    [edit, toggle] = useState(false),
    [draft, change] = useState(p);
  const purpose = p && ['Clinic', 'Grooming', 'Boarding'].includes(p.kind) ? p.kind : null;
  return (
    <div className="text-sm break-words">
      {task.origin === 'scan'
        ? 'Approved scan'
        : task.origin === 'provider'
          ? 'Accepted suggestion'
          : task.origin === 'owner'
            ? 'Added by you'
            : 'Saved entry'}
      {p && (
        <details
          onToggle={(e) => {
            if (e.currentTarget.open) e.currentTarget.scrollIntoView({ block: 'center' });
            if (e.currentTarget.open && p.id && !place)
              directory()
                .then((data) => set(data.find((v) => v[0] === p.id) ?? null))
                .catch(() => set(null));
          }}
        >
          <summary className="cursor-pointer font-bold py-2">
            {p.name} · {p.id ? 'View provider' : 'Manual entry'}
          </summary>
          {p.id &&
            (place ? (
              <p>
                {place[1]} · {place[5]}{' '}
                {/^[+0-9 ()-]+$/.test(place[6]) && (
                  <a className={link} href={'tel:' + place[6]}>
                    Call {place[6]}
                  </a>
                )}
              </p>
            ) : place === null ? (
              'Listing unavailable'
            ) : (
              'Loading…'
            ))}
          {purpose && (
            <Link
              className={link + ' inline-block scroll-mb-28'}
              href={'/requests?create=1&pet=' + pet + '&purpose=' + purpose}
            >
              Prepare records
            </Link>
          )}
        </details>
      )}
      {task.done && !task.treatment &&
        (edit ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draft || draft.name.trim()) {
                save(draft);
                toggle(false);
              }
            }}
          >
            <Picker value={draft} change={change} />
            <button className={link} disabled={!!draft && !draft.name.trim()}>
              Save provider
            </button>{' '}
            <button type="button" onClick={() => toggle(false)}>
              Cancel
            </button>
          </form>
        ) : (
          <button
            className={link}
            onClick={() => {
              change(p);
              toggle(true);
            }}
          >
            {p ? 'Change' : 'Add'} provider
          </button>
        ))}
    </div>
  );
}
