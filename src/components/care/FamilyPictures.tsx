'use client';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import Link from 'next/link';
import { getBrowserClient } from '@/lib/supabase/client';
import { setting } from '@/lib/account';
import { MyPortrait } from './PrivateAvatar';

export const picturesEnabled =
  process.env.NEXT_PUBLIC_FAMILY_PORTRAITS === '1' && process.env.NEXT_PUBLIC_PET_FAMILY === '1';
const schema = z.object({
  version: z.string().uuid().nullable(),
  sharing: z.boolean(),
  faces: z
    .array(
      z.object({
        slot: z.string(),
        pixels: z
          .string()
          .length(65536)
          .regex(/^[A-Za-z0-9+/]+$/),
      }),
    )
    .max(8),
});
type Pictures = z.infer<typeof schema>;
type Change = {
  id: string;
  version: string;
  op: 'share' | 'stop';
};
async function request(id: string, change?: Change) {
  const client = getBrowserClient();
  if (!client) throw Error();
  const faces: Pictures['faces'] = [];
  for (let offset = 0; offset < 80; offset += 8) {
    const write = offset === 0 ? change : undefined;
    const r = await client.rpc('family_portraits', {
      op: write?.op ?? 'read',
      args: {
        id: id === 'mine' ? null : id,
        offset,
        version: write?.version ?? null,
        agree: write?.op === 'share',
      },
    });
    if (r.error) throw Error();
    const result = schema.parse(r.data);
    faces.push(...result.faces);
    if (change || result.faces.length < 8 || offset === 72) return { ...result, faces };
  }
  throw Error();
}
export function useFamilyPictures(viewer: string, ids: string[], displayed?: string | null) {
  const key = picturesEnabled && viewer ? ids.join(',') : '';
  const [snapshot, set] = useState<{
    viewer: string;
    key: string;
    data: Map<string, Pictures>;
  }>();
  const [busy, wait] = useState(false);
  const [retry, reload] = useState(0);
  const [message, say] = useState('');
  useEffect(() => {
    if (!key || busy) return;
    let current = 0;
    async function read() {
      const sequence = ++current;
      if (document.hidden) {
        set(undefined);
        return;
      }
      const rows = new Map<string, Pictures>();

      await Promise.all(
        key.split(',').map(async (id) => {
          try {
            const result = await request(id);
            rows.set(id, result);
          } catch {
            /* A failed read always falls back to initials. */
          }
        }),
      );
      if (sequence !== current) return;
      set({ viewer, key, data: rows });
    }
    void read();

    const timer = setInterval(() => void read(), 60000);
    document.addEventListener('visibilitychange', read);
    window.addEventListener('pageshow', read);
    return () => {
      current++;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('pageshow', read);
    };
  }, [key, viewer, busy, retry]);
  const data = snapshot?.viewer === viewer && snapshot.key === key ? snapshot.data : undefined;
  const faces = (id: string) => data?.get(id)?.faces ?? [];
  async function update(intent: Change) {
    if (busy) return;
    say('');
    wait(true);
    set(undefined);
    try {
      if (intent.op === 'share') {
        const current = z.object({ pixels: z.string() }).parse(await setting('portrait'));
        if (!displayed || current.pixels !== displayed) {
          say('Reload Family to review your current picture before sharing.');
          return;
        }
      }
      const result = await request(intent.id, intent);
      if (result.sharing !== (intent.op === 'share')) throw Error();
      say(result.sharing ? 'Photo shared with this family.' : 'Photo sharing stopped.');
    } catch {
      say('Change unconfirmed. Check your sharing settings.');
    } finally {
      wait(false);
    }
  }
  function controls(id: string) {
    if (!key) return null;
    const result = data?.get(id);
    return (
      <div className="my-3 rounded-2xl bg-stone-50 p-3 text-left text-sm text-stone-900 dark:bg-stone-800 dark:text-stone-50">
        <strong>My photo in this family</strong>
        {!result ? (
          data ? (
            <button className="block min-h-11 font-semibold" onClick={() => reload((n) => n + 1)}>
              Photo settings unavailable · Retry
            </button>
          ) : (
            <p role="status">Checking sharing…</p>
          )
        ) : result.version ? (
          <>
            <p className="mt-1">
              {result.sharing ? 'Shared' : 'Private'} · The owner and active caregivers, including
              people who join later, {result.sharing ? 'can' : 'will be able to'} see your current
              profile picture. Replacing or removing it stops sharing. People may keep copies.
            </p>
            <button
              disabled={busy}
              className="mt-2 min-h-11 rounded-xl bg-harbor-900 px-4 font-bold text-white dark:bg-harbor-100 dark:text-harbor-900"
              onClick={() => {
                void update({
                  id,
                  version: result.version!,
                  op: result.sharing ? 'stop' : 'share',
                });
              }}
            >
              {result.sharing ? 'Stop sharing my photo' : 'Share my photo with this family'}
            </button>
          </>
        ) : (
          <Link className="block min-h-11 py-3 font-semibold" href="/profile">
            Add an optional photo in Edit profile →
          </Link>
        )}
      </div>
    );
  }
  return {
    controls,
    message,
    faces,
    member: (id: string) => faces('mine').find((f) => f.slot === id)?.pixels,
  };
}
export function SharedFaces({ faces }: { faces: Pictures['faces'] }) {
  if (!faces.length) return null;
  return (
    <div className="flex flex-wrap gap-3 text-center text-xs">
      {faces.map(({ slot, pixels }, i) => (
        <div className="grid justify-items-center gap-1" key={i}>
          <MyPortrait pixels={pixels} label="Shared family photo" />
          {slot === 'owner' ? 'Owner' : 'Caregiver'}
        </div>
      ))}
    </div>
  );
}
