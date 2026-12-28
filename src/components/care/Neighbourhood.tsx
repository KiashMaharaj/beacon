'use client';
import { useEffect, useState } from 'react';
const samples = [
  [
    'Willow Grooming',
    'A terrier left with two matching bows and came home with one on his tail.',
    'Maple followed a familiar whistle back to the garden gate.',
  ],
  [
    'Fern Pet Lodge',
    'A cat packed herself into the boarding bag before anyone could pack her toys.',
    'Fig came home after a neighbour checked an open garage.',
  ],
  [
    'Dune Pet Care',
    'A spaniel brought a spare lead to invite the neighbour’s dog.',
    'Scout was reunited after a walker recognised his collar.',
  ],
];
const regions = ['South Africa', 'Eastern Cape', 'Free State', 'Gauteng', 'KwaZulu-Natal',
  'Limpopo', 'Mpumalanga', 'Northern Cape', 'North West', 'Western Cape'];
export function Neighbourhood({ account }: { account: string }) {
  const key = 'beacon.digest.preview.' + account;
  const [area, choose] = useState(regions[0]);
  const [saved, save] = useState('');
  const [error, fail] = useState(false);
  const [tip, edit] = useState(
    'Check your pet’s tag and refresh their photo before your next outing.',
  );
  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (stored && regions.includes(stored)) {
        choose(stored);
        save(stored);
      }
    } catch {
      fail(true);
    }
  }, [key]);
  function update(value: string) {
    try {
      localStorage.setItem(key, value);
      save(value);
      fail(false);
    } catch {
      fail(true);
    }
  }
  const [provider, story, reunion] = samples[regions.indexOf(area) % samples.length];
  return (
    <details className="my-4 space-y-3 rounded-2xl border border-current/15 p-4 text-sm">
      <summary className="cursor-pointer py-2 font-bold">
        Beacon Neighbourhood · monthly preview
      </summary>
      <p>
        Fictional edition. This device remembers your preview opt-in only. No
        distribution, tracking or provider marketing.
      </p>
      <label className="block">
        Approximate region
        <select
          value={area}
          onChange={(e) => choose(e.target.value)}
          className="block min-h-11 w-full rounded-lg border border-current/20 bg-transparent px-2"
        >
          {regions.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
      </label>
      <p role="status">
        {error
          ? 'Unable to save on this device.'
          : saved
            ? 'Preview enabled for ' + saved
            : 'Preview off'}
      </p>
      {saved !== area && (
        <button
          className="min-h-11 font-bold underline"
          onClick={() => update(area)}
        >
          Opt in to {area} preview
        </button>
      )}
      {saved && (
        <button className="block min-h-11 underline" onClick={() => update('')}>
          Unsubscribe from preview
        </button>
      )}
      <article className="space-y-3 rounded-xl bg-harbor-50 p-4 text-harbor-900">
        <h3 className="text-lg font-bold">{area} · sample issue</h3>
        <p>
          <b>Local spotlight</b> · {provider} (fictional)
        </p>
        <p className="break-words">
          <b>Care tip</b> · {tip}
        </p>
        <p>
          <b>Small laughs</b> · {story}
        </p>
        <p>
          <b>Home again</b> · {reunion}
        </p>
        <p>
          <b>Still missing</b> · No stories approved for publication. Private
          flags stay out of this edition.
        </p>
        <p className="rounded-lg border border-dashed border-current/30 p-3">
          Sponsor placement · vacant
        </p>
      </article>
      <label className="block">
        Edit sample tip · temporary only
        <textarea
          className="block w-full rounded-lg border border-current/20 bg-transparent p-2"
          value={tip}
          maxLength={180}
          onChange={(e) => edit(e.target.value)}
        />
      </label>
    </details>
  );
}
