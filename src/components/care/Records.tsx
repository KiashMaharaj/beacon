'use client';
import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Field';
import type { Pet } from '@/lib/care';

export function Records({ pet, save }: { pet: Pet; save: (pet: Pet, message: string) => void }) {
  const docs = pet.documents ?? [];
  const [image, setImage] = useState('');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  async function read(file?: File) {
    setImage('');
    setError('');
    if (!file) return;
    if (file.size > 12000000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Choose a JPEG, PNG or WebP under 12 MB.');
      return;
    }
    setReading(true);
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      const ratio = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.round(bitmap.width * ratio);
      canvas.height = Math.round(bitmap.height * ratio);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      const data = canvas.toDataURL('image/jpeg', 0.76);
      if (data.length > 480000 || !data.startsWith('data:image/jpeg')) throw Error();
      setImage(data);
    } catch {
      setError('Try a smaller photo cropped to the page.');
    } finally {
      setReading(false);
    }
  }
  return (
    <section className="rounded-3xl border border-harbor-100 bg-white p-5 dark:border-stone-800 dark:bg-stone-900">
      <h2 className="text-lg font-bold">Document photos · {docs.length}</h2>
      <p className="mt-3 text-base text-ink-muted dark:text-stone-300">
        Save a photo of a vaccination card or policy. These compressed copies stay out of sitter
        summaries. Keep your originals.
      </p>
      {docs.map((d) => (
        <div key={d.id} className="my-4 flex items-center justify-between gap-2 text-sm">
          <a href={d.image} download={d.title + '.jpg'} className="break-all font-bold underline">
            {d.title} ↓
          </a>
          <button
            onClick={() => {
              if (confirm('Remove this document photo?'))
                save({ ...pet, documents: docs.filter((x) => x.id !== d.id) }, 'Document removed.');
            }}
          >
            Remove
          </button>
        </div>
      ))}
      <form
        className="mt-4 space-y-3 text-sm"
        onSubmit={(e) => {
          e.preventDefault();
          const title = String(new FormData(e.currentTarget).get('title')).trim();
          if (!image || !title) return;
          save(
            { ...pet, documents: [...docs, { title, image, id: crypto.randomUUID() }] },
            'Document saved.',
          );
        }}
      >
        <label className="block">
          Document title
          <Input
            required
            name="title"
            pattern={'.*\\S.*'}
            maxLength={60}
            placeholder="Vaccination card"
          />
        </label>
        <label className="block">
          Photo
          <input
            className="mt-2 block min-h-11 w-full file:mr-2 file:min-h-11 file:rounded-full file:border-0 file:bg-harbor-100 file:px-4 file:font-bold file:text-harbor-900"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={reading}
            onChange={(e) => read(e.target.files?.[0])}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image && (
          <img alt="Document preview" src={image} className="max-h-80 w-full object-contain" />
        )}
        <Button loading={reading} disabled={!image} type="submit">
          Save document
        </Button>
      </form>
    </section>
  );
}
