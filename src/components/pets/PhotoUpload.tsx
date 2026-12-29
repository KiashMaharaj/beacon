'use client';

import { useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { CameraIcon } from '@/components/ui/icons';

function GalleryIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className={className} aria-hidden>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="M21 15l-5-5L5 21" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Photo picker. Offers two explicit choices - take a photo (camera) or upload
 * from the gallery - because relying on a single file input lets the device pick
 * a default handler (e.g. jumping straight to Google Photos with no camera). The
 * image is read as a data URL; the store handles uploading to Supabase Storage.
 */
export function PhotoUpload({
  value,
  onChange,
  className,
  sample,
}: {
  sample?: (img: HTMLImageElement, x: number, y: number) => void;
  value?: string | null;
  onChange: (dataUrl: string | null) => void;
  className?: string;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file?: File) => {
    if (!file) return;
    if (!['image/jpeg','image/png','image/webp'].includes(file.type)) {
      setError('Please choose an image file.');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError('Image is too large (max 8MB).');
      return;
    }
    setError(null);
    try{
 const image=await createImageBitmap(file);
 try {
 if(image.width*image.height>40000000)throw Error();
 const scale=Math.min(1,1600/Math.max(image.width,image.height));
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
 canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height);
 onChange(canvas.toDataURL('image/jpeg',0.86));
 } finally{image.close()}
 }catch{setError('Choose a readable JPEG, PNG or WebP up to 40 megapixels.')}
  };

  const actionBtn =
    'inline-flex items-center justify-center gap-2 rounded-2xl border border-harbor-200 bg-white/70 px-3 py-2.5 text-sm font-semibold text-ink transition hover:bg-harbor-50 active:scale-[0.98] dark:border-stone-700 dark:bg-stone-800/60 dark:text-cream-50 dark:hover:bg-stone-800';

  return (
    <div className={className}>
      <div
        className={cn(
          'relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-3xl border-2 border-dashed',
          value
            ? 'border-transparent'
            : 'border-harbor-200 bg-harbor-50/60 dark:border-stone-700 dark:bg-stone-800/40',
        )}
      >
        {value ? (
          sample ? (
            <button type="button" className="relative h-full w-full cursor-crosshair focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-beacon-500"
              aria-label="Sample coat colour. Tap the coat or press Enter for the centre."
              onClick={e=>{
                const img=e.currentTarget.querySelector('img')!;
                const rect=img.getBoundingClientRect();
                sample(img,e.detail?(e.clientX-rect.left)/rect.width:0.5,e.detail?(e.clientY-rect.top)/rect.height:0.5);
              }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={value} alt="Selected pet" className="h-full w-full object-cover" />
              <span className="pointer-events-none absolute bottom-2 left-2 rounded-full bg-black/75 px-3 py-2 text-xs text-white">Tap coat to suggest colour</span>
            </button>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="Selected pet" className="h-full w-full object-cover" />
          )
        ) : (
          <div className="flex flex-col items-center gap-2 px-4 text-center text-harbor-700 dark:text-harbor-300">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-harbor-100 text-harbor-700 dark:bg-harbor-500/15">
              <CameraIcon className="h-6 w-6" />
            </span>
            <span className="text-sm font-semibold">Add a photo</span>
            <span className="text-xs text-ink-muted">Choose a clear photo of your pet</span>
          </div>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <button type="button" className={actionBtn} onClick={() => cameraRef.current?.click()}>
          <CameraIcon className="h-4 w-4" />
          Take photo
        </button>
        <button type="button" className={actionBtn} onClick={() => galleryRef.current?.click()}>
          <GalleryIcon className="h-4 w-4" />
          {value ? 'Change' : 'Upload'}
        </button>
      </div>

      {/* Camera: capture hint opens the device camera directly. */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />
      {/* Gallery: no capture, so the user picks an existing photo. */}
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {error && <p className="mt-1.5 text-xs font-medium text-rose-500">{error}</p>}
      {value && (
        <button
          type="button"
          onClick={() => onChange(null)}
          className="mt-2 text-xs font-semibold text-ink-muted underline hover:text-rose-500"
        >
          Remove photo
        </button>
      )}
    </div>
  );
}
