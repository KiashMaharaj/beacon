'use client';
import Link from 'next/link';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Guard } from '@/components/layout/Guard';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select, Textarea } from '@/components/ui/Field';
import { firstReview } from '@/lib/intake';
import { useBeacon } from '@/lib/store';
import { getBrowserClient } from '@/lib/supabase/client';
import { readBook, type Pet } from '@/lib/care';
import { templates, packetSchema, type Service, type RequestRow } from '@/lib/intake';
import { Composer, Preview } from './Packet';

const meta =
  'id,provider_id,provider_email,owner_email,owner_id,business,service,items,created_at,expires_at,stage,feedback,submitted_at,reviewed_at,revisions';
type Summary = Omit<RequestRow, 'packet'>;
const date = (s: string) =>
  new Date(s).toLocaleString('en-ZA', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
const title = 'text-xl font-extrabold tracking-tight';
const muted = 'text-sm text-ink-muted dark:text-stone-300';
const expiry = (r: Summary) => Date.parse(r.expires_at) <= Date.now();
type Draft = { business: string; service: Service; owner_email: string; items: string[] };
function NewRequest({ create, busy }: { create: (draft: Draft) => void; busy: boolean }) {
  const [type, setType] = useState<Service>('Clinic');
  const [error, setError] = useState('');
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const items = String(f.get('items'))
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean);
        const business = String(f.get('business')).trim();
        if (!business || items.length < 1 || items.length > 8 || items.some((x) => x.length > 90)) {
          setError('Add a business name and one to eight lines of up to 90 characters each.');
          return;
        }
        create({
          business,
          service: type,
          owner_email: String(f.get('email')).trim().toLowerCase(),
          items,
        });
      }}
    >
      <h2 className={title}>Request a pet record</h2>
      <label className="block font-bold">
        Business name
        <Input name="business" maxLength={90} required />
      </label>
      <label className="block font-bold">
        Owner’s Beacon email
        <Input type="email" maxLength={254} name="email" required />
      </label>
      <label className="block font-bold">
        Service
        <Select value={type} onChange={(e) => setType(e.target.value as Service)}>
          {Object.keys(templates).map((t) => (
            <option key={t}>{t}</option>
          ))}
        </Select>
      </label>
      <label className="block font-bold">
        Requested items · one per line
        <Textarea
          name="items"
          rows={5}
          key={type}
          defaultValue={templates[type].join('\n')}
          required
        />
      </label>
      <p className={muted}>
        The owner will see your business name and account email. Request only the records needed for
        this visit. Never ask for passwords, bank details or personal identity documents.
      </p>
      <label className="flex items-start gap-3">
        <input type="checkbox" required className="mt-1 h-5 w-5 shrink-0" />I have permission to
        contact this owner and checked the email address.
      </label>
      {error && <p role="alert">{error}</p>}
      <Button fullWidth type="submit" loading={busy}>
        Create in-app request
      </Button>
    </form>
  );
}

