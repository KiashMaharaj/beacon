'use client';
import { Back } from '@/components/layout/Back';
import { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { desk, field, textLink, localDay } from '@/lib/clientDesk';
import { Controls } from './Connections';
import { PlusIcon, SearchIcon, ChevronRightIcon } from '@/components/ui/icons';
import { Tile } from './DirectoryLogo';

const invitation = z.object({
  id: z.string().uuid(),
  email: z.string().nullable(),
  expires: z.string(),
  state: z.string(),
});
const patient = z.object({
  id: z.string().uuid(),
  version: z.string().uuid(),
  name: z.string(),
  species: z.string(),
  client: z.string().nullable(),
  portrait: z.string().nullable(),
  since: z.string(),
  pet_days: z.number(),
  client_days: z.number().nullable(),
  last_visit: z.string().nullable(),
  service: z.boolean(),
  missing: z.string().nullable(),
  due: z.string().nullable(),
  history: z.array(z.object({ visited: z.string(), service: z.string() })).nullable(),
});
type Pet = z.infer<typeof patient>;
const quiet = 'text-sm text-stone-600 dark:text-stone-300';

const today = () =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Johannesburg' }).format(new Date());

function Share({ invite, cancel }: { invite: z.infer<typeof invitation>; cancel: () => void }) {
  const [msg, set] = useState('');
  const url = location.origin + '/connect#' + invite.id;
  return (
    <div className="grid items-center gap-4 pb-4 sm:grid-cols-[auto_1fr]">
      <QRCodeSVG
        data-testid="connection-code"
        title="Private connection invitation"
        value={url}
        size={156}
        marginSize={4}
      />
      <div className="min-w-0">
        <p>
          Only the invited email can connect one pet. Share privately or let the owner scan here.
          Beacon does not send an email.
        </p>
        <input
          aria-label="Private connection link"
          readOnly
          className={field}
          value={url}
          onFocus={(e) => e.target.select()}
        />
        <div className="flex flex-wrap items-center gap-4">
          <button
            className={textLink}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                set('Link copied.');
              } catch {
                set('Select and copy the link above.');
              }
            }}
          >
            Copy link
          </button>
          <button
            className="min-h-11 underline"
            onClick={() => {
              if (confirm('Cancel this invitation?')) cancel();
            }}
          >
            Cancel invitation
          </button>
        </div>
        <p role="status">{msg}</p>
      </div>
    </div>
  );
}

function followup(date: string) {
  return date < today() ? 'Overdue' : date === today() ? 'Due today' : 'Next service';
}

