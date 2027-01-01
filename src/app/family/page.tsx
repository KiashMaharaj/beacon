'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { QRCodeSVG } from 'qrcode.react';
import { enabled, family } from '@/components/care/FamilyStrip';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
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
type Book = { name: string; species: string; revision: string | null; events: Entry[]; members: Member[] };
type Preview = { name: string; species: string; label: string; expires: string };
type Route = { mode: 'manage' | 'view' | 'preview'; id: string };
const pending = 'beacon.family.invitation';
const valid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

function Scope() {
  return (
    <div className="space-y-1 rounded-2xl bg-harbor-100/60 p-4 text-sm leading-relaxed dark:bg-harbor-900">
      <strong>Caregiver access</strong>
      <p>
        See this pet’s name, species and past and future treatment labels and dates. Mark a
        scheduled treatment given. The owner sees who updated it and when.
      </p>
      <p>
        Keep personal details out of treatment labels. Photos, notes, documents, providers and
        contact details stay private. Access continues until either person ends it.
      </p>
    </div>
  );
}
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
  const [share, show] = useState('');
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
          ? family<Preview>(mode, { id })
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
      const result = await family<string | boolean>(op, args);
      if (op === 'accept') {
        sessionStorage.removeItem(pending);
        location.replace('/family?link=' + id);
        return;
      }
      if (op === 'leave') {
        location.replace('/home');
        return;
      }
      show(op === 'invite' ? String(result) : '');
      say(success);
      select('');
      refresh((x) => x + 1);
    } catch {
      say(
        op === 'invite'
          ? 'Check the email and nickname. Use a different name for each person. An invitation may already exist or the limit may be reached.'
          : 'Access or care details may have changed. Check the latest timeline before trying again.',
      );
      if (op !== 'invite') select('');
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
        <Link href="/home" className={textLink + ' ml-4'}>
          Home
        </Link>
      </Card>
    );
  const pet = data || invite!;
  const url = location.origin + '/family#' + share;
  return (
    <div className="space-y-4 text-sm leading-relaxed">
      <header className="rounded-3xl bg-harbor-800 p-5 text-white">
        <p>
          {owner ? 'Your pet' : invite ? 'You’re invited' : 'Shared with you'} · {pet.species}
        </p>
        <h2 className="break-words font-display text-2xl font-bold">{pet.name}</h2>
        {owner && <p>Share the little routines that keep your pet well.</p>}
      </header>
      <p role="status" className="font-bold empty:hidden">
        {notice}
      </p>
      {invite && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void act('accept', { id, agree: true, name: invite.name, species: invite.species }, '');
          }}
        >
          <Scope />
          <p className="break-words">
            The owner will see your updates as <strong>{invite.label}</strong>. Only accept if you
            recognise the invitation. Link expires {localDay(invite.expires)}.
          </p>
          <label className="flex gap-3">
            <input required className="h-5 w-5 shrink-0" type="checkbox" />I agree to help with this
            pet’s treatments.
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
          {data.members.map((m) => (
            <Card key={m.id} className="break-words p-4">
              <strong>
                {m.label} · {m.accepted ? 'Caregiver' : 'Invited'}
              </strong>
              <p>{m.email}</p>
              {!m.accepted && (
                <>
                  <p>Accept by {localDay(m.expires)}</p>
                  <button className={textLink} onClick={() => show(m.id === share ? '' : m.id)}>
                    {m.id === share ? 'Hide link' : 'Show link & QR'}
                  </button>
                  {share === m.id && (
                    <div className="space-y-2">
                      <QRCodeSVG
                        value={url}
                        size={164}
                        marginSize={4}
                        title="Private Family invitation"
                      />
                      <input
                        aria-label="Private invitation link"
                        readOnly
                        value={url}
                        className={field}
                        onFocus={(e) => e.target.select()}
                      />
                      <button
                        className={textLink}
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(url);
                            say('Link copied. Share it privately.');
                          } catch {
                            say('Select the link above and copy it manually.');
                          }
                        }}
                      >
                        Copy link
                      </button>
                    </div>
                  )}
                </>
              )}
              <div>
                <button
                  className="min-h-11 font-bold underline"
                  disabled={busy}
                  onClick={() => {
                    if (
                      confirm(
                        'End Family access for ' + m.label + '? Recorded treatments will stay.',
                      )
                    )
                      void act('revoke', { id: m.id }, 'Family access ended.');
                  }}
                >
                  {m.accepted ? 'Revoke access' : 'Cancel invitation'}
                </button>
              </div>
            </Card>
          ))}
          {edit === 'new' ? (
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void act(
                  'invite',
                  {
                    pet: id,
                    email: String(f.get('email')),
                    label: String(f.get('label')),
                    agree: true,
                  },
                  'Private link ready. Send it yourself or show the QR code.',
                );
              }}
            >
              <Scope />
              <label className="block">
                Their Beacon email
                <input type="email" name="email" className={field} maxLength={254} required />
              </label>
              <label className="block">
                Nickname for their updates
                <input name="label" className={field} maxLength={30} required />
              </label>
              <p>
                Only the matching confirmed account can join. Share the link yourself within seven
                days.
              </p>
              <label className="flex gap-3">
                <input type="checkbox" className="h-5 w-5 shrink-0" required />I agree to share this
                pet’s treatment timeline with this person.
              </label>
              <Button type="submit" fullWidth loading={busy}>
                Create private link
              </Button>
              <button className={textLink} type="button" onClick={() => select('')}>
                Cancel
              </button>
            </form>
          ) : (
            <Button
              fullWidth
              onClick={() => {
                select('new');
                show('');
                say('');
              }}
            >
              Invite a caregiver
            </Button>
          )}
        </>
      )}
      {data && (
        <>
          {!owner && (
            <details>
              <summary className={textLink + ' cursor-pointer'}>What can I do?</summary>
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
          <div className="divide-y divide-stone-200 dark:divide-stone-700">
            {[...data.events]
              .sort(
                (a, b) =>
                  Number(!!a.done) - Number(!!b.done) ||
                  (a.done ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)),
              )
              .map((t) => (
                <article key={t.id} className="space-y-1 break-words py-3">
                  <p>
                    {t.done ? 'Given' : t.date < day() ? 'Overdue' : 'Due'} ·{' '}
                    {localDay(t.done || t.date)} {t.time}
                  </p>
                  <h4 className="text-base font-bold">
                    {[t.category, t.product].filter(Boolean).join(' · ')}
                  </h4>
                  {t.at && (
                    <p>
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
                      <button className={textLink} onClick={() => select(t.id)}>
                        Mark given
                      </button>
                    ))}
                </article>
              ))}
          </div>
          {owner ? (
            <Link href={'/care?pet=' + id} className={textLink}>
              Manage dates in Care →
            </Link>
          ) : (
            <button
              className={textLink}
              disabled={busy}
              onClick={() => {
                if (confirm('Leave this pet’s family? Your updates will stay.'))
                  void act('leave', { id }, '');
              }}
            >
              Leave family
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default function Family() {
  const { user, ready, signedIn } = useBeacon();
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
  }, []);
  return (
    <AppShell title="Pet Family" showNav={signedIn}>
      {!enabled ? (
        <p>Pet Family isn’t available yet.</p>
      ) : !ready || route === undefined ? (
        <p role="status">Checking account…</p>
      ) : !route ? (
        <Link className={textLink} href="/care">
          Choose a pet in Care
        </Link>
      ) : !signedIn ? (
        <div className="space-y-4">
          <h2 className="text-xl font-bold">Care for a pet together</h2>
          <p>
            Sign in with the invited email to review this invitation. You can also create an
            account, confirm your email and reopen the link.
          </p>
          <Link className={textLink} href="/welcome?mode=login&next=family">
            Sign in
          </Link>
        </div>
      ) : (
        <Workspace key={user.id + route.mode + route.id} route={route} />
      )}
    </AppShell>
  );
}
