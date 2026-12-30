'use client';
import { BusinessPlan } from './BusinessPlan';
import { ClientDesk } from './ClientDesk';
import { Connections } from './Connections';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getBrowserClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/Field';
import {
  ChevronRightIcon,
  PlusIcon,
  SearchIcon,
  ShieldIcon,
  ClockIcon,
} from '@/components/ui/icons';
import { NetworkSettings } from './Network';
import type { RequestRow } from '@/lib/intake';

const views = ['Overview', 'Clients', 'Visits', 'Inbox', 'Growth'] as const;
export type View = (typeof views)[number];
type Row = Pick<
  RequestRow,
  'id' | 'service' | 'owner_email' | 'stage' | 'expires_at' | 'revisions'
> & { pet: string | null };
type Summary = {
  rows: Row[];
  matches: number;
  review: number;
  waiting: number;
  reviewed: number;
  owners: number;
  resubmitted: number;
  first_pass: number;
  decided: number;
  next_expiry: string | null;
};
const muted = 'text-sm text-ink-muted dark:text-stone-300';
const panel =
  'rounded-2xl border border-harbor-100 bg-white dark:border-stone-700 dark:bg-stone-900';
const focus =
  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-harbor-600 dark:focus-visible:outline-harbor-200';
const date = new Intl.DateTimeFormat('en-ZA', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});
const next: Record<string, string> = {
  Submitted: 'Review records',
  Requested: 'View invitation',
  'Needs information': 'Check follow-up',
  Reviewed: 'View visit details',
};

