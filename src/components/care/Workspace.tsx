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
  HomeIcon,
  PetIDIcon,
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
    if (view !== 'Inbox' && view !== 'Growth') {
      set(undefined);
      return;
    }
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
          section: view === 'Growth' ? 'Overview' : 'Inbox',
          term,
          status_filter: status,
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
    <div className="grid min-w-0 items-start gap-3 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-x-7 lg:gap-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 lg:col-span-2">
        <div className="min-w-0">
          <h2 className="text-2xl font-extrabold tracking-tight break-words sm:text-3xl">
            {profile.business}
          </h2>
          <p className={muted}>
            {profile.sector} · {profile.town} · {profile.role}
            {(overview || directory) && verified && (
              <span className="ml-2 inline-block rounded-full bg-harbor-100 px-2 py-1 text-xs font-bold text-harbor-900 dark:bg-harbor-900 dark:text-harbor-100">
                Verified branch
              </span>
            )}
          </p>
        </div>
      </div>

      <nav
        aria-label="Business workspace"
        className="flex gap-1 border-b border-harbor-100 dark:border-stone-700 lg:sticky lg:top-24 lg:flex-col lg:rounded-2xl lg:border-0 lg:bg-white lg:p-2 lg:shadow-soft lg:dark:bg-stone-900"
      >
        {views
          .filter((v) => v !== 'Inbox')
          .map((v) => (
            <button
              key={v}
              aria-pressed={(view === 'Inbox' ? 'Growth' : view) === v}
              onClick={() => choose(v)}
              className={
                focus +
                ' min-h-11 flex-1 border-b-2 px-0 text-sm font-bold sm:text-base sm:flex-none sm:px-5 lg:flex lg:items-center lg:gap-3 lg:border-0 lg:rounded-xl lg:px-3 lg:text-left ' +
                ((view === 'Inbox' ? 'Growth' : view) === v
                  ? 'border-harbor-700 text-harbor-800 dark:border-harbor-100 dark:text-harbor-100 lg:bg-harbor-100 lg:dark:bg-harbor-900'
                  : 'border-transparent text-ink-muted dark:text-stone-300')
              }
            >
              {v === 'Overview' ? (
                <HomeIcon aria-hidden className="hidden h-5 w-5 lg:block" />
              ) : v === 'Clients' ? (
                <PetIDIcon aria-hidden className="hidden h-5 w-5 lg:block" />
              ) : v === 'Visits' ? (
                <ClockIcon aria-hidden className="hidden h-5 w-5 lg:block" />
              ) : (
                <ShieldIcon aria-hidden className="hidden h-5 w-5 lg:block" />
              )}
              {v === 'Growth' ? 'Settings' : v}
            </button>
          ))}
      </nav>
      <div className="min-w-0 space-y-3">
        <div
          className={growth ? 'grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]' : 'hidden'}
          hidden={!growth}
        >
          <div className="min-w-0 space-y-4">
            <h2 className="text-xl font-bold">Local presence · {profile.town}</h2>
            <p className={muted}>
              Suggest a Discover match below. Your Maps link in Business settings is a shortcut
              only. Independent verification unlocks QR connections and visit confirmations.
            </p>
            <details
              className="border-y dark:border-stone-700"
              key={growth ? 'settings' : 'closed'}
              open={growth && verified === false}
            >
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
              <h3 className="font-extrabold">One-off sharing</h3>
              <p className={muted}>
                For clients outside your connected list. Review earlier shares or ask for specific
                items with permission.
              </p>
              <button className="min-h-11 font-bold underline" onClick={() => choose('Inbox')}>
                Manage one-off sharing
              </button>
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
                Invitations paused · Check trial status in Settings
              </button>
            )}
            {(directory || overview) && (
              <ClientDesk
                key={view}
                active={activeTrial}
                overview={overview}
                startInvite={() => invite(true)}
                blocked={busy}
                inviting={inviting}
                close={() => invite(false)}
                openDirectory={() => choose('Clients')}
                settings={() => choose('Growth')}
                onAccess={access}
              />
            )}
            {visits && <Connections provider followups canPost={activeTrial} />}
            {view === 'Inbox' && (
              <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
                <section className="min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-lg font-extrabold">One-off sharing</h2>
                    <Button variant="ghost" size="sm" onClick={reload} disabled={busy}>
                      Refresh
                    </Button>
                  </div>
                  <p className={muted}>
                    Separate from connected pets. Review active shares before access expires.
                  </p>
                  <Button
                    className="mt-3"
                    disabled={busy || !activeTrial}
                    onClick={create}
                    size="sm"
                  >
                    New one-off request
                  </Button>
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
                          {term || status !== 'All' ? 'No matches' : 'No active requests'}
                        </h3>
                        <p className={muted}>
                          {term || status !== 'All'
                            ? 'Try a shorter name or another filter.'
                            : 'Use a private link for a specific checklist. Beacon sends no email.'}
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
                  <div className="flex gap-2">
                    <ShieldIcon className="h-5 w-5 shrink-0" />
                    <p>
                      Record access lasts up to seven days. Owners can revoke sooner. It is
                      independent of any pet connection.
                    </p>
                  </div>
                  {!overview && (
                    <button
                      className="min-h-11 text-left font-bold underline"
                      onClick={() => choose('Growth')}
                    >
                      Back to settings
                    </button>
                  )}
                </aside>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
