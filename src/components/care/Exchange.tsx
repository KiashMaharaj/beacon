'use client';
import {Followup} from './Followup';
import { NetworkSettings, Visit } from './Network';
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
import { writeBook, readBook, type Pet } from '@/lib/care';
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
type Profile = { business: string; role: string; sector: string; town: string };
function Setup({
  save,
  busy,
  profile,
}: {
  save: (v: Profile) => void;
  busy: boolean;
  profile?: Profile;
}) {
  return (
    <form
      className="space-y-4 rounded-3xl bg-white p-5 shadow-card dark:bg-stone-900"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const get = (k: string) => String(f.get(k)).trim();
        save({
          business: get('business'),
          sector: get('sector'),
          role: get('role'),
          town: get('town'),
        });
      }}
    >
      <h2 className={title}>Set up your inbox</h2>
      <p>1. Save your details · 2. Choose a checklist · 3. Send a private link</p>
      <label className="block font-bold">
        Business name
        <Input required name="business" maxLength={90} defaultValue={profile?.business} />
      </label>
      <label className="block font-bold">
        Town or suburb
        <Input required name="town" maxLength={80} defaultValue={profile?.town} />
      </label>
      <label className="block font-bold">
        Business type
        <Select name="sector" defaultValue={profile?.sector}>
          {[...Object.keys(templates), 'Daycare', 'Shelter'].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </label>
      <label className="block font-bold">
        Your role
        <Select name="role" defaultValue={profile?.role}>
          <option>Owner</option>
          <option>Manager</option>
          <option>Authorised staff</option>
        </Select>
      </label>
      <label className="flex gap-3">
        <input required type="checkbox" />I am authorised to manage records for this business. Only
        my account can access this inbox.
      </label>
      <p className={muted}>
        Confirm your account email before requesting records. This does not verify a directory
        listing or change past requests.
      </p>
      <Button fullWidth loading={busy} type="submit">
        Save business profile
      </Button>
    </form>
  );
}
function NewRequest({
  create,
  busy,
  profile,
}: {
  profile: Profile;
  create: (draft: Draft) => void;
  busy: boolean;
}) {
  const [type, setType] = useState<Service>(
    profile.sector === 'Daycare'
      ? 'Boarding'
      : profile.sector === 'Shelter'
        ? 'Clinic'
        : (profile.sector as Service),
  );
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
        <Input readOnly value={profile.business} name="business" maxLength={90} required />
      </label>
      <label className="block font-bold">
        Owner’s email · No account needed yet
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
          defaultValue={(profile.sector === 'Shelter' && type === 'Clinic'
            ? [
                'Handover date',
                'Vaccination evidence',
                'Handling preferences',
                'Medication and care history',
              ]
            : templates[type]
          ).join('\n')}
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
        Create invitation link
      </Button>
    </form>
  );
}

