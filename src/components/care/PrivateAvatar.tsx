'use client';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { CameraIcon } from '@/components/ui/icons';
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
    (file.type === 'image/jpeg' && head[0] === 255 && head[1] === 216 && head[2] === 255)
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
    ctx.drawImage(bitmap, (w - size) / 2, (h - size) / 2, size, size, 0, 0, side, side);
    const { data } = ctx.getImageData(0, 0, side, side);
    let rgb = '';
    for (let i = 0; i < data.length; i += 4)
      rgb += String.fromCharCode(data[i], data[i + 1], data[i + 2]);
    return btoa(rgb);
  } finally {
    bitmap.close();
  }
}
function usePortraitCanvas(
  canvas: React.RefObject<HTMLCanvasElement | null>,
  visible: string | null,
) {
  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (!visible || !ctx) return;
    const rgb = atob(visible),
      image = ctx.createImageData(side, side);
    for (let i = 0, j = 0; i < rgb.length; i += 3, j += 4) {
      image.data[j] = rgb.charCodeAt(i);
      image.data[j + 1] = rgb.charCodeAt(i + 1);
      image.data[j + 2] = rgb.charCodeAt(i + 2);
      image.data[j + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
  }, [visible, canvas]);
}

// One authenticated self lookup per view. Never request another member's portrait.
export function useMyPortrait(userId: string) {
  const [data, set] = useState<{ userId: string; pixels: string | null }>();
  useEffect(() => {
    let active = true;
    if (userId)
      setting('portrait')
        .then((value) => {
          if (active) set({ userId, pixels: result.parse(value).pixels });
        })
        .catch(() => {
          if (active) set(undefined);
        });
    return () => {
      active = false;
    };
  }, [userId]);
  return data?.userId === userId ? data.pixels : null;
}
export function MyPortrait({ pixels,label="Your private profile picture" }: { pixels: string;label?:string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  usePortraitCanvas(canvas, pixels);
  return (
    <canvas
      aria-label={label}
      role="img"
      ref={canvas}
      width={side}
      height={side}
      className="h-11 w-11 rounded-full"
    />
  );
}
export function PrivateAvatar({ name }: { name: string }) {
  const [pixels, show] = useState<string | null>(null);
  const [message, say] = useState('');
  const [busy, wait] = useState(true);
  const [draft, preview] = useState<string | null>(null);
  const [removing, confirmRemoval] = useState(false);
  const visible = draft ?? pixels;
  const panel = useRef<HTMLDetailsElement>(null);
  const picker = useRef<HTMLInputElement>(null);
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
  usePortraitCanvas(canvas, visible);
  async function choose(file: File) {
    wait(true);
    say('');
    preview(null);
    confirmRemoval(false);
    try {
      preview(await portrait(file));
    } catch {
      say('Choose a valid JPEG or PNG up to 4 MB and 16 megapixels.');
    } finally {
      wait(false);
    }
  }
  async function change() {
    if (!draft && !removing) return;
    wait(true);
    say('');
    try {
      show(result.parse(await setting(draft ? 'save' : 'detach', draft)).pixels);
      preview(null);
      confirmRemoval(false);
      say(draft ? 'Private photo saved.' : 'Photo removed from your profile.');
    } catch {
      say('Change unconfirmed. Reload to check your photo.');
    } finally {
      wait(false);
    }
  }
  return (
    <div className="pet-passport my-3 rounded-3xl p-4 text-white shadow-card sm:p-5">
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          {visible ? (
            <canvas
              ref={canvas}
              role="img"
              aria-label={draft ? 'Unsaved photo preview' : 'Your private profile picture'}
              width={side}
              height={side}
              className="h-20 w-20 rounded-full"
            />
          ) : (
            <Avatar name={name} size={80} />
          )}
          <button
            type="button"
            disabled={busy}
            aria-label="Change profile photo"
            className="absolute inset-0 flex items-end justify-end rounded-full focus-visible:ring-2 focus-visible:ring-harbor-600"
            onClick={() => {
              if (panel.current) panel.current.open = true;
              picker.current?.click();
            }}
          >
            <span className="rounded-full border-2 border-white bg-harbor-900 p-1.5 text-white">
              <CameraIcon className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>
        </div>
        <div className="min-w-0">
          <h2 className="break-words text-xl font-bold">
            {name.trim() ? 'Hey, ' + name.trim().split(/\s+/)[0] + '!' : 'Your profile'}
          </h2>
          <p className="text-sm text-harbor-100">
            {draft ? 'Preview · Not saved' : name.trim() || 'Beacon member'}
          </p>
        </div>
      </div>
      <details
        ref={panel}
        className="mt-2 text-sm leading-relaxed"
        onToggle={(e) => {
          if (!e.currentTarget.open && !busy) {
            preview(null);
            confirmRemoval(false);
          }
        }}
      >
        <summary className="mb-2 min-h-11 cursor-pointer rounded-xl bg-white/15 px-4 py-3 text-center font-bold text-white hover:bg-white/25">
          Edit profile
        </summary>
        <p>Your photo is private by default. Choose a JPEG or PNG up to 4 MB.</p>
        {pixels && (
          <p className="mt-2">
            Changing or removing your photo stops Family photo sharing and keeps the previous copy in private storage.
          </p>
        )}
        <label className="relative mt-3 flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-white font-bold text-harbor-900 ring-1 ring-black/10 focus-within:ring-2 focus-within:ring-harbor-600">
          {visible ? 'Choose another photo' : 'Choose photo'}
          <input
            ref={picker}
            type="file"
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            accept="image/png,image/jpeg"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void choose(file);
            }}
          />
        </label>
        {removing && <p className="mt-3">Use your initials instead of this photo?</p>}
        {draft || removing ? (
          <div className="mt-3 flex flex-wrap gap-3">
            <button
              type="button"
              className="min-h-11 rounded-xl bg-harbor-900 px-4 font-bold text-white"
              disabled={busy}
              onClick={change}
            >
              {draft ? 'Save photo' : 'Confirm removal'}
            </button>
            <button
              type="button"
              className="min-h-11 px-2 underline"
              disabled={busy}
              onClick={() => {
                preview(null);
                confirmRemoval(false);
                say('');
              }}
            >
              Cancel
            </button>
          </div>
        ) : (
          pixels && (
            <button
              type="button"
              className="min-h-11 underline"
              disabled={busy}
              onClick={() => {
                say('');
                confirmRemoval(true);
              }}
            >
              Remove profile photo
            </button>
          )
        )}
      </details>
      <p role="status" className="text-sm">
        {busy ? 'Checking photo…' : message || (draft ? 'Save to use this photo.' : '')}
      </p>
      {message && /unavailable|unconfirmed/.test(message) && (
        <button
          type="button"
          className="min-h-11 underline"
          disabled={busy}
          onClick={() => {
            preview(null);
            confirmRemoval(false);
            retry((n) => n + 1);
          }}
        >
          Reload photo
        </button>
      )}
    </div>
  );
}
