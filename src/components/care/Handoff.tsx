'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { careSummary, type Pet } from '@/lib/care';

export function Handoff({ pet }: { pet: Pet }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const text = careSummary(pet, selected);
  async function share(copy: boolean) {
    setMessage('');
    try {
      if (!copy && navigator.share) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(text);
        setMessage('Copied. Paste the summary into your message.');
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError'))
        setMessage('Select the preview text below and copy it manually.');
    }
  }
  return (
    <div className="space-y-3 rounded-3xl bg-harbor-50 p-4 text-sm dark:bg-stone-800">
      <h3 className="text-lg font-bold">Share with a sitter</h3>
      <p>Choose which dates to include. Notes, clinic and chip details stay private.</p>
      {[...pet.events]
        .sort((a, b) => (a.done ?? a.date).localeCompare(b.done ?? b.date))
        .map((t) => (
          <label
            key={t.id}
            className="flex items-center gap-3 break-all border-b border-harbor-700/15 py-2"
          >
            <input
              type="checkbox"
              className="h-5 w-5 shrink-0 accent-harbor-800"
              checked={selected.includes(t.id)}
              onChange={(e) => {
                setMessage('');
                setSelected(
                  e.target.checked ? [...selected, t.id] : selected.filter((id) => id !== t.id),
                );
              }}
            />
            <span>
              {t.title}
              <span className="block text-xs">
                {t.done ? 'Completed' : 'Due'} · {t.done ?? t.date}
                {!t.done && t.time && ' at ' + t.time}
              </span>
            </span>
          </label>
        ))}
      <p className="font-bold">Message preview</p>
      <p className="select-text whitespace-pre-line break-words rounded-2xl bg-white p-3 dark:bg-stone-900">
        {text}
      </p>
      <div className="flex flex-wrap gap-2">
        {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
          <Button onClick={() => share(false)}>Share</Button>
        )}
        <Button variant="outline" onClick={() => share(true)}>
          Copy summary
        </Button>
      </div>
      <p role="status">{message}</p>
    </div>
  );
}
