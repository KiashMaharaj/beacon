'use client';
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { Tree, Scope } from './Tree';
import { enabled, family } from '@/components/care/FamilyStrip';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { SpeciesIllustration } from '@/components/illustrations/Pets';
import { HeartIcon, CalendarIcon, CheckCircleIcon } from '@/components/ui/icons';
import { Card } from '@/components/ui/Card';
import { useBeacon } from '@/lib/store';
import { field, localDay, textLink } from '@/lib/clientDesk';
import { day } from '@/lib/care';
import type { Json } from '@/lib/database.types';

type Entry = {
  id: string;
  category: string;
  product: string;
  date: string;
  done: string | null;
  time: string | null;
  by: string | null;
  at: string | null;
};
type Member = {
  id: string;
  label: string;
  email: string;
  accepted: string | null;
  expires: string;
};
type Book = {
  name: string;
  species: string;
  revision: string | null;
  events: Entry[];
  members: Member[];
};
type Preview = {
  name: string;
  species?: never;
  pets: { name: string; species: string }[];
  label: string;
  expires: string;
};
type Route = { mode: 'manage' | 'view' | 'preview'; id: string };
const passKey = 'beacon.family.pass';
const pending = 'beacon.family.invitation';
const valid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

function Workspace({ route }: { route: Route }) {
  const { mode, id } = route;
  const owner = mode === 'manage';
  const [data, set] = useState<Book>();
  const [invite, preview] = useState<Preview>();
  const [loading, load] = useState(true);
  const [busy, wait] = useState(false);
  const [notice, say] = useState('');
  const [reload, refresh] = useState(0);
  const [edit, select] = useState('');

  useEffect(() => {
    let version = 0;
    function read() {
      const key = ++version;
      if (document.hidden) {
        set(undefined);
        preview(undefined);
        load(true);
        return;
      }
      const request =
        mode === 'preview'
          ? family<Preview>('review', { id })
          : family<Book>(mode, owner ? { pet: id } : { id });
      request
        .then((result) => {
          if (key !== version) return;
          if ('events' in result) set(result);
          else preview(result);
          load(false);
        })
        .catch(() => {
          if (key === version) {
            set(undefined);
            preview(undefined);
            load(false);
          }
        });
    }
    read();
    document.addEventListener('visibilitychange', read);
    window.addEventListener('pageshow', read);
    return () => {
      version++;
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('pageshow', read);
    };
  }, [id, mode, owner, reload]);
  async function act(op: string, args: Json, success: string) {
    if (busy) return;
    wait(true);
    say('');
    try {
      await family<string | boolean>(op, args);
      if (op === 'join') {
        sessionStorage.removeItem(pending);
        location.replace('/home');
        return;
      }
      if (op === 'leave') {
        location.replace('/home');
        return;
      }

      say(success);
      select('');
      refresh((x) => x + 1);
    } catch {
      say(
        'Access or care details may have changed. Check the latest timeline before trying again.',
      );
      select('');
      refresh((x) => x + 1);
    } finally {
      wait(false);
    }
  }
  if (loading) return <p role="status">Opening Family…</p>;
  if (!data && !invite)
    return (
      <Card className="space-y-3 p-5">
        <h2 className="font-bold">Family access unavailable</h2>
        <p>
          Check your connection and use the invited account. This link may have expired, been used
          or been withdrawn.
        </p>
        <button className={textLink} onClick={() => refresh((x) => x + 1)}>
          Try again
        </button>
        <button
          className={textLink}
          onClick={() => {
            sessionStorage.removeItem(pending);
            location.replace('/family');
          }}
        >
          Open my family
        </button>
        <Link href="/home" className={textLink + ' ml-4'}>
          Home
        </Link>
      </Card>
    );
  const pet = data || invite!;

  return (
    <div className="space-y-4 pb-6 text-sm leading-relaxed">
      <header className="flex items-center gap-4 rounded-3xl bg-harbor-800 p-5 text-white">
        <div
          className="grid h-20 w-20 shrink-0 place-items-center rounded-full bg-amber-100 ring-4 ring-white/10"
          aria-hidden
        >
          {invite ? (
            <HeartIcon className="h-10 w-10 fill-current text-orange-600" />
          ) : (
            <SpeciesIllustration
              species={pet.species === 'dog' || pet.species === 'cat' ? pet.species : 'other'}
              className="h-16 w-16"
            />
          )}
        </div>
        <div className="min-w-0 break-words">
          <p className="flex items-center gap-1.5 font-semibold text-harbor-100">
            <HeartIcon className="h-4 w-4" aria-hidden />
            {owner ? 'Owner' : invite ? 'You’re invited' : 'Caregiver'}{' '}
            {pet.species && ' · ' + pet.species}
          </p>
          <h2 className="my-1 font-display text-2xl font-bold leading-tight">
            {invite ? pet.name : pet.name + '’s treatments'}
          </h2>
          <p>
            {invite ? 'Help with the little routines.' : 'Caring for ' + pet.name + ' together.'}
          </p>
        </div>
      </header>
      <p role="status" className="font-bold empty:hidden">
        {notice}
      </p>
      {invite && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void act('join', { id, agree: true, review: invite }, '');
          }}
        >
          <ul>
            {invite.pets.map((p, i) => (
              <li className="py-1 font-bold" key={i}>
                {p.name} · {p.species}
              </li>
            ))}
          </ul>
          <Scope />
          <p className="break-words">
            The owner will see your updates as <strong>{invite.label}</strong>. Only accept if you
            recognise the invitation. Link expires {localDay(invite.expires)}.
          </p>
          <label className="flex gap-3">
            <input required className="h-5 w-5 shrink-0" type="checkbox" />I agree to help with the
            selected pets’ treatments.
          </label>
          <Button fullWidth loading={busy} type="submit">
            Join Family
          </Button>
          <Link
            href="/home"
            className={textLink}
            onClick={() => sessionStorage.removeItem(pending)}
          >
            Not now
          </Link>
        </form>
      )}
      {owner && data && (
        <>
          <Card className="space-y-3 p-4">
            <h3 className="font-display text-lg font-bold">Family members</h3>
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="grid h-10 w-10 place-items-center rounded-full bg-harbor-100 text-harbor-900"
              >
                <HeartIcon className="h-5 w-5" />
              </span>
              <div>
                <strong>You</strong>
                <p>Pet owner</p>
              </div>
            </div>
            <Link className={textLink} href="/family">
              Family tree &amp; invitations →
            </Link>
          </Card>
        </>
      )}
      {data && (
        <>
          {!owner && (
            <details className="rounded-2xl bg-harbor-100/50 px-4 dark:bg-stone-800">
              <summary className="cursor-pointer py-3 font-semibold">Your caregiver role</summary>
              <Scope />
            </details>
          )}
          <h3 className="font-display text-lg font-bold">Treatment timeline</h3>
          {!data.events.length && (
            <p>
              No treatments shared yet.{' '}
              {owner
                ? 'Log a treatment in Care to start.'
                : 'The owner can add a treatment in Care.'}
            </p>
          )}
          {[false, true].map((completed) => {
            const entries = data.events
              .filter((t) => !!t.done === completed)
              .sort((a, b) =>
                completed ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date),
              );
            if (!entries.length) return null;
            const Icon = completed ? CheckCircleIcon : CalendarIcon;
            return (
              <section key={String(completed)} className="space-y-2">
                <h4 className="flex items-center gap-2 font-bold">
                  <Icon aria-hidden className="h-5 w-5 text-harbor-700 dark:text-harbor-200" />
                  {completed ? 'Given' : 'Next up'} · {entries.length}
                </h4>
                {entries.map((t) => (
                  <article
                    key={t.id}
                    className="space-y-2 break-words rounded-2xl bg-white p-4 shadow-soft dark:bg-stone-800"
                  >
                    <p
                      className={
                        'font-semibold ' +
                        (!t.done && t.date < day()
                          ? 'text-amber-900 dark:text-amber-200'
                          : 'text-harbor-800 dark:text-harbor-100')
                      }
                    >
                      {t.done
                        ? 'Given'
                        : t.date < day()
                          ? 'Overdue'
                          : t.date === day()
                            ? 'Today'
                            : 'Due'}{' '}
                      · {localDay(t.done || t.date)} {t.time}
                    </p>
                    <h5 className="text-base font-bold">
                      {[t.category, t.product].filter(Boolean).join(' · ')}
                    </h5>
                    {t.at && (
                      <p className="text-ink-muted dark:text-stone-300">
                        Updated by {t.by || 'Caregiver'} ·{' '}
                        {new Date(t.at).toLocaleString('en-ZA', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    )}
                    {!owner &&
                      !t.done &&
                      (edit === t.id ? (
                        <form
                          className="space-y-3"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const f = new FormData(e.currentTarget);
                            void act(
                              'given',
                              {
                                id,
                                entry: t.id,
                                revision: data.revision,
                                date: String(f.get('date')),
                                agree: true,
                              },
                              'Recorded for the family.',
                            );
                          }}
                        >
                          <label className="block">
                            Date given
                            <input className={field} type="date" max={day()} name="date" required />
                          </label>
                          <label className="flex gap-3">
                            <input required type="checkbox" className="h-5 w-5 shrink-0" />I checked
                            this treatment was given and the date is correct.
                          </label>
                          <Button type="submit" loading={busy}>
                            Confirm given
                          </Button>
                          <button
                            className={textLink + ' ml-3'}
                            type="button"
                            onClick={() => select('')}
                          >
                            Cancel
                          </button>
                        </form>
                      ) : (
                        <Button fullWidth onClick={() => select(t.id)}>
                          Mark given
                        </Button>
                      ))}
                  </article>
                ))}
              </section>
            );
          })}
          {owner ? (
            <Link href={'/care?pet=' + id} className={textLink}>
              Manage dates in Care →
            </Link>
          ) : (
            <button
              className="min-h-11 px-2 font-semibold text-ink-muted dark:text-stone-300"
              disabled={busy}
              onClick={() => {
                if (confirm('Stop caring for this pet? Your updates will stay.'))
                  void act('leave', { id }, '');
              }}
            >
              Stop caring for this pet
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default function Family() {
  return (
    <Suspense fallback={<p role="status">Opening Family…</p>}>
      <FamilyPage />
    </Suspense>
  );
}
function JoinByLink({ token }: { token: string }) {
  const [busy, wait] = useState(false);
  const [error, fail] = useState(false);
  function finish(path: string) {
    sessionStorage.removeItem(passKey);
    location.replace(path);
  }
  return (
    <form className="space-y-4" onSubmit={async e => {
      e.preventDefault();
      if (busy) return;
      wait(true);
      try {
        await family('claim', { token, agree: true });
        finish('/home');
      } catch {
        fail(true);
        wait(false);
      }
    }}>
      <h2 className="text-xl font-bold">Join a Pet Family</h2>
      <p>Only join if you know who sent this link. You’ll be a caregiver for the pets the admin selected.
        Their details appear after you join. The admin can remove you and you can leave at any time.</p>
      <Scope />
      <p>Active members may see profile photos shared with this family. Your photo stays private unless you choose to share it.</p>
      <label className="flex min-h-11 items-center gap-3">
        <input required type="checkbox" className="h-5 w-5 shrink-0" />
        I trust the sender and agree to join as a caregiver.
      </label>
      {error && <p role="alert">Couldn’t join. Check your connection and confirm your account.
        This link may be expired, used or cancelled, or you may already belong to this family.
        Ask the admin for a new link if needed.</p>}
      <Button loading={busy}>Join Family</Button>
      <Button type="button" variant="ghost" disabled={busy} onClick={() => finish('/family')}>Cancel</Button>
    </form>
  );
}
function FamilyPage() {
  const query = useSearchParams().toString();
  const { user, ready, signedIn } = useBeacon();
  const [pass, setPass] = useState('');
  const [route, set] = useState<Route | null>();
  useEffect(() => {
    function capture() {
      const url = new URL(location.href);
      try {
        const token = url.hash.slice(1);
        if (token) {
          history.replaceState(history.state, '', '/family');
          sessionStorage.removeItem(pending);
        }
        if (token) sessionStorage.removeItem(passKey);
        const saved = sessionStorage.getItem(passKey) || '';
        setPass(!url.search && /^[a-f0-9]{64}$/.test(saved) ? saved : '');
        const mode = token
          ? 'preview'
          : url.searchParams.has('pet')
            ? 'manage'
            : url.searchParams.has('link')
              ? 'view'
              : 'preview';
        const id =
          token ||
          url.searchParams.get(mode === 'manage' ? 'pet' : 'link') ||
          sessionStorage.getItem(pending) ||
          '';
        if (valid.test(id) && mode === 'preview') sessionStorage.setItem(pending, id);
        set(valid.test(id) ? { mode, id } : null);
      } catch {
        set(null);
      }
    }
    capture();
    window.addEventListener('hashchange', capture);
    return () => window.removeEventListener('hashchange', capture);
  }, [query]);
  return (
    <AppShell back title="Pet Family" showNav={signedIn}>
      {!enabled ? (
        <p>Pet Family isn’t available yet.</p>
      ) : !ready || route === undefined ? (
        <p role="status">Checking account…</p>
      ) : !signedIn ? (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">Care for a pet together</h2>
          <p>
            {pass ? 'Sign in or create a Beacon account. After confirming your email, reopen the link if needed. You choose whether to join.' :
              'Sign in with the invited email to review this invitation. You can also create an account, confirm your email and reopen the link.'}
          </p>
          <Link className={textLink} href="/welcome?mode=login&next=family">
            Sign in
          </Link>
          {pass && <Link className={textLink + " ml-5"} href="/welcome?mode=signup&next=family">Create account</Link>}
        </div>
      ) : pass ? (
        <JoinByLink token={pass} key={user.id + pass} />
      ) : !route ? (
        <Tree key={user.id + query} owner={user.id} />
      ) : (
        <Workspace key={user.id + route.mode + route.id} route={route} />
      )}
    </AppShell>
  );
}