export function Workspace({
  profile,
  open,
  edit,
  create,
  busy,
  view,
  setView,
}: {
  profile: { business: string; town: string; sector: string; role: string };
  open: (id: string) => void;
  edit: () => void;
  create: () => void;
  busy: boolean;
  view: View;
  setView: (v: View) => void;
}) {
  const [verified, access] = useState<boolean>(),
    [showShares, toggleShares] = useState(false),
    [inviting, invite] = useState(false);
  const [activeTrial, trial] = useState(false);
  const [client] = useState(() => getBrowserClient());
  const [term, search] = useState('');
  const [status, filter] = useState('All');
  const [page, go] = useState(0);
  const [result, set] = useState<Summary>();
  const [error, fail] = useState(false);
  const [revision, refresh] = useState(0);
  const overview = view === 'Overview',
    directory = view === 'Clients',
    visits = view === 'Visits',
    growth = view === 'Growth';
  const reload = () => refresh((x) => x + 1);
  useEffect(() => {
    let stopped = false,
      seq = 0,
      timer: ReturnType<typeof setTimeout>,
      expiryTimer: ReturnType<typeof setTimeout>;
    async function load() {
      if (document.hidden || stopped) return;
      const ticket = ++seq;
      try {
        if (!client) throw Error();
        const { data, error } = await client.rpc('provider_workspace', {
          section: view === 'Visits' ? 'Inbox' : view === 'Growth' ? 'Overview' : view,
          term,
          status_filter: view === 'Visits' ? 'Reviewed' : status,
          page_number: page,
        });
        if (stopped || ticket !== seq) return;
        const summary = data as unknown as Summary;
        if (error || !Array.isArray(summary?.rows)) throw Error();
        const delay = summary.next_expiry ? Date.parse(summary.next_expiry) - Date.now() : Infinity;
        if (delay <= 0) throw Error();
        if (page && summary.matches <= page * 12) {
          go(0);
          return;
        }
        set(summary);
        fail(false);
        clearTimeout(timer);
        clearTimeout(expiryTimer);
        // Keep keyboard focus during a refresh, but never wait for a network
        // response to hide the list when the earliest share expires.
        timer = setTimeout(load, 30000);
        if (Number.isFinite(delay)) {
          expiryTimer = setTimeout(() => {
            clearTimeout(timer);
            set(undefined);
            void load();
          }, delay);
        }
      } catch {
        if (!stopped && ticket === seq) {
          set(undefined);
          fail(true);
        }
      }
    }
    function visibility() {
      ++seq;
      clearTimeout(timer);
      clearTimeout(expiryTimer);
      set(undefined);
      if (!document.hidden) void load();
    }
    set(undefined);
    fail(false);
    const debounce = setTimeout(load, term ? 250 : 0);
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('focus', visibility);
    return () => {
      stopped = true;
      clearTimeout(debounce);
      clearTimeout(timer);
      clearTimeout(expiryTimer);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('focus', visibility);
    };
  }, [client, term, status, view, page, revision]);
  function choose(v: View) {
    invite(false);
    search('');
    filter('All');
    go(0);
    setView(v);
  }
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight">{profile.business}</h2>
          <p className={muted}>
            {profile.sector} · {profile.town} · {profile.role}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" disabled={busy || !activeTrial} onClick={create}>
            Request records
          </Button>
          {(directory || overview) && verified && (
            <Button
              size="sm"
              disabled={busy || !activeTrial}
              onClick={() => invite(!inviting)}
              aria-expanded={inviting}
            >
              <PlusIcon className="h-4 w-4" />
              Invite client
            </Button>
          )}
        </div>
      </div>

      <nav
        aria-label="Business workspace"
        className="flex gap-1 border-b border-harbor-100 dark:border-stone-700"
      >
        {views.map((v) => (
          <button
            key={v}
            aria-pressed={view === v}
            onClick={() => choose(v)}
            className={
              focus +
              ' min-h-11 flex-1 border-b-2 px-0 text-xs font-bold sm:text-sm sm:flex-none sm:px-5 ' +
              (view === v
                ? 'border-harbor-700 text-harbor-800 dark:border-harbor-100 dark:text-harbor-100'
                : 'border-transparent text-ink-muted dark:text-stone-300')
            }
          >
            {v}
          </button>
        ))}
      </nav>
      <div
        className={growth ? 'grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]' : 'hidden'}
        hidden={!growth}
      >
        <div className="min-w-0 space-y-4">
          <h2 className="text-xl font-bold">Local presence · {profile.town}</h2>
          <p className={muted}>
            Suggest a Discover match below. Your Maps link in Business settings is a shortcut only.
            Independent verification unlocks QR connections and visit confirmations.
          </p>
          <details className="border-y dark:border-stone-700">
            <summary className="cursor-pointer py-3 text-sm font-bold">
              Manage listing &amp; visits
            </summary>
            {growth && <NetworkSettings business />}
          </details>
          <button className="min-h-11 text-sm font-bold underline" onClick={edit}>
            Edit business profile
          </button>
          <h3 className="border-t border-current/10 pt-4 font-bold">
            Plan &amp; Google Maps shortcut
          </h3>
          <BusinessPlan access={trial} />
          <Link className="block min-h-11 text-sm font-bold underline" href="/requests">
            Open my personal requests
          </Link>
        </div>
        <aside className="space-y-4">
          {' '}
          <section className={panel + ' space-y-2 p-4 text-sm'}>
            <h3 className="font-extrabold">Client responses</h3>
            <p className={muted}>All active requests · updates as access ends</p>
            {error && (
              <button onClick={reload} className="min-h-11 underline">
                Activity unavailable · Retry
              </button>
            )}
            {result && (
              <dl className="space-y-2 py-1">
                {[
                  ['Sharing owners', result.owners],
                  [
                    'Complete on first review',
                    result.decided ? result.first_pass + ' / ' + result.decided : 'No reviews',
                  ],
                  ['Resubmitted', result.resubmitted],
                ].map(([k, v]) => (
                  <div className="flex justify-between gap-1" key={k}>
                    <dt>{k}</dt>
                    <dd className="font-bold">{v}</dd>
                  </div>
                ))}
              </dl>
            )}
            <button
              className="min-h-11 font-bold underline"
              onClick={() => {
                choose('Inbox');
                filter('Needs information');
              }}
            >
              See incomplete replies →
            </button>
          </section>
          <div className="space-y-2 px-2 text-sm">
            <strong>Availability</strong>
            <p>
              Neighbourhood is a monthly digest preview. Local referrals, newsletter distribution
              and rewards are unavailable.
            </p>
          </div>
        </aside>
      </div>
      {!growth && (
        <>
          {!activeTrial && (
            <button
              className="py-2 text-left text-sm font-bold underline"
              onClick={() => choose('Growth')}
            >
              Invitations paused · Check trial status in Growth
            </button>
          )}
          {(directory || overview) && (
            <ClientDesk
              key={view}
              active={activeTrial}
              overview={overview}
              inviting={inviting}
              close={() => invite(false)}
              openDirectory={() => choose('Clients')}
              settings={() => choose('Growth')}
              oneOff={create}
              onAccess={access}
            />
          )}
          {overview && verified && result && (
            <div className="flex flex-wrap items-center gap-x-6 border-y border-current/15 text-sm">
              <button
                className="min-h-11 font-semibold"
                onClick={() => {
                  choose('Inbox');
                  filter('Submitted');
                }}
              >
                {result.review} replies to review →
              </button>
              {result.waiting > 0 && (
                <button
                  className="min-h-11 font-semibold"
                  onClick={() => {
                    choose('Inbox');
                    filter('Requested');
                  }}
                >
                  Check waiting requests →
                </button>
              )}
              <button className="min-h-11 font-semibold" onClick={() => choose('Visits')}>
                Service reminders →
              </button>
            </div>
          )}
          {overview && verified === false && result && (
            <section className="grid items-center gap-4 rounded-2xl bg-harbor-900 p-5 text-white md:grid-cols-[1fr_auto]">
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-widest text-harbor-100">
                  Today · {profile.town}
                </p>
                <h2 className="text-xl font-bold">
                  {result.review
                    ? 'Review new replies'
                    : result.reviewed
                      ? 'Plan the next check-in'
                      : result.waiting
                        ? 'Waiting for your clients'
                        : 'Start with a familiar face'}
                </h2>
                <p className="max-w-xl text-sm leading-relaxed">
                  {result.review
                    ? 'Start with the first reply below. Check what the owner shared before you confirm a visit.'
                    : result.reviewed
                      ? 'Check reviewed requests and leave a service date for owners who have opted in.'
                      : result.waiting
                        ? 'Open an invitation to copy its private link. Check in with linked pets while you wait.'
                        : 'Invite one family you already serve. They can join free, choose what to share and stay connected after the visit once your business is verified.'}
                </p>
                {result.review ? (
                  <button
                    className="min-h-11 text-sm font-bold underline"
                    onClick={() => {
                      choose('Inbox');
                      filter('Submitted');
                    }}
                  >
                    See replies →
                  </button>
                ) : result.reviewed ? (
                  <button
                    className="min-h-11 text-sm font-bold underline"
                    onClick={() => choose('Visits')}
                  >
                    Open follow-ups →
                  </button>
                ) : result.waiting ? (
                  <button
                    className="min-h-11 text-sm font-bold underline"
                    onClick={() => {
                      choose('Inbox');
                      filter(
                        result.rows.some((row) => row.stage === 'Requested')
                          ? 'Requested'
                          : 'Needs information',
                      );
                    }}
                  >
                    Check waiting requests →
                  </button>
                ) : (
                  activeTrial && (
                    <button
                      className="min-h-11 font-bold underline"
                      onClick={() => choose('Growth')}
                    >
                      Set up visits & listing →
                    </button>
                  )
                )}
              </div>
              {result.matches > 0 && (
                <dl className="grid grid-cols-3 gap-4 border-white/20 pt-2 text-xs md:border-l md:pl-6">
                  {[
                    ['To review', result.review],
                    ['Waiting', result.waiting],
                    ['Reviewed', result.reviewed],
                  ].map(([k, n]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd className="text-xl font-bold">{n}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
          )}
          {directory && verified && (
            <button
              className="min-h-11 font-bold underline"
              aria-expanded={showShares}
              onClick={() => toggleShares(!showShares)}
            >
              {showShares ? 'Hide record shares' : 'View separate record shares'}
            </button>
          )}
          {(!directory || !verified || showShares) && (
            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <section className="min-w-0">
                {visits && <Connections provider followups canPost={activeTrial} />}
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold">
                    {visits
                      ? 'Reviewed requests'
                      : overview
                        ? 'Record requests'
                        : directory
                          ? 'Time-limited record shares'
                          : 'All requests'}
                  </h2>
                  <Button variant="ghost" size="sm" onClick={reload} disabled={busy}>
                    Refresh
                  </Button>
                </div>
                <p className={muted}>
                  {visits
                    ? 'Open a reviewed share to check attendance or suggest a follow-up. A review alone does not confirm a visit.'
                    : overview
                      ? 'Active requests, with new submissions first.'
                      : directory
                        ? 'Search time-limited shares below. Each entry represents one submitted pack.'
                        : 'Includes unanswered invitations. Only the owner can choose what to share.'}
                </p>
                {!overview && (
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <label className="relative min-w-0 flex-[2_1_220px]">
                      <SearchIcon className="absolute left-3 top-3.5 h-5 w-5" />
                      <Input
                        type="search"
                        className="pl-10"
                        aria-label="Search by pet, email or service"
                        placeholder="Pet, email or service"
                        value={term}
                        maxLength={100}
                        onChange={(e) => {
                          search(e.target.value);
                          go(0);
                        }}
                      />
                    </label>
                    {!directory && !visits && (
                      <div className="min-w-0 flex-[1_1_165px]">
                        <Select
                          aria-label="Request status"
                          value={status}
                          onChange={(e) => {
                            filter(e.target.value);
                            go(0);
                          }}
                        >
                          {['All', 'Requested', 'Submitted', 'Needs information', 'Reviewed'].map(
                            (v) => (
                              <option key={v} value={v}>
                                {v === 'All' ? 'All statuses' : v}
                              </option>
                            ),
                          )}
                        </Select>
                      </div>
                    )}
                  </div>
                )}
                <div className={panel + ' mt-3 divide-y divide-harbor-100 dark:divide-stone-700'}>
                  {error ? (
                    <p role="alert" className="p-4 text-sm">
                      Could not load active requests.{' '}
                      <button className="min-h-11 font-bold underline" onClick={reload}>
                        Try again
                      </button>
                    </p>
                  ) : !result ? (
                    <p role="status" className="p-5 text-sm">
                      Checking access…
                    </p>
                  ) : !result.rows.length ? (
                    <div className="space-y-2 p-5">
                      <h3 className="font-bold">
                        {term || status !== 'All'
                          ? 'No matches'
                          : visits
                            ? 'No reviewed shares yet'
                            : directory
                              ? 'No shared pets yet'
                              : 'No active requests'}
                      </h3>
                      <p className={muted}>
                        {term || status !== 'All'
                          ? 'Try a shorter name or another filter.'
                          : visits
                            ? 'Reviewed requests appear here until sharing ends.'
                            : directory
                              ? 'After an owner shares a pack, open it here to review their answers.'
                              : 'Choose Invite client, tailor a checklist and copy the link into a private message. Beacon sends no email.'}
                      </p>
                    </div>
                  ) : (
                    result.rows.map((r) => (
                      <button
                        key={r.id}
                        className={
                          focus +
                          ' flex min-h-11 w-full items-center gap-3 p-4 text-left hover:bg-harbor-50 dark:hover:bg-stone-800'
                        }
                        onClick={() => open(r.id)}
                        disabled={busy}
                      >
                        <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-full bg-harbor-50 font-bold text-harbor-800 sm:flex">
                          {Array.from(r.pet || '')[0]?.toUpperCase() || (
                            <ClockIcon className="h-5 w-5" />
                          )}
                        </span>
                        <span className="grid min-w-0 grow gap-1 text-sm [overflow-wrap:anywhere]">
                          <span className="flex flex-wrap items-center justify-between gap-1">
                            <strong className="text-base">
                              {r.pet || r.service + ' invitation'}
                            </strong>
                            <span
                              className={
                                'rounded-md px-2 py-1 text-xs font-bold ' +
                                (r.stage === 'Submitted'
                                  ? 'bg-harbor-100 text-harbor-900'
                                  : r.stage === 'Reviewed'
                                    ? 'bg-stone-100 text-stone-700'
                                    : 'bg-orange-100 text-orange-950')
                              }
                            >
                              {r.stage}
                            </span>
                          </span>
                          <span>{r.owner_email}</span>
                          <span className={muted}>
                            {r.service} · Ends {date.format(new Date(r.expires_at))}
                          </span>
                          <span className="font-bold text-harbor-700 dark:text-harbor-100">
                            {r.revisions > 1 && r.stage === 'Submitted'
                              ? 'Review changes'
                              : next[r.stage]}
                          </span>
                        </span>
                        <ChevronRightIcon className="h-4 w-4 shrink-0" />
                      </button>
                    ))
                  )}
                </div>
                {result && result.matches > 12 && (
                  <div className="mt-2 flex items-center justify-between text-sm">
                    <Button variant="ghost" disabled={!page} onClick={() => go(page - 1)}>
                      Previous
                    </Button>
                    {page + 1} / {Math.ceil(result.matches / 12)}
                    <Button
                      variant="ghost"
                      disabled={(page + 1) * 12 >= result.matches}
                      onClick={() => go(page + 1)}
                    >
                      Next
                    </Button>
                  </div>
                )}
              </section>

              <aside className="space-y-4 text-sm">
                {overview && !verified && (
                  <Connections provider snapshot={() => choose('Visits')} />
                )}
                {overview && (
                  <div className={panel + ' divide-y divide-current/10 px-4'}>
                    {(
                      [
                        ['Clients', 'Clients & pets', 'Find a family or check permissions'],
                        ['Visits', 'Visits & follow-ups', 'Manage service dates and attendance'],
                        ['Growth', 'Business settings', 'Local presence, visits and plan'],
                      ] as const
                    ).map(([v, title, caption]) => (
                      <button
                        key={v}
                        onClick={() => choose(v)}
                        className={
                          focus + ' flex w-full items-center justify-between gap-2 py-4 text-left'
                        }
                      >
                        <span>
                          <strong className="block">{title}</strong>
                          <span className={muted}>{caption}</span>
                        </span>
                        <ChevronRightIcon className="h-4 w-4" />
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <ShieldIcon className="h-5 w-5 shrink-0" />
                  <p>
                    {directory || visits
                      ? 'Owners control connections and service dates in My providers. Unlinking and revoking a record pack are separate actions.'
                      : 'Record access lasts up to seven days. Owners can revoke sooner. No automatic emails or bookings.'}
                  </p>
                </div>
                {!overview && (
                  <button
                    className="min-h-11 text-left font-bold underline"
                    onClick={() => choose('Growth')}
                  >
                    Listing & visit settings →
                  </button>
                )}
              </aside>
            </div>
          )}
        </>
      )}
    </div>
  );
}
