'use client';
import { useEffect, useRef, useState } from 'react';
import { getBrowserClient } from '@/lib/supabase/client';

const enabled = process.env.NEXT_PUBLIC_DIRECTORY_LOGOS === 'true';
async function rpc(
  op: string,
  places: string[] = [],
  pixels: string | null = null,
) {
  const res = await getBrowserClient()?.rpc('directory_logos', {
    op,
    places,
    pixels,
  });
  if (
    !res ||
    res.error ||
    !res.data ||
    typeof res.data !== 'object' ||
    Array.isArray(res.data)
  )
    throw Error();
  return res.data;
}

export function useLogos(ids: string[]) {
  const key = enabled ? JSON.stringify(ids) : '[]';
  const [entries, set] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const places: string[] = JSON.parse(key);
    set({});
    if (!places.length) return;
    const timer = setTimeout(async () => {
      for (let i = 0; live && i < places.length; i += 24) {
        const group = places.slice(i, i + 24);
        try {
          const data = await rpc('read', group);
          const next: Record<string, string> = {};
          for (const id of group) {
            const tile = data[id];
            if (
              typeof tile === 'string' &&
              tile.length === 16384 &&
              /^[A-Za-z0-9+/]+$/.test(tile)
            )
              next[id] = tile;
          }
          if (live) set((old) => ({ ...old, ...next }));
        } catch {
          return;
        }
      }
    }, 180);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key]);
  return entries;
}

export function Tile({ pixels, name }: { pixels?: string; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [painted, paint] = useState<string>();
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !pixels) return;
    try {
      const bytes = atob(pixels);
      if (bytes.length !== 12288) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const img = ctx.createImageData(64, 64);
      for (let i = 0, j = 0; i < bytes.length; i += 3, j += 4) {
        img.data[j] = bytes.charCodeAt(i);
        img.data[j + 1] = bytes.charCodeAt(i + 1);
        img.data[j + 2] = bytes.charCodeAt(i + 2);
        img.data[j + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      paint(pixels);
    } catch {
      paint(undefined);
    }
  }, [pixels]);
  return (
    <span
      aria-hidden="true"
      className="relative grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-harbor-100 text-sm font-bold text-harbor-900 dark:bg-harbor-900 dark:text-harbor-100"
    >
      {name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((word) => word.charAt(0))
        .join('')
        .toUpperCase()}
      {pixels && (
        <canvas
          ref={ref}
          width={64}
          height={64}
          className={
            'absolute inset-0 h-full w-full ' +
            (painted === pixels ? '' : 'invisible')
          }
        />
      )}
    </span>
  );
}

export async function normalize(file: Blob) {
  if (
    file.size > 2097152 ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
  )
    throw Error();
  const img = await createImageBitmap(file);
  try {
    if (img.width * img.height > 8000000) throw Error();
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const ctx = c.getContext('2d');
    if (!ctx) throw Error();
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, 64, 64);
    const k = 64 / Math.max(img.width, img.height);
    ctx.drawImage(
      img,
      (64 - img.width * k) / 2,
      (64 - img.height * k) / 2,
      img.width * k,
      img.height * k,
    );
    const data = ctx.getImageData(0, 0, 64, 64).data;
    let raw = '';
    for (let i = 0; i < data.length; i += 4)
      raw += String.fromCharCode(data[i], data[i + 1], data[i + 2]);
    return btoa(raw);
  } finally {
    img.close();
  }
}

export function LogoSettings() {
  const [status, set] = useState<{ eligible: boolean; published: boolean; visible: boolean }>();
  const [busy, wait] = useState(false),
    [pixels, preview] = useState<string>(),
    [msg, say] = useState('');
  const [consent, allow] = useState(false);
  async function refresh() {
    const data = await rpc('status');
    set({
      eligible: data.eligible === true,
      published: data.published === true,
      visible: data.visible === true,
    });
  }
  useEffect(() => {
    if (enabled) void refresh().catch(() => say('Logo settings unavailable.'));
  }, []);
  if (!enabled) return null;
  async function save(op: 'publish' | 'withdraw') {
    wait(true);
    try {
      await rpc(op, [], op === 'publish' ? pixels : null);
      preview(undefined);
      allow(false);
      await refresh();
      say(op === 'publish' ? 'Logo published.' : 'Logo withdrawn.');
    } catch {
      say(
        'Could not confirm the change. Check your listing and retry in a minute.',
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="space-y-2 border-t border-current/15 pt-3">
      <h3 className="font-bold">Discover logo</h3>
      {status?.published && (
        <p>{status.visible ? 'Logo visible in Discover.' : 'Your logo is hidden. Withdraw it here or publish again once eligible.'}</p>
      )}
      {status && !status.eligible && (
        <p>Only approved owners and managers with a verified listing can publish.</p>
      )}
      {status?.eligible && (
        <>
          <p>
            Use a logo you own. Only the square thumbnail is published to
            signed-in Discover users. Publish again after verification renews.
          </p>
          <label className="block">
            Choose logo · JPEG, PNG or WebP up to 2 MB and 8 megapixels
            <input
              className="block w-full py-3"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = '';
                wait(true);
                allow(false);
                preview(undefined);
                say('');
                try {
                  preview(await normalize(file));
                } catch {
                  say('Choose a readable image up to 2 MB and 8 megapixels.');
                } finally {
                  wait(false);
                }
              }}
            />
          </label>
          {pixels && (
            <>
              <Tile pixels={pixels} name="Preview" />
              <label className="block py-2">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => allow(e.target.checked)}
                />{' '}
                I have permission to publish this logo.
              </label>
              <button
                type="button"
                className="min-h-11 font-bold underline disabled:opacity-50"
                disabled={!consent || busy}
                onClick={() => save('publish')}
              >
                Publish logo
              </button>
            </>
          )}
        </>
      )}
      {status?.published && (
        <button
          type="button"
          className="block min-h-11 font-bold underline"
          disabled={busy}
          onClick={() => save('withdraw')}
        >
          Withdraw logo
        </button>
      )}
      <p role="status">{busy ? 'Working…' : msg}</p>
      {!status && msg && (
        <button
          type="button"
          className="min-h-11 underline"
          onClick={() =>
            refresh()
              .then(() => say(''))
              .catch(() => say('Logo settings unavailable.'))
          }
        >
          Retry
        </button>
      )}
    </section>
  );
}
