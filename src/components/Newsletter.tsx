'use client';
import { useState, useEffect } from 'react';
import { z } from 'zod';
import { getBrowserClient } from '@/lib/supabase/client';
export const newsletterEnabled = process.env.NEXT_PUBLIC_NEWSLETTER_DRAFTS === '1';
export const areas = [
  'Unknown',
  'Eastern Cape',
  'Free State',
  'Gauteng',
  'KwaZulu-Natal',
  'Limpopo',
  'Mpumalanga',
  'Northern Cape',
  'North West',
  'Western Cape',
];
const readers = ['Unknown', 'Owner', 'Business', 'Both'];
export type Segment = { region: string; reader: string };
export function Segments({
  value,
  onChange,
  studio = false,
}: {
  value: Segment;
  onChange: (v: Segment) => void;
  studio?: boolean;
}) {
  return (
    <div className="grid min-w-0 gap-3 sm:grid-cols-2">
      {(['region', 'reader'] as const).map((key) => (
        <label key={key} className="min-w-0 font-semibold">
          {key === 'region' ? 'Province' : 'Reader type'}
          <select
            className="mt-1 block min-h-11 w-full rounded-xl border border-current/25 bg-white px-2 text-base dark:bg-stone-900"
            value={value[key]}
            onChange={(e) => onChange({ ...value, [key]: e.target.value })}
          >
            {studio && <option value="All">All</option>}
            {(key === 'region' ? areas : readers).map((x) => (
              <option key={x} value={x}>
                {x === 'Unknown'
                  ? studio
                    ? 'Not specified'
                    : 'Prefer not to say'
                  : x === 'Owner'
                    ? 'Pet owner'
                    : x}
              </option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
const schema = z.object({
  subscribed: z.boolean(),
  notice: z.string(),
  binding: z.string(),
  version: z.string(),
  address: z.string(),
  previous: z.string().nullable(),
  reader: z.string(),
  region: z.string(),
});
function Preferences() {
  const [value, set] = useState<z.infer<typeof schema>>();
  const [choice, choose] = useState<Segment>({ region: 'Unknown', reader: 'Unknown' });
  const [agree, check] = useState(false),
    [busy, wait] = useState(true),
    [message, say] = useState('');
  async function run(op: string, args: Record<string, string | boolean | null> = {}) {
    wait(true);
    say('');
    try {
      const result = await getBrowserClient()?.rpc('newsletter', {
        op,
        args,
      });
      if (result?.error) throw Error();
      const data = schema.parse(result?.data);
      set(data);
      choose({ region: data.region, reader: data.reader });
      check(false);
      if (op !== 'preference')
        say(
          data.subscribed
            ? 'Email preference saved.'
            : 'Unsubscribed. Account messages are unchanged.',
        );
    } catch {
      set(undefined);
      check(false);
      say(
        'We could not confirm your preference. Reload to check it or contact support@usebeacon.co.za.',
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run('preference');
  }, []);
  return (
    <div className="space-y-3 pt-2 text-sm leading-relaxed">
      <p role="status">{busy ? 'Checking your preference…' : message}</p>
      {value ? (
        <fieldset className="min-w-0 space-y-3" disabled={busy}>
          <legend className="break-words font-bold">
            {value.subscribed ? 'Subscribed' : 'Not subscribed'} · {value.address}
          </legend>
          {value.subscribed && (
            <button
              className="min-h-11 rounded-xl border border-current px-4 font-bold"
              onClick={() => run('withdraw')}
            >
              Unsubscribe
            </button>
          )}
          <p>
            Choose a province and reader type only if you want tailored updates. Sending is disabled
            during review. Account and care messages stay separate.
          </p>
          <Segments
            value={choice}
            onChange={(v) => {
              choose(v);
              check(false);
            }}
          />
          <label className="flex gap-3">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0"
              checked={agree}
              onChange={(e) => check(e.target.checked)}
            />
            {value.notice}
          </label>
          <p>
            We record your choice, time and consent wording.{' '}
            <a href="/privacy" className="underline">
              Privacy notice
            </a>{' '}
            · support@usebeacon.co.za
          </p>
          <button
            className="min-h-11 rounded-xl bg-harbor-900 px-4 font-bold text-white disabled:opacity-60 dark:bg-harbor-100 dark:text-harbor-900"
            disabled={!agree}
            onClick={() =>
              run('subscribe', {
                ...choice,
                version: value.version,
                previous: value.previous,
                binding: value.binding,
                agree,
              })
            }
          >
            {value.subscribed ? 'Save preferences' : 'Subscribe by email'}
          </button>
          {!value.subscribed && (
            <button className="ml-1 min-h-11 px-2 font-semibold" onClick={() => run('withdraw')}>
              Keep me unsubscribed
            </button>
          )}
        </fieldset>
      ) : (
        !busy && (
          <button className="min-h-11 font-bold" onClick={() => run('preference')}>
            Reload preference
          </button>
        )
      )}
    </div>
  );
}
export function Newsletter() {
  const [open, toggle] = useState(false);
  if (!newsletterEnabled) return null;
  return (
    <details
      className="mb-5 rounded-2xl bg-white px-4 py-2 shadow-soft dark:bg-stone-900"
      onToggle={(e) => toggle(e.currentTarget.open)}
    >
      <summary className="min-h-11 cursor-pointer py-3 font-bold">Newsletter preferences</summary>
      {open && <Preferences />}
    </details>
  );
}
