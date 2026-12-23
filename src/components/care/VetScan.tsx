'use client';

import { useEffect, useRef, useState } from 'react';
import type { Worker as OCRWorker } from 'tesseract.js';
import { careDrafts, type CareDraft } from '@/lib/care-scan';

type Props = { onAdd: (title: string, date: string, source: string) => void };

function Review({ draft, onAdd, dismiss }: Props & { draft: CareDraft; dismiss: () => void }) {
  const [date, setDate] = useState(draft.date);
  const [confirmed, setConfirmed] = useState(false);
  const now = new Date();
  const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  return (
    <fieldset className="space-y-3 rounded-2xl border border-stone-300 p-4 dark:border-stone-600">
      <legend className="px-1 font-semibold">{draft.title}</legend>
      <p className="break-words text-sm">
        Recognised line: <q>{draft.source}</q>
      </p>
      {(!draft.date || draft.date < today) && (
        <p className="text-sm">Date unclear or past. Check with your vet before entering a date.</p>
      )}
      <label className="block text-sm">
        Confirmed date
        <input
          type="date"
          min={today}
          max="9999-12-31"
          required
          value={date}
          onChange={(e) => {
            setDate(e.target.value);
            setConfirmed(false);
          }}
          className="mt-1 block w-full rounded-xl border bg-transparent p-2"
        />
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
        />
        I checked the original note and confirm my vet specified this task and date for this pet.
      </label>
      <div className="flex gap-3">
        <button
          type="button"
          disabled={!confirmed || date < today || date.length !== 10}
          onClick={() => {
            onAdd(draft.title, date, draft.source);
            dismiss();
          }}
          className="rounded-xl bg-harbor-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
        >
          Add reminder
        </button>
        <button type="button" onClick={dismiss} className="px-2 underline">
          Discard
        </button>
      </div>
    </fieldset>
  );
}

export function VetScan({ onAdd }: Props) {
  const [image, setImage] = useState('');
  const [drafts, setDrafts] = useState<CareDraft[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const worker = useRef<OCRWorker | null>(null);
  const job = useRef(0);
  useEffect(
    () => () => {
      if (image) URL.revokeObjectURL(image);
    },
    [image],
  );
  useEffect(
    () => () => {
      job.current++;
      void worker.current?.terminate();
    },
    [],
  );

  function clear() {
    job.current++;
    void worker.current?.terminate();
    worker.current = null;
    setBusy(false);
    setImage('');
    setError('');
    setDrafts([]);
  }

  async function scan(file: File) {
    clear();
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) {
      setError('Choose a JPEG or PNG up to 10 MB.');
      return;
    }
    const id = job.current;
    setImage(URL.createObjectURL(file));
    setBusy(true);
    const fail = () => {
      if (job.current !== id) return;
      clear();
      setError('Could not read this image. Check your connection and try a clear, upright photo.');
    };
    const timer = window.setTimeout(fail, 90000);
    try {
      const { createWorker, OEM } = await import('tesseract.js');
      if (id !== job.current) return;
      const reader = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr/tesseract-core-lstm.wasm.js',
        langPath: '/ocr',
        workerBlobURL: false,
        gzip: false,
        cacheMethod: 'none',
        errorHandler: fail,
      });
      if (id !== job.current) {
        await reader.terminate();
        return;
      }
      worker.current = reader;
      const { data } = await reader.recognize(file);
      if (id !== job.current) return;
      const results = careDrafts(data.text);
      setDrafts(results);
      if (!results.length)
        setError(
          'No dated follow-up line found. Try a closer photo of the printed instruction or enter a reminder manually.',
        );
    } catch {
      fail();
    } finally {
      window.clearTimeout(timer);
      if (job.current === id) {
        void worker.current?.terminate();
        worker.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <section className="space-y-3 rounded-3xl bg-white p-5 shadow-card dark:bg-stone-900">
      <h2 className="font-display text-lg font-bold">Scan a vet note</h2>
      <p className="text-sm">
        Choose a clear photo of a printed English follow-up note. Crop out personal details. Text
        recognition runs on this device. Adding a reminder includes the recognised line.
      </p>
      <p className="text-sm">
        Check every draft against the original. This tool can miss or misread dates and gives no
        medical advice.
      </p>
      <label className="block text-sm font-semibold">
        Choose a note (JPEG or PNG, up to 10 MB)
        <input
          className="mt-2 block w-full text-sm file:mr-3 file:rounded-xl file:border-0 file:bg-harbor-700 file:p-3 file:text-white"
          type="file"
          accept="image/jpeg,image/png"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void scan(file);
          }}
        />
      </label>
      {image && (
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={image}
            alt="Original vet note for comparison"
            className="max-h-96 w-full rounded-xl object-contain"
          />
          <button type="button" onClick={clear} className="py-2 text-sm underline">
            {busy ? 'Cancel scan' : 'Clear image and drafts'}
          </button>
        </div>
      )}
      <p role="status" className="text-sm">
        {busy ? 'Reading note on this device…' : drafts.length ? `${drafts.length} to review` : ''}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-800 dark:text-red-300">
          {error}
        </p>
      )}
      {drafts.map((draft) => (
        <Review
          key={draft.source}
          draft={draft}
          onAdd={onAdd}
          dismiss={() =>
            drafts.length === 1 ? clear() : setDrafts(drafts.filter((item) => item !== draft))
          }
        />
      ))}
    </section>
  );
}

export default VetScan;
