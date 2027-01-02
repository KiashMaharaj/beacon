'use client';
import { useEffect, useState, useRef } from 'react';
import { Segments } from '@/components/Newsletter';
import type { Json } from '@/lib/database.types';
import { z } from 'zod';
const empty = { subject: '', body: '', sponsor: '', region: 'All', reader: 'All' };
const identity = z.object({ id: z.string(), subject: z.string() });
const issue = identity.extend({
  revision: z.number(),
  body: z.string(),
  sponsor: z.string(),
  region: z.string(),
  reader: z.string(),
});
const schema = z.object({ draft: issue.nullable(), recent: z.array(identity), count: z.number() });
type Draft = typeof empty & { id?: string; revision?: number };
export default function Studio({ call }: { call: (op: string, args: Json) => Promise<unknown> }) {
  const [draft, edit] = useState<Draft>(empty),
    [recent, list] = useState<z.infer<typeof identity>[]>([]);
  const [dirty, changed] = useState(false),
    [message, say] = useState(''),
    [busy, wait] = useState(false);
  const [count, total] = useState<number>();
  const generation = useRef(0);
  async function run(op: string, id?: string) {
    const token = ++generation.current;
    wait(true);
    say('');
    total(undefined);
    try {
      const raw = await call(
        op,
        op === 'save' ? draft : { reader: draft.reader, region: draft.region, id },
      );
      if (token !== generation.current) return;
      const data = schema.parse(raw);
      list(data.recent);
      total(data.count);
      if (data.draft) {
        edit(data.draft);
        changed(false);
      }
      if (op === 'save') say('Draft saved. Nothing sent.');
    } catch {
      if (token === generation.current)
        say('Unable to confirm. Check access or reopen the saved version before editing further.');
    } finally {
      if (token === generation.current) wait(false);
    }
  }
  useEffect(() => {
    void run('studio');

    // Read aggregate totals only when the selected audience changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.region, draft.reader]);
  function change(fields: Partial<Draft>) {
    if (fields.reader || fields.region) generation.current++;
    edit({ ...draft, ...fields });
    changed(true);
    say('');
  }
  function select(id: string) {
    if (dirty && !confirm('Discard unsaved changes?')) return;
    if (id) void run('open', id);
    else {
      edit(empty);
      changed(false);
      say('');
    }
  }
  return (
    <div className="mt-2 space-y-4">
      <p className="text-sm">
        <strong>Drafts only</strong> · No sending, scheduling or address export. Keep personal
        details out of stories.
      </p>
      <fieldset disabled={busy} className="min-w-0">
        <label>
          Recent editions · latest 25
          <select value={draft.id || ''} onChange={(e) => select(e.target.value)}>
            <option value="">New edition</option>
            {recent.map((x) => (
              <option value={x.id} key={x.id}>
                {x.subject}
              </option>
            ))}
          </select>
        </label>
        <Segments
          value={draft}
          studio
          onChange={({ region, reader }) => {
            total(undefined);
            change({ region, reader });
          }}
        />
        <div className="mb-4 rounded-xl bg-[var(--soft)] p-3 text-sm" aria-live="polite">
          <strong>{count === undefined ? '—' : count.toLocaleString('en-ZA')} opted in</strong> ·
          Self-selected preferences. Eligibility checks still required.
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="min-w-0">
            <label>
              Subject
              <input
                maxLength={100}
                value={draft.subject}
                placeholder="This month in your neighbourhood"
                onChange={(e) => change({ subject: e.target.value })}
              />
            </label>
            <label>
              Story
              <textarea
                className="my-2 block w-full rounded-xl border border-[var(--soft)] bg-[var(--paper)] p-3 text-base"
                rows={7}
                maxLength={6000}
                value={draft.body}
                onChange={(e) => change({ body: e.target.value })}
              />
            </label>
            <label>
              Sponsored message (optional)
              <input
                maxLength={300}
                value={draft.sponsor}
                onChange={(e) => change({ sponsor: e.target.value })}
              />
            </label>
          </div>
          <article aria-label="Email preview" className="min-w-0 rounded-2xl bg-[var(--bg)] p-4">
            <div className="rounded-xl bg-harbor-900 p-4 font-bold text-white">
              Beacon Neighbourhood <span className="block text-xs">Email preview</span>
            </div>
            <h3>{draft.subject || 'Your subject line'}</h3>
            <p className="whitespace-pre-wrap">{draft.body || 'Write a story to see it here.'}</p>
            {draft.sponsor.trim() && (
              <p className="my-3 border-l-4 border-amber-500 pl-3">
                <strong>Sponsored</strong>
                <br />
                {draft.sponsor}
              </p>
            )}
            <footer className="mt-4 border-t pt-3 text-xs">
              Kiash Maharaj · Beacon
              <br />
              support@usebeacon.co.za
              <br />
              Unsubscribe link required before sending
            </footer>
          </article>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            disabled={!dirty || !draft.body.trim() || !draft.subject.trim()}
            onClick={() => run('save')}
          >
            Save draft
          </button>
          <button onClick={() => run('studio')}>Refresh count</button>
          {draft.id && <button onClick={() => select(draft.id!)}>Reload saved draft</button>}
        </div>
      </fieldset>
      <p role="status">
        {busy ? 'Checking…' : message || (dirty ? 'Unsaved changes. Save before closing.' : '')}
      </p>
    </div>
  );
}
