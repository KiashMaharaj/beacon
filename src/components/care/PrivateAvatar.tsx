'use client';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { Avatar } from '@/components/ui/Avatar';
import { setting } from '@/lib/account';
const side = 128;
const result = z.object({
  pixels: z
    .string()
    .length(65536)
    .regex(/^[a-zA-Z0-9+/]+$/)
    .nullable(),
});
export async function portrait(file: File) {
  if (!file.size || file.size > 4 * 1024 * 1024) throw Error();
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (!(
    (file.type === 'image/png' &&
      [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => head[i] === n)) ||
    (file.type === 'image/jpeg' &&
      head[0] === 255 &&
      head[1] === 216 &&
      head[2] === 255)
  ))
    throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    const { width: w, height: h } = bitmap;
    if (!w || !h || w * h > 16000000 || w > 8192 || h > 8192) throw Error();
    const size = Math.min(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = side;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, side, side);
    ctx.drawImage(
      bitmap,
      (w - size) / 2,
      (h - size) / 2,
      size,
      size,
      0,
      0,
      side,
      side,
    );
    const { data } = ctx.getImageData(0, 0, side, side);
    let rgb = '';
    for (let i = 0; i < data.length; i += 4)
      rgb += String.fromCharCode(data[i], data[i + 1], data[i + 2]);
    return btoa(rgb);
  } finally {
    bitmap.close();
  }
}
export function PrivateAvatar({ name }: { name: string }) {
  const [pixels, show] = useState<string | null>(null);
  const [message, say] = useState('');
  const [busy, wait] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let current = true;
    wait(true);
    say('');
    setting('portrait')
      .then((data) => {
        if (current) show(result.parse(data).pixels);
      })
      .catch(() => {
        if (current) say('Photo unavailable.');
      })
      .finally(() => {
        if (current) wait(false);
      });
    return () => {
      current = false;
    };
  }, [attempt]);
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!pixels || !ctx) return;
    const rgb = atob(pixels),
      image = ctx.createImageData(side, side);
    for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
      image.data[j] = rgb.charCodeAt(i);
      image.data[j + 1] = rgb.charCodeAt(i + 1);
      image.data[j + 2] = rgb.charCodeAt(i + 2);
      image.data[j + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [pixels]);
  async function change(file?: File) {
    wait(true);
    say('');
    try {
      let value = null;
      if (file) {
        try {
          value = await portrait(file);
        } catch {
          say('Choose a valid JPEG or PNG up to 4 MB and 16 megapixels.');
          return;
        }
      }
      show(result.parse(await setting(file ? 'save' : 'detach', value)).pixels);
      say(
        file
          ? 'Private photo saved.'
          : 'Photo detached. Stored copies are retained.',
      );
    } catch {
      say('Change unconfirmed. Retry to check. Limit five uploads per day.');
    } finally {
      wait(false);
    }
  }
  return (
    <div className="py-3">
      <div className="flex items-center gap-4">
        {pixels ? (
          <canvas
            ref={canvas}
            role="img"
            aria-label="Your private profile picture"
            width={side}
            height={side}
            className="h-14 w-14 shrink-0 rounded-full"
          />
        ) : (
          <Avatar name={name} size={56} />
        )}
        <div className="min-w-0">
          <h2 className="break-words text-2xl font-bold">{name}</h2>
          <p className="text-sm text-ink-muted dark:text-stone-300">
            Beacon member · Free
          </p>
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer py-3 font-bold">
          Private profile photo
        </summary>
        <p>
          Only you can see this photo. Choose a JPEG or PNG up to 4 MB. We save
          a square crop without file metadata. Replacing or removing detaches
          the old copy and keeps its bytes.
        </p>
        <label className="block py-3">
          {pixels ? 'Replace photo' : 'Add photo'}
          <input
            type="file"
            className="block w-full py-2"
            accept="image/png,image/jpeg"
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) change(f);
            }}
          />
        </label>
        {pixels && (
          <button
            className="min-h-11 underline"
            disabled={busy}
            onClick={() => change()}
          >
            Remove profile photo
          </button>
        )}
        <p role="status">{busy ? 'Checking photo…' : message}</p>
        {message && (
          <button
            className="min-h-11 underline"
            disabled={busy}
            onClick={() => retry((n) => n + 1)}
          >
            Reload photo
          </button>
        )}
      </details>
    </div>
  );
}