function Inbox({ business, owner }: { business: boolean; owner: string }) {
  const [profile, setProfile] = useState<Profile>();
  const [editing, setEditing] = useState(false);
  const [invite, setInvite] = useState('');
  const [adding, setAdding] = useState(false);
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
  const [flags, setFlags] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [more, setMore] = useState(false);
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
        if (business) {
          const result = await client.from('provider_profiles').select('*').maybeSingle();
          if (result.error) throw result.error;
          if (n !== seq.current) return;
          setProfile(result.data ?? undefined);
        }
        const query = client
          .from('care_requests')
          .select(meta)
          .order('created_at', { ascending: false })
          .order('id')
          .range(page * 25, page * 25 + 25);
        const { data, error } = await (business
          ? query.eq('provider_id', owner)
          : query.neq('provider_id', owner));
        if (n !== seq.current) return;
        if (error) throw error;
        if (!business && client.rpc && data?.length) {
          const res = await client.rpc('care_network', {
            op: 'inbox',
            choice: data
              .slice(0, 25)
              .map((x) => x.id)
              .join(','),
          });
          if (n !== seq.current) return;
          setFlags((res.data ?? {}) as Record<string, string>);
        }
        setMore((data?.length ?? 0) > 25);
        setRows(data?.slice(0, 25) ?? []);
      }
      setLoaded(true);
    } catch {
      if (n === seq.current)
        setError('Could not refresh the inbox. Check your connection and try again.');
    }
  }, [business, owner, client, page]);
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
  useEffect(() => {
    if (!loaded || business || !rows.length || mode !== 'list') return;
    const id = location.hash.slice(1);
    if (/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)) {
      history.replaceState(history.state, '', '/requests');
      open(id);
    }
    // Only consume the link once, after the authorised list loads.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, business, rows, mode]);
  function reset() {
    setAdding(false);
    setEditing(false);
    setInvite('');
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
      {business && client && loaded && mode === 'list' && (!profile || editing) && (
        <Setup
          profile={profile}
          busy={busy}
          save={(values) =>
            void run(async () => {
              const table = client.from('provider_profiles');
              const { error } = await (
                profile ? table.update(values).eq('account', owner) : table.insert(values)
              )
                .select()
                .single();
              if (error) throw error;
            }, 'Profile saved. Choose New request to customise your first checklist.')
          }
        />
      )}
      {business && profile && mode === 'list' && !editing && (
        <Card className="p-4">
          <strong>
            {profile.business} · {profile.town}
          </strong>
          <p>
            {profile.sector} · {profile.role}
          </p>
          <button className="py-3 font-bold underline" onClick={() => setEditing(true)}>
            Edit business profile
          </button>

          <p>
            {rows.length} active on this page ·{' '}
            {new Set(rows.map((r) => r.owner_id).filter(Boolean)).size} submitting owners
          </p>
        </Card>
      )}
      {mode === 'list' && (
        <>
          {(!business || (profile && !editing)) && (
            <section className="flex flex-wrap items-center justify-between gap-2 border-b pb-3 dark:border-stone-700">
              <h2 className={title}>{business ? 'Visit preparation' : 'Personal records'}</h2>
              <Button
                variant="secondary"
                disabled={busy || (business && (!client || !profile || editing))}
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
          )}
          {!client && <p>Demo mode · Sign in on the live site to exchange records.</p>}
          {business && profile && !editing && (
            <div className="grid grid-cols-3 divide-x rounded-xl border py-3 text-center dark:divide-stone-700 dark:border-stone-700">
              {[
                ['To review', review.length],
                ['Reviewed', rows.filter((r) => r.stage === 'Reviewed').length],
                ['Resubmitted', rows.filter((r) => r.revisions > 1).length],
              ].map(([label, n]) => (
                <div className="px-1" key={label}>
                  <strong className="block text-2xl">{n}</strong>
                  <span className="text-[13px]">{label}</span>
                </div>
              ))}
            </div>
          )}
          {business && profile && !editing && (
            <details>
              <summary className="font-bold">Manage listing &amp; loyalty</summary>
              <NetworkSettings business />
            </details>
          )}
          {business && profile && stats.total > 0 && !editing && (
            <details className="border-t dark:border-stone-700">
              <summary className="font-bold">
                First review{' '}
                {stats.total > 0
                  ? '· ' + stats.complete + ' of ' + stats.total + ' complete'
                  : '· Awaiting reviews'}
              </summary>
              <p className="pb-4 text-sm">
                {stats.followUps} required a follow-up. Counts only displayed active requests that
                reached a review. Expired and revoked requests drop out.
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
              ? 'Open a pending request to copy its invitation. Send only to the agreed address.'
              : 'Ignore unexpected requests. Check the sender independently before sharing.'}
          </p>
          {(page > 0 || more) && (
            <div className="flex items-center justify-between">
              <Button
                variant="outline"
                size="sm"
                disabled={busy || !loaded || page === 0}
                onClick={() => {
                  setFilter('All');
                  setRows([]);
                  setPage(page - 1);
                }}
              >
                Previous
              </Button>
              <span className="text-sm">Page {page + 1}</span>
              <Button
                variant="outline"
                size="sm"
                disabled={busy || !loaded || !more}
                onClick={() => {
                  setFilter('All');
                  setRows([]);
                  setPage(page + 1);
                }}
              >
                Next
              </Button>
            </div>
          )}
          {rows.length > 0 && (
            <Select
              aria-label="Filter this page by status"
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
                {!expiry(r) && flags[r.id] && ' · ' + flags[r.id]}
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
            profile && (
              <NewRequest
                profile={profile}
                busy={busy}
                create={(draft) =>
                  void run(async () => {
                    const { data, error } = await client!
                      .from('care_requests')
                      .insert(draft)
                      .select('*')
                      .single();
                    if (data) {
                      setActive(data);
                      setMode('detail');
                      window.scrollTo(0, 0);
                    }
                    if (error) throw error;
                  })
                }
              />
            )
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
            <Visit key={active.id} business={business} request={active} />
            {active.stage==="Reviewed"&&!expiry(active)&&active.service!=="Insurance"&&<Followup key={"date"+active.id} business={business} request={active} pets={pets}/> }
            {business && active.stage === 'Requested' && (
              <div className="space-y-3 rounded-2xl bg-harbor-50 p-4 text-harbor-900">
                <h3 className="font-extrabold">Send the invitation</h3>
                <p>
                  Copy this link into a private message to the address above. They can register or
                  log in using that email. No email has been sent. Once accepted, use My requests
                  for updates.
                </p>
                <Input
                  aria-label="Invitation link"
                  readOnly
                  value={location.origin + '/invite#' + active.id}
                  onFocus={(e) => e.target.select()}
                />
                <Button
                  fullWidth
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(location.origin + '/invite#' + active.id);
                      setInvite('Copied. Send it privately.');
                    } catch {
                      setInvite('Select the link above and copy manually.');
                    }
                  }}
                >
                  Copy invitation link
                </Button>
                <p role="status">{invite}</p>
              </div>
            )}
            {!business && (
              <p className="rounded-2xl bg-orange-100 p-3 text-sm text-orange-950">
                Businesses enter their own names. Confirm the recipient’s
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
                {pets.length > 0 && !adding && (
                  <button className="py-3 font-bold underline" onClick={() => setAdding(true)}>
                    Add another pet
                  </button>
                )}
                {!pets.length || adding ? (
                  <form
                    className="space-y-4 rounded-3xl border p-5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      void run(async () => {
                        const book = await readBook(owner);
                        if (!book.cloud || book.pending) throw Error();
                        const next: Pet = {
                          id: crypto.randomUUID(),
                          name: String(f.get('name')).trim(),
                          species: f.get('species') as Pet['species'],
                          birth: '',
                          breed: '',
                          colour: '',
                          chip: '',
                          clinic: '',
                          events: [],
                        };
                        const saved = await writeBook(owner, book, [...book.pets, next]);
                        setPets(saved.pets);
                        setPet(next.id);
                        setAdding(false);
                      });
                    }}
                  >
                    <h3 className={title}>Start with a pet ID</h3>
                    <p>
                      Saved privately to your account. Add photos and answers next. If you have
                      browser-only records, finish importing them in{' '}
                      <Link className="underline" href="/care">
                        My pets
                      </Link>{' '}
                      first.
                    </p>
                    <label className="block">
                      Pet name
                      <Input name="name" maxLength={60} required />
                    </label>
                    <label className="block">
                      Species
                      <Select name="species">
                        <option value="dog">Dog</option>
                        <option value="cat">Cat</option>
                        <option value="other">Other</option>
                      </Select>
                    </label>
                    <Button type="submit" loading={busy}>
                      Save pet and continue
                    </Button>
                    {adding && (
                      <button type="button" onClick={() => setAdding(false)}>
                        Cancel
                      </button>
                    )}
                  </form>
                ) : (
                  <Composer
                    initial={pet}
                    pets={pets}
                    busy={busy}
                    request={active}
                    send={(packet) => change({ stage: 'Submitted', packet })}
                  />
                )}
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
