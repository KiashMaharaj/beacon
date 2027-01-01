'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { loginPath } from '@/lib/destinations';
import { speciesLabel } from '@/lib/format';
import { getBrowserClient } from '@/lib/supabase/client';

type Preview = {
  kind: 'found' | 'missing';
  species: string;
  name: string;
  province: string;
  days: number;
  jpg: string | null;
};
type Review = Preview & { ticket: string; published: boolean; expires?: string; pending?: boolean };
const provinces = ['Eastern Cape', 'Free State', 'Gauteng', 'KwaZulu-Natal', 'Limpopo',
  'Mpumalanga', 'Northern Cape', 'North West', 'Western Cape'];
const action = 'flex min-h-12 w-full items-center justify-center rounded-2xl bg-harbor-800 px-4 py-3 text-center font-bold text-white disabled:opacity-60 dark:bg-harbor-100 dark:text-harbor-900';
const field = 'mt-1 block min-h-12 w-full rounded-xl border bg-transparent px-3 text-base dark:bg-stone-900';

function Snapshot({ value: v }: { value: Preview }) {
  const species = speciesLabel(v.species);
  return (
    <article className="overflow-hidden rounded-3xl border border-current/10 bg-white dark:bg-stone-900">
      {v.jpg && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={'data:image/jpeg;base64,' + v.jpg} alt={v.name || species}
          className="aspect-[4/3] w-full bg-stone-100 object-contain dark:bg-black" />
      )}
      <div className="space-y-1 p-5">
        <p className="text-sm font-bold">{v.kind === 'found' ? 'Found' : 'Missing'} · {species}</p>
        {v.name && <h2 className="break-words font-display text-2xl font-bold">{v.name}</h2>}
        <p>{v.province} · Reported {v.days === 0 ? 'under a day ago' : v.days + (v.days === 1 ? ' day ago' : ' days ago')}</p>
      </div>
    </article>
  );
}

export function GuestPreview({ id }: { id: string }) {
  const [value, set] = useState<Preview | null>(null);
  const [status, message] = useState('Checking report…');
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let generation = 0;
    function clear() {
      generation++;
      set(null);
      message('Checking report…');
    }
    async function check() {
      clear();
      if (document.hidden) return;
      const current = generation;
      try {
        const result = await getBrowserClient()?.rpc('guest_report_preview', { target: id });
        if (current !== generation) return;
        if (result?.status === 429) {
          message('Could not open this busy link. Please wait a minute and try again.');
          return;
        }
        if (!result || result.error) throw Error();
        if (result.data) set(result.data as Preview);
        else message('No public preview is available for this link.');
      } catch {
        if (current === generation) message('Could not check this link. Please try again.');
      }
    }
    void check();
    window.addEventListener('pagehide', clear);
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      generation++;
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('pageshow', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [id, attempt]);
  return (
    <main className="mx-auto max-w-md space-y-5 p-5">
      <h1 className="font-display text-xl font-bold">Beacon · Lost &amp; found</h1>
      {value ? <Snapshot value={value} /> : <p role="status">{status}</p>}
      {status.startsWith('Could') && <button className="min-h-11 underline" onClick={() => retry(attempt + 1)}>Try again</button>}
      <Link className={action} href={loginPath('/pets/' + id)}>Sign in to view details or report a sighting</Link>
      {value && <p className="text-sm">Keep exact locations and phone numbers private. Arrange any handover in a safe place.</p>}
    </main>
  );
}

export function PreviewControls({ id }: { id: string }) {
  const [open, toggle] = useState(false);
  const [review, show] = useState<Review | null>(null);
  const [busy, wait] = useState(false);
  const [message, say] = useState('');
  const [label, name] = useState('');
  const [region, province] = useState('');
  const [consent, agree] = useState(false);

  async function change(op: 'review' | 'publish' | 'withdraw', prepare = false) {
    wait(true);
    agree(false);
    say('');
    try {
      const client = getBrowserClient();
      if (!client) throw Error();
      if (prepare) {
        const image = await fetch('/api/report-photo/' + id + '?view=card', { cache: 'no-store' });
        if (!image.ok) throw Error();
        await image.arrayBuffer();
      }
      if (op !== 'review') {
        const { error } = await client.rpc('manage_report_preview', {
          target: id, op, expected: review?.ticket, label: label.trim(), region,
          consent_v1: op === 'publish' && consent,
        });
        if (error) throw error;
        if (op === 'withdraw') {
          show(null);
          say('Preview turned off. Members can still see the report.');
          return;
        }
      }
      const { data, error } = await client.rpc('manage_report_preview', { target: id, op: 'review' });
      if (error || !data) throw Error();
      const next = data as Review;
      show(next);
      name(next.published ? next.name : '');
      province(next.published ? next.province : '');
      if (op === 'publish' && !next.published) throw Error();
    } catch {
      show(null);
      say('Could not confirm the current preview. Reload its status or turn it off.');
    } finally {
      wait(false);
    }
  }
  return (
    <section className="my-4 rounded-2xl border border-current/15 p-4 text-sm">
      <button className="flex min-h-11 w-full items-center justify-between gap-3 text-left font-bold"
        aria-expanded={open} disabled={busy} onClick={() => {
          if (!open) void change('review');
          toggle(!open);
        }}>
        Public link preview <span className="underline">{open ? 'Close' : 'Review'}</span>
      </button>
      {open && <div className="space-y-4">
        <p role="status">{busy ? 'Checking preview…' : message || (review?.published ?
          'Public until ' + new Date(review.expires!).toLocaleString('en-ZA') : 'Public preview off')}</p>
        {!busy && review && !review.pending && <>
          {!review.published && <>
            <label className="block">Pet name only (optional)
              <input className={field} maxLength={28} value={label} onChange={e => { name(e.target.value); agree(false); }} />
            </label>
            <label className="block">Report province
              <select className={field} value={region} onChange={e => { province(e.target.value); agree(false); }}>
                <option value="">Choose province</option>
                {provinces.map(p => <option key={p}>{p}</option>)}
              </select>
            </label>
          </>}
          <Snapshot value={{ ...review, name: label.trim(), province: region || 'Province' }} />
          <p>Anyone with this link, including past recipients, can view and copy this preview. Editing or closing the report turns it off. Copies cannot be recalled.</p>
          {!review.published && <>
            <label className="flex min-h-11 items-start gap-3">
              <input type="checkbox" className="h-5 w-5 shrink-0" checked={consent} onChange={e => agree(e.target.checked)} />
              I approve this exact preview for seven days. I checked for faces, tags, addresses and other private details.
            </label>
            {label.trim().match(/[^A-Za-zÀ-ÖØ-öø-ÿ '-]/) && <p>Use letters, spaces, hyphens or apostrophes only.</p>}
            <button className={action} disabled={!consent || !region || /[^A-Za-zÀ-ÖØ-öø-ÿ '-]/.test(label)}
              onClick={() => change('publish')}>Publish preview for 7 days</button>
          </>}
        </>}
        {!busy && review?.pending && <p>The photo is not ready. Prepare the preview to review it before publishing.</p>}
        {!busy && (!review || review.pending) && <button className={action} onClick={() => change('review', !!review?.pending)}>
          {review?.pending ? 'Prepare preview' : 'Check status'}
        </button>}
        {!busy && (review?.published || review?.pending || !review) &&
          <button className="min-h-11 font-bold underline" onClick={() => change('withdraw')}>Turn off public preview</button>}
      </div>}
    </section>
  );
}
