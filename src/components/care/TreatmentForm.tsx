'use client';

import { useState } from 'react';
import { Input, Select } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { day, type Pet, type Task } from '@/lib/care';
import { categories, products, recordTreatment } from '@/lib/treatments';
import { Picker } from './Provider';

function displayDate(date: string) {
  return new Date(date + 'T12:00:00').toLocaleDateString('en-ZA', {
    day: 'numeric', month: 'short', year: 'numeric',
  });
}

export function TreatmentForm({ pet, entry, completing, busy, save, cancel }: {
  pet: Pet; entry?: Task; completing: boolean; busy: boolean;
  save: (events: Task[], notice: string) => void; cancel: () => void;
}) {
  const [category, setCategory] = useState(entry?.treatment?.category ?? categories[0]);
  const [product, setProduct] = useState(entry?.treatment?.product ?? '');
  const [provider, setProvider] = useState(entry?.provider);
  const [given, setGiven] = useState(entry?.done ?? '');
  const [due, setDue] = useState(entry && !entry.done && !completing ? entry.date : '');
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState('');
  const recording = !entry || !!entry.done || completing;
  const following = entry && pet.events.find(t => t.treatment?.previous === entry.id);
  const labels = products(pet, category);
  return (
    <Card className="p-4">
      <form className="space-y-4" onChange={() => setError('')} onSubmit={e => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        if (!confirmed || busy) return;
        try {
          const events = recordTreatment(pet.events, { category, product, given, due, provider,
            notes: String(data.get('notes') ?? ''), time: String(data.get('time') || '') || undefined },
            day(), entry);
          setError('');
          save(events, due ? 'Saved to Planner. Import the calendar event for an alert.' : 'Treatment saved in care history.');
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Check the dates.');
        }
      }}>
        <h2 className="break-words font-display text-lg font-bold">{recording ? 'Treatment for ' : 'Reminder for '}{pet.name}</h2>
        <label className="block">Category
          <Select value={category} onChange={e => {
            setCategory(e.target.value as typeof category); setProduct(''); setConfirmed(false);
          }}>{categories.map(c => <option key={c}>{c}</option>)}</Select>
        </label>
        <label className="block">Product or treatment (optional)
          <Input value={product} maxLength={65} list="treatment-names" placeholder="Type the name on your record"
            onChange={e => { setProduct(e.target.value); setConfirmed(false); }} />
          <datalist id="treatment-names">{labels.map(p => <option key={p} value={p} />)}</datalist>
          <span className="text-sm">Use your own label or a matching suggestion. These are for record keeping only.</span>
        </label>
        {recording && <label className="block">Date given
          <Input type="date" required max={day()} value={given} onChange={e => { setGiven(e.target.value); setConfirmed(false); }} />
        </label>}
        {following ? <p className="text-sm">A following entry already exists. Edit its date separately in the timeline.</p> :
          <label className="block">{recording ? 'Next due date (optional)' : 'Due date'}
            <Input type="date" required={!recording} value={due} onChange={e => { setDue(e.target.value); setConfirmed(false); }} />
          </label>}
        {due && <label className="block">Reminder time (optional)
          <Input type="time" name="time" defaultValue={completing ? '' : entry?.time} onChange={() => setConfirmed(false)} />
          <span className="text-sm">Due dates appear in Beacon. Add the event to your calendar for an alert.</span>
        </label>}
        <Picker value={provider} change={setProvider} />
        <label className="block">Notes (optional)<Input name="notes" maxLength={180} defaultValue={entry?.source} /></label>
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" className="h-5 w-5 shrink-0" checked={confirmed} required onChange={e => setConfirmed(e.target.checked)} />
          <span>I checked these dates against my records or care instructions.
            {given && <strong className="block">Given · {displayDate(given)}</strong>}
            {due && <strong className="block">Due · {displayDate(due)}</strong>}
          </span>
        </label>
        {error && <p role="alert" className="text-sm font-semibold text-rose-800 dark:text-rose-200">{error}</p>}
        <Button fullWidth type="submit" loading={busy}>{given && due ? 'Save treatment and reminder' : recording ? 'Save treatment' : 'Save reminder'}</Button>
        <Button fullWidth type="button" variant="ghost" disabled={busy} onClick={cancel}>Cancel</Button>
      </form>
    </Card>
  );
}