function Inbox({ business, owner }: { business: boolean; owner: string }) {
  const [rows, setRows] = useState<Summary[]>([]);
  const [pets, setPets] = useState<Pet[]>([]);
  const [purpose, setPurpose] = useState<Service>();
  const [pet, setPet] = useState('');
  const [active, setActive] = useState<RequestRow>();
  const [mode, setMode] = useState<'list' | 'new' | 'detail'>('list');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState('All');
  const seq = useRef(0);
  const [client] = useState(() => getBrowserClient());
  const load = useCallback(async () => {
    const n = ++seq.current;
    setLoaded(false);
    try {
      if (!business) {
        const book = await readBook(owner);
        if (n !== seq.current) return;
        setPets(book.pets);
        setLoaded(true);
      }
      if (client) {
        const query = client
          .from('care_requests')
          .select(meta)
          .order('created_at', { ascending: false });
        const { data, error } = await (business
          ? query.eq('provider_id', owner)
          : query.neq('provider_id', owner));
        if (n !== seq.current) return;
        if (error) throw error;
        setRows(data ?? []);
      }
      setLoaded(true);
    } catch {
      if (n === seq.current)
        setError('Could not refresh the inbox. Check your connection and try again.');
    }
  }, [business, owner, client]);
  useEffect(() => {
    const target = new URLSearchParams(location.search).get('pet');
    if (!business && (target || new URLSearchParams(location.search).has('create'))) {
      const selected = new URLSearchParams(location.search).get('purpose');
      setPurpose((Object.keys(templates) as Service[]).find((key) => key === selected));
      setPet(target ?? '');
      setMode('new');
    }
    void load();
    const invalidate = () => {
      seq.current += 1;
    };
    return invalidate;
  }, [load, business]);
  useEffect(() => {
    if (!active || !business) return;
    let stopped = false;
    const close = async () => {
      const state = await client
        ?.from('care_requests')
        .select('stage,revisions')
        .eq('id', active.id)
        .maybeSingle();
      if (stopped) return;
      if (
        expiry(active) ||
        !state?.data ||
        state.data.revisions !== active.revisions ||
        state.data.stage !== active.stage
      ) {
        setActive(undefined);
        setMode('list');
        void load();
      }
    };
    const timer = setTimeout(close, Math.max(0, Date.parse(active.expires_at) - Date.now() + 100));
    const poll = setInterval(close, 30000);
    window.addEventListener('focus', close);
    return () => {
      stopped = true;
      clearInterval(poll);
      clearTimeout(timer);
      window.removeEventListener('focus', close);
    };
  }, [active, business, load, client]);
  function reset() {
    setActive(undefined);
    setMode('list');
    setFeedback('');
    setMessage('');
    setError('');
    setFilter('All');
    if (location.search) window.history.replaceState(window.history.state, '', location.pathname);
    window.scrollTo(0, 0);
  }
  async function run(action: () => Promise<void>, notice = '') {
    if (busy || !client) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      if (notice) {
        reset();
        setMessage(notice);
        await load();
      }
    } catch {
      setError(
        'Could not complete this action. Check the account email and refresh the inbox in case this request has changed or expired.',
      );
      window.scrollTo(0, 0);
    } finally {
      setBusy(false);
    }
  }
  function open(id: string) {
    void run(async () => {
      const { data, error } = await client!.from('care_requests').select('*').eq('id', id).single();
      if (error || !data) throw error;
      setActive(data);
      setFeedback('');
      setMode('detail');
      window.scrollTo(0, 0);
    });
  }
  function change(values: { stage: string; feedback?: string; packet?: RequestRow['packet'] }) {
    if (!active) return;
    void run(
      async () => {
        const { error } = await client!
          .from('care_requests')
          .update(values)
          .eq('id', active.id)
          .eq('stage', active.stage)
          .eq('revisions', active.revisions)
          .select('id')
          .single();
        if (error) throw error;
      },
      values.stage === 'Submitted'
        ? 'Selected records shared. You can revoke access from this inbox.'
        : 'Review saved. The owner can see your response in Beacon.',
    );
  }
  function remove() {
    if (
      !active ||
      !confirm(
        'Delete this request and any attached snapshot for both accounts? This cannot remove copies already saved.',
      )
    )
      return;
    void run(async () => {
      const { error } = await client!
        .from('care_requests')
        .delete()
        .eq('id', active.id)
        .eq('stage', active.stage)
        .select('id')
        .single();
      if (error) throw error;
    }, 'Request removed.');
  }
  const snapshot = packetSchema.safeParse(active?.packet);
  const stats = firstReview(rows);
  const review = rows.filter((r) => r.stage === 'Submitted');
  const list = rows.filter((r) => filter === 'All' || r.stage === filter);
  return (
    <div className="space-y-4 break-words pb-4">
      {mode !== 'list' && (
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            reset();
            void load();
          }}
        >
          ← Back to inbox
        </Button>
      )}
      {message && (
        <p role="status" className="rounded-2xl bg-harbor-100 p-4 text-harbor-900">
          {message}
        </p>
      )}
      {error && (
        <p role="alert" className="rounded-2xl bg-rose-100 p-4 text-rose-900">
          {error}
        </p>
      )}
      {mode === 'list' && (
        <>
          <section className="pet-passport space-y-3 rounded-3xl bg-harbor-800 p-6 text-white">
            <p className="text-xs font-bold uppercase tracking-widest">
              {business ? 'Beacon for business · Free pilot' : 'Private sharing'}
            </p>
            <h2 className="text-3xl font-extrabold tracking-tight">
              {business ? 'Records before arrival' : 'From vet notes to one PDF'}
            </h2>
            <p>
              {business
                ? 'Ask for the documents you need, review them together and flag what’s missing.'
                : 'Pick a visit or claim. Reuse your pet’s details, add photos and check for gaps before sharing. Your recipient doesn’t need Beacon.'}
            </p>
            <Button
              variant="secondary"
              disabled={busy || (business && !client)}
              onClick={() => {
                setMode('new');
                setMessage('');
                setError('');
                setPurpose(undefined);
                setPet('');
              }}
            >
              {business ? 'New request' : 'Create a record pack →'}
            </Button>
          </section>
          {!client && <p>Demo mode · Sign in on the live site to exchange records.</p>}
          {business && (
            <div className="grid grid-cols-3 gap-2 text-center">
              {[
                ['To review', review.length],
                ['Reviewed', rows.filter((r) => r.stage === 'Reviewed').length],
                ['Resubmitted', rows.filter((r) => r.revisions > 1).length],
              ].map(([label, n]) => (
                <Card className="px-1 py-4" key={label}>
                  <strong className="block text-2xl">{n}</strong>
                  <span className="text-[13px]">{label}</span>
                </Card>
              ))}
            </div>
          )}
          {business && (
            <details className="rounded-2xl bg-harbor-50 px-4 text-harbor-900">
              <summary className="font-bold">
                First review{' '}
                {stats.total > 0
                  ? '· ' + stats.complete + ' of ' + stats.total + ' complete'
                  : '· Awaiting reviews'}
              </summary>
              <p className="pb-4 text-sm">
                {stats.followUps} required a follow-up. Counts only active requests that reached a
                review. Expired and revoked requests drop out.
              </p>
            </details>
          )}
          <div className="flex items-center justify-between">
            <h2 className={title}>{business ? 'Active requests' : 'My requests'}</h2>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                setError('');
                void load();
              }}
            >
              Refresh
            </Button>
          </div>
          <p className={muted}>
            In-app only. No emails are sent. Provider access lasts seven days from creation.{' '}
            {business
              ? 'Ask the owner to open Profile → My record requests.'
              : 'Ignore unexpected requests. Check the sender independently before sharing.'}
          </p>
          {rows.length > 0 && (
            <Select
              aria-label="Filter by status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              {['All', 'Requested', 'Submitted', 'Needs information', 'Reviewed'].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </Select>
          )}
          {!loaded && !error && <p>Opening inbox…</p>}
          {loaded && !list.length && (
            <Card className="p-5">
              {filter === 'All' ? 'No requests yet.' : 'No matching requests.'}
            </Card>
          )}
          {list.map((r) => (
            <button
              disabled={busy}
              key={r.id}
              onClick={() => open(r.id)}
              className="block w-full rounded-3xl border border-harbor-200 bg-white p-5 text-left dark:bg-stone-900"
            >
              <span className="inline-block rounded-full bg-harbor-100 px-3 py-1 text-sm font-bold text-harbor-900">
                {expiry(r) ? 'Expired' : r.stage}
              </span>
              <strong className="mt-2 block">
                {r.business} · {r.service}
              </strong>
              <span className="block">{business ? r.owner_email : r.provider_email}</span>
              <span className={muted}>Requested {date(r.created_at)} · Open →</span>
            </button>
          ))}
          <Link
            href={business ? '/requests' : '/business'}
            className="block py-3 font-bold underline"
          >
            {business ? 'Open my personal requests' : 'Open the business inbox'}
          </Link>
        </>
      )}
      {mode === 'new' && (
        <div className={business ? 'rounded-3xl bg-white p-5 shadow-card dark:bg-stone-900' : ''}>
          {business ? (
            <NewRequest
              busy={busy}
              create={(draft) =>
                void run(async () => {
                  const { error } = await client!.from('care_requests').insert(draft);
                  if (error) throw error;
                }, 'Request created. Ask the owner to sign in with the email you entered and open Profile → My record requests. No email was sent.')
              }
            />
          ) : loaded ? (
            <Composer pets={pets} initial={pet} initialService={purpose} busy={busy} />
          ) : (
            <p>Loading profiles…</p>
          )}
        </div>
      )}
      {mode === 'detail' && active && (
        <>
          <Card className="space-y-3 p-5">
            <p className={muted}>
              {active.service} · {active.stage}
            </p>
            <h2 className={title}>{active.business}</h2>
            <p>{business ? active.owner_email : active.provider_email}</p>
            {!business && (
              <p className="rounded-2xl bg-orange-100 p-3 text-sm text-orange-950">
                Businesses enter their own names. Beacon has not verified this sender. Confirm their
                email directly before sharing.
              </p>
            )}
            <p className={muted}>Provider access ends {date(active.expires_at)}</p>
            {business && active.submitted_at && (
              <p className={muted}>
                Submission {active.revisions} · {date(active.submitted_at)}
              </p>
            )}
            <strong className="block">Requested items</strong>
            <ul className="list-disc space-y-1 pl-5">
              {active.items.map((item, i) => (
                <li key={i}>{item}</li>
              ))}
            </ul>
            {active.feedback && (
              <p className="rounded-xl bg-harbor-100 p-3 text-harbor-900">
                Provider note · {active.feedback}
              </p>
            )}
            {active.stage === 'Reviewed' && (
              <p>
                Review complete. Contact the business directly for any booking or claim decision.
              </p>
            )}
          </Card>
          {active.packet !== null &&
            (snapshot.success ? (
              <Preview data={snapshot.data} />
            ) : (
              <p role="alert">The submitted record could not be displayed. Ask for a new copy.</p>
            ))}
          {!expiry(active) &&
            !business &&
            ['Requested', 'Needs information'].includes(active.stage) && (
              <div className="space-y-4">
                {active.stage === 'Needs information' && (
                  <p>Choose all items again. A new submission replaces the previous copy.</p>
                )}
                <Composer
                  pets={pets}
                  busy={busy}
                  request={active}
                  send={(packet) => change({ stage: 'Submitted', packet })}
                />
              </div>
            )}
          {business && active.stage === 'Submitted' && (
            <Card className="space-y-3 p-4">
              <label className="block font-bold">
                Feedback to owner
                <Textarea
                  maxLength={240}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Specify any missing items"
                />
              </label>
              <Button
                fullWidth
                disabled={busy || !snapshot.success}
                onClick={() => change({ stage: 'Reviewed', feedback: feedback.trim() })}
              >
                Mark reviewed
              </Button>
              <Button
                fullWidth
                variant="outline"
                disabled={busy || !feedback.trim()}
                onClick={() => change({ stage: 'Needs information', feedback: feedback.trim() })}
              >
                Request more information
              </Button>
            </Card>
          )}
          {(!business || active.stage === 'Requested') && (
            <Button disabled={busy} variant="outline" fullWidth onClick={remove}>
              {business
                ? 'Cancel request'
                : active.stage === 'Requested'
                  ? 'Decline and delete'
                  : 'Revoke and delete'}
            </Button>
          )}
        </>
      )}
    </div>
  );
}
export function Exchange({ business = false }: { business?: boolean }) {
  const { user, isLive } = useBeacon();
  return (
    <Guard>
      <AppShell title={business ? 'Business inbox' : 'My record requests'}>
        {(!isLive || user.id !== 'demo-user') && (
          <Inbox key={user.id} business={business} owner={user.id} />
        )}
      </AppShell>
    </Guard>
  );
}