function History({ pet, page, move }: { pet: Pet; page: number; move: (n: number) => void }) {
  const days = new Map<string, string[]>();
  for (const item of pet.history ?? [])
    days.set(item.visited, [...(days.get(item.visited) ?? []), item.service]);
  return (
    <section
      className="space-y-3 rounded-2xl bg-white p-4 dark:bg-stone-900"
      aria-label="Service timeline"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">Visit timeline</h3>
        <span className={quiet}>
          {pet.pet_days} {pet.pet_days === 1 ? 'day' : 'days'} logged
        </span>
      </div>
      <p className={quiet}>Logged by this business · Attendance unconfirmed</p>
      {pet.due && (
        <div className="rounded-xl bg-harbor-50 p-3 text-harbor-900 dark:bg-harbor-900 dark:text-white">
          <strong>
            {followup(pet.due)} · {localDay(pet.due)}
          </strong>
          <p>Reminder only · No booking</p>
        </div>
      )}
      {pet.last_visit && (
        <p>
          Last visit logged <strong>{localDay(pet.last_visit)}</strong>
        </p>
      )}
      {days.size ? (
        <ol className="ml-2 border-l-2 border-harbor-100 dark:border-harbor-700">
          {[...days].map(([date, items]) => (
            <li key={date} className="relative pb-4 pl-5 last:pb-0">
              <span
                aria-hidden
                className="absolute -left-[7px] top-1 h-3 w-3 rounded-full bg-harbor-700 ring-4 ring-white dark:bg-harbor-100 dark:ring-stone-900"
              />
              <time
                dateTime={date}
                className="block font-semibold text-harbor-800 dark:text-harbor-100"
              >
                {localDay(date)}
              </time>
              <span className="text-base font-bold">{items.join(' · ')}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className={quiet}>No visits logged here yet.</p>
      )}
      <Pages page={page} set={move} more={pet.pet_days > (page + 1) * 10} />
    </section>
  );
}

function CareQueue({
  pets,
  open,
  logging,
}: {
  pets: Pet[];
  open: (id: string) => void;
  logging: boolean;
}) {
  const now = today();
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {pets.map((p) => {
        const urgent = p.due && p.due <= now;
        return (
          <li key={p.id} className="min-w-0">
            <button
              type="button"
              onClick={() => open(p.id)}
              className="flex h-full w-full flex-col rounded-2xl bg-white p-4 text-left shadow-soft ring-1 ring-black/5 hover:ring-harbor-500 dark:bg-stone-900 dark:ring-white/10 dark:hover:ring-harbor-200"
            >
              <span className="flex w-full flex-wrap items-center justify-between gap-x-2 gap-y-1">
                <span
                  className={
                    'rounded-full px-2 py-1 text-xs font-bold ' +
                    (urgent
                      ? 'bg-orange-100 text-orange-950'
                      : p.due
                        ? 'bg-harbor-100 text-harbor-900'
                        : 'bg-stone-100 text-stone-700')
                  }
                >
                  {p.due
                    ? urgent
                      ? followup(p.due)
                      : 'Upcoming'
                    : p.service
                      ? 'No date set'
                      : 'Reminders off'}
                </span>
                {p.due && (
                  <time dateTime={p.due} className="font-bold">
                    {localDay(p.due)}
                  </time>
                )}
              </span>
              <span className="my-3 flex w-full min-w-0 items-center gap-3">
                <Tile pixels={p.portrait ?? undefined} name={p.name} />
                <span className="min-w-0 break-words">
                  <strong className="block text-lg leading-snug">{p.name}</strong>
                  <span>
                    {p.species} · {p.client || 'Owner not shared'}
                  </span>
                  {p.missing && <strong className="block">Owner reports missing</strong>}
                </span>
              </span>
              <span className="mt-auto flex w-full flex-wrap gap-x-2 gap-y-1">
                {p.last_visit ? (
                  <span>
                    Last visit <strong>{localDay(p.last_visit)}</strong>
                  </span>
                ) : (
                  'No visit logged'
                )}
                {p.client_days !== null && p.client_days >= 2 && (
                  <strong className="text-harbor-800 dark:text-harbor-100">Repeat client</strong>
                )}
              </span>
              <span
                className={
                  'mt-3 flex min-h-11 w-full items-center justify-between rounded-xl px-3 font-bold ' +
                  (urgent
                    ? 'bg-harbor-800 text-white'
                    : 'bg-harbor-50 text-harbor-900 dark:bg-harbor-900 dark:text-harbor-100')
                }
              >
                {logging ? 'Choose for visit' : 'Open client'}
                <ChevronRightIcon aria-hidden className="h-4 w-4" />
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
function Detail({
  logging,
  historyPage,
  move,
  pet,
  active,
  back,
  notify,
}: {
  logging: boolean;
  historyPage: number;
  move: (n: number) => void;
  pet: Pet;
  active: boolean;
  back: () => void;
  notify: (msg: string) => void;
}) {
  const [busy, wait] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus();
  }, []);
  return (
    <article className="space-y-4 text-sm">
      <Back label="All connected pets" onBack={back} />
      <div className="flex items-center gap-3">
        <Tile name={pet.name} pixels={pet.portrait ?? undefined} />
        <div className="min-w-0 break-words">
          <h3 ref={heading} tabIndex={-1} className="scroll-mt-36 text-xl font-bold">
            {pet.name}
          </h3>
          {pet.species} · {pet.client || 'Owner name not shared'}
        </div>
      </div>
      <p>Connected {localDay(pet.since)} · Identity only</p>
      {pet.client_days !== null && (
        <p className={quiet}>
          {pet.client_days >= 2 ? 'Repeat client · ' : ''}
          {pet.client_days} visit {pet.client_days === 1 ? 'day' : 'days'} across currently linked
          pets here
        </p>
      )}
      {!logging && <History pet={pet} page={historyPage} move={move} />}
      <section>
        {active && (
          <form
            className="mt-3 grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]"
            onSubmit={async (e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              wait(true);
              try {
                const ok = await desk(z.boolean().nullable(), 'visit', {
                  id: pet.id,
                  version: pet.version,
                  day: String(data.get('date')),
                  service: String(data.get('service')),
                });
                if (ok) move(0);
                notify(
                  ok
                    ? 'Visit logged.'
                    : 'Visit not logged. Check for a duplicate, expired access or changed permissions.',
                );
              } catch {
                notify('Check history before retrying.');
              } finally {
                wait(false);
              }
            }}
          >
            <label className="min-w-0">
              Visit date
              <input
                name="date"
                type="date"
                lang="en-ZA"
                required
                className={field}
                defaultValue={today()}
                max={today()}
                min={new Intl.DateTimeFormat('sv-SE', { timeZone: 'Africa/Johannesburg' }).format(
                  new Date(pet.since),
                )}
              />
            </label>
            <label>
              Service
              <select className={field} name="service">
                {['Consultation', 'Grooming', 'Boarding', 'Daycare', 'Other'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <Button disabled={busy} type="submit">
              Log visit
            </Button>
          </form>
        )}
      </section>
      {logging && <History pet={pet} page={historyPage} move={move} />}
      <Controls row={pet} canPost={active} done={notify} />
    </article>
  );
}

export function ClientDesk({
  startInvite,
  blocked,
  overview,
  active,
  inviting,
  close,
  openDirectory,
  settings,

  onAccess,
}: {
  startInvite: () => void;
  blocked: boolean;
  overview: boolean;
  active: boolean;
  inviting: boolean;
  close: () => void;
  openDirectory: () => void;
  settings: () => void;

  onAccess: (v: boolean) => void;
}) {
  const [rows, set] = useState<Pet[]>(),
    [queue, inbox] = useState<z.infer<typeof invitation>[]>(),
    [error, fail] = useState(false),
    [msg, say] = useState(''),
    [tick, refresh] = useState(0),
    [historyPage, move] = useState(0),
    [selected, pick] = useState(''),
    [term, search] = useState(''),
    [filter, narrow] = useState(''),
    [sort, order] = useState(overview ? 'due' : 'name'),
    [page, go] = useState(0),
    [batch, next] = useState(0),
    [newId, show] = useState(''),
    [busy, wait] = useState(false);
  const [logging, log] = useState(false);
  const find = useRef<HTMLInputElement>(null);
  const summary = rows?.slice(0, 20) ?? [];
  const [expanded, expand] = useState(false);
  const filtered = Boolean(term || filter);
  const full = filtered || logging || expanded || page > 0;
  const now = today();
  const query = JSON.stringify([term, filter, sort, page, batch, selected, historyPage, tick]);
  // Only reuse the visible invitation page on in-place filters. No persisted data.
  const queueStamp = useRef('');
  const [loaded, mark] = useState('');
  function notify(message: string) {
    say(message);
    refresh((x) => x + 1);
  }
  useEffect(() => {
    let live = true,
      seq = 0;
    async function load(force: boolean | Event = true) {
      const key = batch + '-' + tick;
      const skip = !force && queueStamp.current === key;
      const ticket = ++seq;
      if (document.hidden) {
        set(undefined);
        queueStamp.current = '';
        inbox(undefined);
        return;
      }
      try {
        const [list, invites] = await Promise.all([
          desk(
            z.array(patient).nullable(),
            'list',
            selected ? { id: selected, page: historyPage } : { term, filter, sort, page },
          ),
          skip ? undefined : desk(z.array(invitation).nullable(), 'queue', { page: batch }),
        ]);
        if (!live || ticket !== seq) return;
        fail(false);
        mark(query);
        set(list ?? []);
        if (list === null || invites === null) {
          queueStamp.current = '';
          inbox(undefined);
          onAccess(false);
        } else {
          if (invites) {
            inbox(invites);
            queueStamp.current = key;
          }
          onAccess(true);
        }
      } catch {
        if (live && ticket === seq) {
          set(undefined);
          queueStamp.current = '';
          inbox(undefined);
          fail(true);
          onAccess(false);
        }
      }
    }
    const timer = setTimeout(() => void load(false), term && !selected ? 220 : 0);
    const poll = setInterval(() => {
      if (!document.hidden) void load();
    }, 30000);
    document.addEventListener('visibilitychange', load);
    window.addEventListener('focus', load);
    return () => {
      live = false;
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener('visibilitychange', load);
      window.removeEventListener('focus', load);
    };
  }, [query, selected, term, filter, sort, page, batch, historyPage, tick, onAccess]);
  const pending = queue?.filter((i) => i.state === 'Pending') ?? [];
  const invitations = queue && (
    <>
      {!selected && (queue.length > 0 || batch > 0) && (
        <details
          key={newId}
          open={!!newId}
          className="rounded-xl bg-white shadow-sm dark:bg-stone-900 px-4"
        >
          <summary className="cursor-pointer py-3 font-semibold">
            Invitations ·{' '}
            {pending.length
              ? Math.min(pending.length, 20) +
                (queue.length > 20 && pending.length === 21 ? '+' : '') +
                ' pending on this page'
              : 'View status'}
          </summary>
          {queue.slice(0, 20).map((inv) => (
            <div
              key={inv.id}
              className="break-words border-t border-stone-200 dark:border-stone-700 py-2"
            >
              {inv.email ? (
                <details open={newId === inv.id}>
                  <summary className="cursor-pointer py-3">
                    {inv.email} · Pending until {localDay(inv.expires)}
                  </summary>
                  <Share
                    invite={inv}
                    cancel={async () => {
                      try {
                        if (!(await desk(z.boolean(), 'cancel', { id: inv.id }))) throw Error();
                        show('');
                        notify('Invitation cancelled.');
                      } catch {
                        notify('Could not cancel. Check status.');
                      }
                    }}
                  />
                </details>
              ) : (
                <span>
                  {inv.state} · Link expiry {localDay(inv.expires)}
                </span>
              )}
            </div>
          ))}
          <Pages page={batch} set={next} more={queue.length > 20} />
        </details>
      )}
    </>
  );
  return (
    <section aria-label="Client directory" className="min-w-0 space-y-2 text-sm sm:space-y-3">
      {msg && (
        <p className="break-words font-semibold" role="status">
          {msg}
        </p>
      )}
      {error ? (
        <p role="alert">
          Directory unavailable.{' '}
          <button
            className={textLink}
            onClick={() => {
              fail(false);
              notify('');
            }}
          >
            Retry directory
          </button>
        </p>
      ) : !rows ? (
        <div role="status" className="space-y-3">
          <span className="sr-only">Checking connections…</span>
          <div aria-hidden className="h-11 rounded-xl bg-stone-100 dark:bg-stone-900" />
          <div
            aria-hidden
            className="h-60 rounded-2xl bg-stone-100 dark:bg-stone-900 motion-safe:animate-pulse"
          />
        </div>
      ) : !queue ? (
        <div className="rounded-xl bg-harbor-50 p-4 text-harbor-900">
          <strong>Branch verification required</strong>
          <p className="mt-1 text-sm leading-relaxed">
            Choose your branch in Discover through Settings. If you’ve already submitted a match,
            wait for Beacon to verify it. Then you can invite clients by QR or private link.
          </p>
          <button className={textLink + ' mr-4 dark:!text-harbor-800'} onClick={settings}>
            Check listing
          </button>
        </div>
      ) : (
        <>
          {inviting && (
            <form
              className="space-y-2 rounded-2xl bg-harbor-900 p-4 text-white"
              onSubmit={async (e) => {
                e.preventDefault();
                wait(true);
                const email = String(new FormData(e.currentTarget).get('email'));
                try {
                  const id = await desk(z.string().uuid().nullable(), 'create', { email });
                  if (!id) throw Error();
                  show(id);
                  pick('');
                  next(0);
                  close();
                  notify('Invitation ready. Share the private link below.');
                } catch {
                  say('Could not invite. Check the email, pending invitations and daily limit.');
                } finally {
                  wait(false);
                }
              }}
            >
              <h3 className="text-lg font-bold">Invite a pet owner</h3>
              <p>
                One pet per invitation. Owners can join free and choose which pet and details to
                share.
              </p>
              <label className="block">
                Client email
                <input
                  className={field + ' bg-white text-stone-900'}
                  name="email"
                  type="email"
                  required
                  maxLength={254}
                />
              </label>
              <div className="flex flex-wrap gap-4">
                <Button type="submit" variant="secondary" disabled={!active || busy}>
                  Create private link
                </Button>
                <button type="button" className="min-h-11 underline" onClick={close}>
                  Cancel
                </button>
              </div>
            </form>
          )}
          {(!overview || !!newId) && invitations}
          {selected ? (
            loaded !== query ? (
              <p role="status">Checking access…</p>
            ) : rows[0] ? (
              <Detail
                logging={logging}
                historyPage={historyPage}
                move={move}
                pet={rows[0]}
                active={active}
                back={() => {
                  pick('');
                  log(false);
                  say('');
                }}
                notify={notify}
              />
            ) : (
              <button className={textLink} onClick={() => pick('')}>
                Access ended · Back to directory
              </button>
            )
          ) : (
            <>
              {overview && !inviting && (
                <div className="space-y-3">
                  <label className="flex min-h-12 items-center gap-2 rounded-2xl border border-stone-300 bg-white px-3 focus-within:ring-2 focus-within:ring-harbor-500 dark:border-stone-600 dark:bg-stone-900">
                    <SearchIcon aria-hidden className="h-5 w-5 shrink-0" />
                    <input
                      ref={find}
                      type="search"
                      aria-label="Find a client or pet"
                      placeholder="Find a client or pet"
                      maxLength={100}
                      value={term}
                      onChange={(e) => {
                        search(e.target.value);
                        go(0);
                      }}
                      className="min-h-11 w-full min-w-0 bg-transparent text-base"
                    />
                  </label>
                  {logging && <p role="status">Choose a connected pet to log a visit.</p>}
                </div>
              )}
              {!inviting && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    className="min-h-11 flex-1"
                    disabled={busy || blocked || !active}
                    onClick={() => {
                      log(false);
                      startInvite();
                    }}
                  >
                    <PlusIcon aria-hidden className="h-4 w-4" /> Invite client
                  </Button>
                  {overview && active && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="min-h-11 flex-1"
                      onClick={() => {
                        log(!logging);
                        find.current?.focus();
                      }}
                    >
                      {logging ? 'Cancel' : 'Log visit'}
                    </Button>
                  )}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h2 className="text-lg font-bold">{overview ? 'Care queue' : 'Clients & pets'}</h2>
                {overview ? (
                  <select
                    aria-label="Filter care queue"
                    className="min-h-11 max-w-full rounded-xl bg-transparent px-2 text-sm font-bold dark:bg-stone-950"
                    value={filter}
                    onChange={(e) => {
                      narrow(e.target.value);
                      go(0);
                    }}
                  >
                    <option value="">All pets</option>
                    <option value="today">Due today</option>
                    <option value="past">Overdue</option>
                    <option value="due">Today and later</option>
                    <option value="repeat">Repeat clients</option>
                    <option value="new">No visits</option>
                  </select>
                ) : (
                  <button className={textLink} onClick={() => notify('')}>
                    Refresh list
                  </button>
                )}
              </div>
              {!overview && (
                <div className="grid grid-cols-2 gap-2 font-semibold md:grid-cols-[2fr_1fr_1fr]">
                  <label className="col-span-2 md:col-span-1">
                    Search
                    <input
                      className={field}
                      type="search"
                      maxLength={100}
                      value={term}
                      placeholder="Pet, owner or species"
                      onChange={(e) => {
                        search(e.target.value);
                        go(0);
                      }}
                    />
                  </label>
                  <label>
                    Filter
                    <select
                      className={field}
                      value={filter}
                      onChange={(e) => {
                        narrow(e.target.value);
                        go(0);
                      }}
                    >
                      <option value="">All pets</option>
                      <option value="repeat">Repeat clients</option>
                      <option value="today">Due today</option>
                      <option value="past">Overdue</option>
                      <option value="new">No visits</option>
                      <option value="due">Today and later</option>
                      <option value="eligible">No date yet</option>
                    </select>
                  </label>
                  <label>
                    Sort by
                    <select
                      className={field}
                      value={sort}
                      onChange={(e) => {
                        order(e.target.value);
                        go(0);
                      }}
                    >
                      <option value="name">Pet name</option>
                      <option value="recent">Last visit</option>
                      <option value="due">Next date</option>
                    </select>
                  </label>
                </div>
              )}
              {loaded !== query ? (
                <p role="status">Searching…</p>
              ) : !rows.length ? (
                <div role="status" className="py-4">
                  {term || filter
                    ? 'No matching pets.'
                    : page
                      ? 'End of list.'
                      : active
                        ? 'No connected pets yet. Invite a client, then share their private link or QR code.'
                        : 'No connected pets yet.'}
                  {page > 0 && <Pages page={page} set={go} more={false} />}
                </div>
              ) : overview ? (
                <>
                  <CareQueue
                    pets={full ? summary : summary.slice(0, 4)}
                    logging={logging}
                    open={(id) => {
                      move(0);
                      pick(id);
                      say('');
                    }}
                  />
                  {!logging && !filtered && !page && summary.length > 4 && (
                    <button
                      className={textLink}
                      aria-expanded={expanded}
                      onClick={() => expand(!expanded)}
                    >
                      {expanded ? 'Show first four' : 'Show more pets'}
                    </button>
                  )}
                  {full && <Pages page={page} set={go} more={rows.length > 20} />}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold">
                      {filtered ? 'Matching pets' : 'Practice overview'}
                    </h3>
                    <button className={textLink} onClick={openDirectory}>
                      All clients →
                    </button>
                  </div>
                  {(page > 0 || rows.length > 20) && (
                    <p className={quiet}>Counts for this page only · {summary.length} pets</p>
                  )}
                  <dl className="grid grid-cols-3 gap-2">
                    {[
                      ['Linked pets', summary.length],
                      ['Due today', summary.filter((p) => p.due === now).length],
                      ['Overdue', summary.filter((p) => p.due && p.due < now).length],
                    ].map(([label, value]) => (
                      <div
                        key={label}
                        className="rounded-xl bg-harbor-50 p-3 text-harbor-900 dark:bg-harbor-900 dark:text-harbor-100"
                      >
                        <dt className="break-words text-sm">{label}</dt>
                        <dd className="text-xl font-extrabold">{value}</dd>
                      </div>
                    ))}
                  </dl>
                  <p className={quiet}>
                    Dates are service reminders. Repeat clients have visits logged here on at least
                    two days across linked pets.
                  </p>
                </>
              ) : (
                <>
                  <div className="overflow-hidden rounded-2xl bg-white shadow-sm dark:bg-stone-900">
                    <div
                      aria-hidden
                      className="hidden grid-cols-[2fr_1fr_1fr] gap-3 bg-harbor-50 px-4 py-3 font-semibold text-harbor-900 sm:grid dark:bg-harbor-900 dark:text-white"
                    >
                      <span>Pet & owner</span>
                      <span>Last visit</span>
                      <span>Next service</span>
                    </div>
                    {rows.slice(0, 20).map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          move(0);
                          pick(r.id);
                          say('');
                        }}
                        className="grid w-full grid-cols-2 items-center gap-x-3 gap-y-2 border-b border-stone-200 dark:border-stone-700 px-4 py-3 text-left last:border-0 hover:bg-harbor-100/40 focus-visible:ring-2 focus-visible:ring-harbor-800 dark:focus-visible:ring-harbor-100 focus-visible:ring-inset sm:grid-cols-[2fr_1fr_1fr] dark:hover:bg-white/10"
                      >
                        <span className="col-span-2 flex min-w-0 items-center gap-3 sm:col-span-1">
                          <Tile pixels={r.portrait ?? undefined} name={r.name} />
                          <span className="min-w-0 break-words">
                            <strong className="block text-lg leading-snug">{r.name}</strong>
                            {r.species} · {r.client || 'Owner not shared'}
                            {r.client_days !== null && r.client_days >= 2 && (
                              <span className="block font-semibold text-harbor-800 dark:text-harbor-100">
                                Repeat client · {r.client_days} days
                              </span>
                            )}
                            {r.missing && (
                              <span className="block font-semibold">Owner reports missing</span>
                            )}
                          </span>
                        </span>
                        <span>
                          <span className={'block sm:sr-only ' + quiet}>Last visit</span>
                          {r.last_visit ? (
                            <time
                              dateTime={r.last_visit}
                              className="text-base font-bold tabular-nums"
                            >
                              {localDay(r.last_visit)}
                            </time>
                          ) : (
                            'None logged'
                          )}
                        </span>
                        <span>
                          <span
                            className={
                              'block ' +
                              (r.due && r.due <= today()
                                ? 'font-bold text-amber-900 dark:text-amber-200'
                                : 'sm:sr-only ' + quiet)
                            }
                          >
                            {r.due ? followup(r.due) : 'Next service'}
                          </span>
                          {r.due ? (
                            <time
                              dateTime={r.due}
                              className="text-base font-bold tabular-nums text-harbor-800 dark:text-harbor-100"
                            >
                              {localDay(r.due)}
                            </time>
                          ) : r.service ? (
                            'No date set'
                          ) : (
                            'Reminders off'
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                  <p className={quiet}>
                    Repeat clients have 2+ logged days across active linked pets here. Service dates
                    are reminders.
                  </p>
                  {!overview && <Pages page={page} set={go} more={rows.length > 20} />}
                </>
              )}
            </>
          )}
          {overview && !newId && invitations}
        </>
      )}
    </section>
  );
}
function Pages({ page, set, more }: { page: number; set: (n: number) => void; more: boolean }) {
  return page || more ? (
    <div className="flex items-center justify-between">
      <button className={textLink} disabled={!page} onClick={() => set(page - 1)}>
        Previous page
      </button>
      {page + 1}
      <button className={textLink} disabled={!more} onClick={() => set(page + 1)}>
        Next page
      </button>
    </div>
  ) : null;
}
