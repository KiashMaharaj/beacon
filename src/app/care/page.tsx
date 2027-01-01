'use client';
import { FamilyStrip,enabled } from '@/components/care/FamilyStrip';
import { TreatmentForm } from '@/components/care/TreatmentForm';
import { sampleCoat } from '@/lib/coat';
import { ProfileSearch } from '@/components/care/ProfileSearch';
import { Picker, Details, resolveProvider, type Provider } from '@/components/care/Provider';

import { useEffect, useState, useRef, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Guard } from '@/components/layout/Guard';
import { AppShell } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Input, Select } from '@/components/ui/Field';
import { PetPhoto } from '@/components/pets/PetPhoto';
import { PhotoUpload } from '@/components/pets/PhotoUpload';
import { CameraIcon, PlusIcon, CalendarIcon, BellIcon, ClockIcon } from '@/components/ui/icons';
import { Records } from '@/components/care/Records';
import { Handoff } from '@/components/care/Handoff';
import { VetScan } from '@/components/care/VetScan';
import { useBeacon } from '@/lib/store';
import {
  calendar,
  day,
  moveToAccount,
  readBook,
  writeBook,
  type Book,
  type Pet,
  type Task,
} from '@/lib/care';

const subtle = 'text-sm text-ink-muted dark:text-stone-400';
const heading = 'font-display text-lg font-bold';
const link = 'text-sm font-bold text-harbor-700 dark:text-harbor-300';
function pretty(date: string) {
  return new Date(date + 'T12:00:00').toLocaleDateString('en-ZA', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
async function thumbnail(url?: string) {
  if (!url || (url.startsWith('data:image/jpeg;') && url.length < 150000)) return url;
  const img = new Image();
  img.src = url;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 320;
  const size = Math.min(img.width, img.height);
  canvas
    .getContext('2d')!
    .drawImage(img, (img.width - size) / 2, (img.height - size) / 2, size, size, 0, 0, 320, 320);
  return canvas.toDataURL('image/jpeg', 0.8);
}

function ProfileForm({
  pet,
  save,
  cancel,
  remove,
}: {
  pet?: Pet;
  save: (p: Pet) => void;
  cancel?: () => void;
  remove?: () => void;
}) {
  const [photo, setPhoto] = useState(pet?.photo);
  const [colour, setColour] = useState(pet?.colour ?? '');
  const [suggestion, suggest] = useState<string | null>();
  const [error, setError] = useState('');
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    if (!value('name')) return setError('Enter your pet’s name.');
    try {
      save({
        ...pet,
        id: pet?.id ?? crypto.randomUUID(),
        name: value('name'),
        species: value('species') as Pet['species'],
        birth: value('birth'),
        breed: value('breed'),
        colour: value('colour'),
        chip: value('chip'),
        clinic: value('clinic'),
        clinicId: value('clinicId') || undefined,
        weight: value('weight'),
        allergies: value('allergies'),
        medication: value('medication'),
        conditions: value('conditions'),
        handling: value('handling'),
        insurance: value('insurance'),
        photo: await thumbnail(photo),
        events: pet?.events ?? [],
      });
    } catch {
      setError('Try a smaller photo or remove it.');
    }
  }
  return (
    <Card className="p-5">
      <form className="space-y-4 text-sm font-medium" onSubmit={submit}>
        <div>
          <h2 className="text-2xl font-extrabold">{pet ? 'Edit pet ID' : 'Create a pet ID'}</h2>
          <p className={subtle + ' mt-1'}>
            Start with a name and species. You can add the rest later.
          </p>
        </div>
        <label className="block">
          Pet name
          <Input
            required
            name="name"
            defaultValue={pet?.name}
            maxLength={60}
            placeholder="Your pet’s name"
          />
        </label>
        <label className="block">
          Species
          <Select name="species" defaultValue={pet?.species}>
            <option value="dog">Dog</option>
            <option value="cat">Cat</option>
            <option value="other">Other</option>
          </Select>
        </label>
        <details
          open={Boolean(pet)}
          className="space-y-3 rounded-2xl bg-harbor-50 p-4 dark:bg-stone-800"
        >
          <summary className="font-bold">Photo and pet details</summary>
          <PhotoUpload value={photo} onChange={(v) => {setPhoto(v ?? undefined);suggest(undefined);}}
            sample={(img,x,y)=>{try {suggest(sampleCoat(img,x,y));}catch {suggest(null);}}} />
          {suggestion !== undefined && <div className="rounded-xl border p-3">
            <p role="status">{suggestion ? 'Possible coat colour · '+suggestion : 'Try another spot in natural light or enter the colour yourself.'}</p>
            {suggestion && !colour.trim() && <button className={link+' min-h-11 mr-4'} type="button"
              onClick={()=>{setColour(suggestion);suggest(undefined);}}>Use {suggestion}</button>}
            {suggestion && colour.trim() && <p className={subtle}>Your colour is unchanged. Edit it below if needed.</p>}
            <button type="button" className={link+' min-h-11'} onClick={()=>suggest(undefined)}>Dismiss</button>
          </div>}
          <div className="grid grid-cols-2 gap-3">
            <label>
              Breed
              <Input name="breed" placeholder="Mixed or unknown" defaultValue={pet?.breed} maxLength={80} />
            </label>
            <label>
              Colour
              <Input name="colour" value={colour} onChange={e=>setColour(e.target.value)} maxLength={60} />
            </label>
          </div>
          <label className="block">
            Date of birth
            <Input type="date" name="birth" max={day()} defaultValue={pet?.birth} />
          </label>
          <label className="block">
            Microchip number
            <Input name="chip" defaultValue={pet?.chip} maxLength={40} />
          </label>
          <ProfileSearch field="clinic" initial={pet?.clinic} initialId={pet?.clinicId} />
          <ProfileSearch field="insurance" initial={pet?.insurance} />
          <label className="block">
            Last recorded weight (kg)
            <Input
              type="number"
              min="0.001"
              max="9999"
              step="0.001"
              name="weight"
              defaultValue={pet?.weight}
            />
          </label>
          {(['allergies', 'medication', 'conditions', 'handling'] as const).map((key, i) => (
            <label key={key} className="block">
              {['Allergies', 'Current medication', 'Medical conditions', 'Handling preferences'][i]}
              <Input name={key} maxLength={300} defaultValue={pet?.[key]} />
            </label>
          ))}
          <p className={subtle}>Saving a microchip number here does not register it.</p>
        </details>
        {error && <p role="alert">{error}</p>}
        <Button fullWidth type="submit">
          Save pet
        </Button>
        {remove && (
          <details className="space-y-2 rounded-xl border border-current/15 p-3 text-sm">
            <summary className="cursor-pointer py-3 font-bold">Manage pet</summary>
            <strong>Before deleting a pet</strong>
            <p>Deleting this profile and its care history leaves published reports, linked provider snapshots and separately shared packs in place. Unlink and revoke separately before deleting.</p>
            <Link className="block py-3 font-bold underline" href="/providers">Review and unlink providers</Link>
            <Link className="block py-3 font-bold underline" href="/requests">Review and revoke shared packs</Link>
            <button type="button" className="min-h-11 font-bold text-rose-700 dark:text-rose-300" onClick={remove}>
              Delete profile
            </button>
          </details>
        )}
        <div className="flex justify-between">
          {cancel && (
            <Button type="button" variant="outline" onClick={cancel}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </Card>
  );
}

function Care({ owner }: { owner: string }) {
  const [shared, setShared] = useState(false);
  const { reports } = useBeacon();
  const router = useRouter();
  const [book, setBook] = useState<Book>();
  const [selected, select] = useState('');
  const [panel, setPanel] = useState<'new' | 'edit' | 'treatment' | 'given' | 'task' | 'history' | 'share' | 'scan' | ''>(
    '',
  );
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState('');
  const [repeat, setRepeat] = useState('');
  const [section, setSection] = useState('Overview');
  const [provider, setProvider] = useState<Provider>();
  const [editing, setEditing] = useState<Task>();
  useEffect(() => {
    let cancelled = false;
    readBook(owner)
      .then(async (value) => {
        if (cancelled) return;
        setBook(value);
        try {
          const params = new URLSearchParams(location.search);
          const target = params.get('pet');
          const action = params.get('action');
          if (action === 'history' && params.get('moment') === '1') setRepeat('Favourite memory');
          const listing = params.get('provider');
          if (listing && action === 'task') {
            const tag = await resolveProvider(listing).catch(() => undefined);
            if (cancelled) return;
            if (tag) {
              setProvider(tag);
              setRepeat(
                tag.kind === 'Clinic'
                  ? 'Vet appointment'
                  : tag.kind === 'Boarding'
                    ? 'Boarding visit'
                    : tag.kind === 'Shelter'
                      ? 'Other'
                      : 'Grooming',
              );
            } else setError('Listing unavailable. Choose another provider or enter one manually.');
          }
          if (params.get('add') === '1' || action) {
            setSection(action === 'new' ? 'Overview' : 'Timeline');
            if (value.pets.length)
              setPanel(
                action === 'treatment' || action === 'scan' || action === 'history' || action === 'new' ? action : 'task',
              );
            window.history.replaceState(window.history.state, '', '/care');
          }
          if (target && value.pets.some((p) => p.id === target)) {
            select(target);
            sessionStorage.setItem('beacon.selected.' + owner, target);
            const anchor = location.hash.slice(1);
            const entry = value.pets
              .find((p) => p.id === target)
              ?.events.find((t) => 'entry-' + t.id === anchor);
            if (entry || ['history', 'upcoming'].includes(anchor)) setSection('Timeline');
            window.history.replaceState(window.history.state, '', '/care');
            if (
              ['history', 'upcoming', 'lost'].includes(anchor) ||
              value.pets
                .find((p) => p.id === target)
                ?.events.some((t) => 'entry-' + t.id === anchor)
            )
              requestAnimationFrame(() =>
                document.getElementById(anchor)?.scrollIntoView({ block: 'start' }),
              );
          } else select(sessionStorage.getItem('beacon.selected.' + owner) ?? '');
        } catch {}
      })
      .catch(() => {
        if (!cancelled) setError('Unable to load your care records. Reload to try again.');
      });
    return () => {
      cancelled = true;
    };
  }, [owner]);
  const pet = book?.pets.find((p) => p.id === selected) ?? book?.pets[0];
  function choose(id: string) {
    select(id);
    if (id !== pet?.id) setSection('Overview');
    setPanel('');
    setRepeat('');
    setProvider(undefined);
    setMessage('');
    setEditing(undefined);
    try {
      sessionStorage.setItem('beacon.selected.' + owner, id);
    } catch {}
  }
  async function transfer() {
    if (!book?.pending || lock.current) return;
    if (
      !confirm(
        'Move the listed profiles, including documents, insurance, photos, chip numbers, notes and reminders, to your private account? Beacon will clear the browser copies after verifying the transfer.',
      )
    )
      return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      const saved = await moveToAccount(owner, book);
      setBook(saved);
      setMessage('Saved to your account. Sign in on another device to see your pets.');
    } catch {
      setError(
        'Transfer could not be verified. Your browser records were kept. Reload to check for changes or conflicting profiles.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function save(pets: Pet[], id: string, notice: string, stay = false) {
    if (!book || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      if (
        new Blob([JSON.stringify(pets)]).size > 2850000 &&
        JSON.stringify(pets).length >= JSON.stringify(book.pets).length
      ) {
        setError(
          'Care storage is nearly full. Download and remove a document photo before adding more.',
        );
        return;
      }
      const saved = await writeBook(owner, book, pets);
      setBook(saved);
      if (!stay && !book.pets.length && (provider?.id || repeat === 'Favourite memory')) {
        select(id);
        setPanel(provider?.id ? 'task' : 'history');
      } else if (!stay) choose(id);
      setMessage(notice);
    } catch {
      setError(
        'Changes were not saved. Check storage or your connection and reload before retrying.',
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  function update(p: Pet, notice: string, stay = false) {
    const list = book!.pets;
    return save(
      list.some((x) => x.id === p.id) ? list.map((x) => (x.id === p.id ? p : x)) : [...list, p],
      p.id,
      notice,
      stay,
    );
  }
  function add(
    title: string,
    date: string,
    source: string,
    scan = false,
    time?: string,
    past = false,
  ) {
    if (!pet) return;
    const id = scan || past ? undefined : editing?.id;
    if (
      pet.events.some(
        (t) =>
          t.id !== id &&
          t.title === title &&
          t.date === date &&
          t.time === time &&
          (t.provider?.id ?? t.provider?.name) === (provider?.id ?? provider?.name),
      )
    ) {
      setError('That reminder already exists.');
      return;
    }
    if (provider && !provider.name.trim())
      return setError('Enter a business name or remove the provider.');
    const item: Task = {
      provider,
      origin: scan ? 'scan' : 'owner',
      title,
      date,
      source,
      time,
      done: past ? date : undefined,
      id: id ?? crypto.randomUUID(),
    };
    void update(
      { ...pet, events: [...pet.events.filter((t) => t.id !== id), item] },
      past ? 'Added to care history.' : 'Reminder saved. Add it to your calendar for an alert.',
      scan,
    );
  }
  function lost(p: Pet) {
    try {
      const { name, breed, species, colour } = p;
      sessionStorage.setItem('beacon.lostDraft', JSON.stringify({ name, breed, species, colour }));
      sessionStorage.setItem('beacon.lostPet', owner + '|' + p.id);
      sessionStorage.removeItem('beacon.lostReport');
    } catch {}
    router.push('/report/missing');
  }
  useEffect(() => {
    if (!book || lock.current) return;
    try {
      const id = sessionStorage.getItem('beacon.lostReport');
      const key = sessionStorage.getItem('beacon.lostPet');
      const target = book.pets.find((p) => owner + '|' + p.id === key);
      if (!id || !target || !reports.some((r) => r.id === id && r.reporterId === owner)) return;
      sessionStorage.removeItem('beacon.lostReport');
      sessionStorage.removeItem('beacon.lostPet');
      void update({ ...target, report: id }, 'Missing report linked.');
    } catch {}
    // Consume the handoff once, after the signed-in user's reports have loaded.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book, owner, reports]);
  useEffect(() => {
    if (panel === 'task' || panel === 'scan') setSection('Timeline');
    if (panel === 'history' || panel === 'treatment' || panel === 'given') setSection('Timeline');
    if (panel) document.getElementById('care-editor')?.scrollIntoView({ block: 'start' });
  }, [panel, editing, repeat, book]);
  const report = reports.find((r) => r.id === pet?.report && r.status === 'active');
  const open = (pet?.events ?? [])
    .filter((x) => !x.done)
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
  const done = (pet?.events ?? [])
    .filter((x) => x.done)
    .sort((a, b) => b.done!.localeCompare(a.done!));
  function treatmentEditor(entry?: Task, complete = false) {
    setEditing(entry);
    setProvider(undefined);
    setError('');
    setMessage('');
    setPanel(complete ? 'given' : 'treatment');
  }
  const eventIndex = new Map(pet?.events.map(t => [t.id, t]));
  function task(t: Task) {
    const prior = t.treatment?.previous ? eventIndex.get(t.treatment.previous) : undefined;
    const previous = prior?.title === t.title ? prior.done : undefined;
    return (
      <div
        key={t.id}
        id={'entry-' + t.id}
        className="scroll-mt-24 space-y-2 border-t border-stone-200 py-4 dark:border-stone-700"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0 break-words">
            <strong>{t.title}</strong>
            <p className={subtle}>
              {t.done
                ? 'Completed ' + pretty(t.done)
                : (t.date < day() ? 'Overdue · ' : t.date === day() ? 'Today · ' : '') +
                  pretty(t.date) +
                  (t.time ? ' at ' + t.time : '')}
            </p>
          </div>
          {t.treatment ? (
            <Button variant="outline" size="sm" onClick={() => treatmentEditor(t, !t.done)}>
              {t.done ? 'Edit record' : 'Mark given'}
            </Button>
          ) : (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                update(
                  {
                    ...pet!,
                    events: pet!.events.map((x) =>
                      x.id === t.id ? { ...x, done: t.done ? undefined : day() } : x,
                    ),
                  },
                  t.done ? 'Reminder restored.' : 'Added to care history.',
                )
              }
            >
              {t.done ? 'Reopen' : 'Done'}
            </Button>
          )}
        </div>
        {!t.done && previous && <p className={subtle}>Last given · {pretty(previous)}</p>}
        <Details
          task={t}
          pet={pet!.id}
          save={(provider) =>
            void update(
              {
                ...pet!,
                events: pet!.events.map((x) =>
                  x.id === t.id ? { ...x, provider, origin: 'owner' } : x,
                ),
              },
              'Provider updated.',
            )
          }
        />
        {t.source && (
          <p className="break-words text-sm text-ink-muted dark:text-stone-300">
            Note · {t.source}
          </p>
        )}
        <div className="flex flex-wrap gap-x-3">
          {!t.done && (
            <>
              <a
                className={link}
                download="Beacon.ics"
                href={
                  'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendar(pet!.name, t))
                }
              >
                Add to calendar
              </a>
              <button
                className={link}
                onClick={() => {
                  if (t.treatment) return treatmentEditor(t);
                  setEditing(t);
                  setProvider(t.provider);
                  setPanel('task');
                }}
              >
                Edit
              </button>
            </>
          )}
          {t.done && !t.treatment && (
            <button
              className={link}
              onClick={() => {
                setEditing(undefined);
                setRepeat(t.title);
                setProvider(t.provider);
                setPanel('task');
              }}
            >
              Schedule next
            </button>
          )}
          <button
            className={subtle}
            onClick={() => {
              if (confirm('Remove this entry from Beacon? Calendar copies will remain.'))
                void update(
                  { ...pet!, events: pet!.events.filter((x) => x.id !== t.id) },
                  'Entry removed.',
                );
            }}
          >
            Remove
          </button>
        </div>
      </div>
    );
  }
  return (
    <AppShell
      title="My pets"
      action={
        <Link
          href="/alerts"
          aria-label="Neighbourhood alerts"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-white shadow-soft dark:bg-stone-800"
        >
          <BellIcon aria-hidden />
        </Link>
      }
    >
      <div className="space-y-4 text-ink dark:text-cream-50">
        <FamilyStrip key={owner} onShared={setShared} pet={pet} />
        {error && (
          <p className="rounded-2xl bg-rose-100 p-3 text-sm text-rose-900" role="alert">
            {error}{' '}
            <button className="underline" onClick={() => location.reload()}>
              Reload
            </button>
          </p>
        )}
        {!book && !error && <p role="status">Loading your pets…</p>}
        {book && (
          <fieldset className="pet-workspace min-w-0 space-y-3" disabled={busy}>
            <details className="text-sm text-ink-muted dark:text-stone-400">
              <summary className="font-semibold">
                {book.cloud ? 'Private · Saved to your account' : 'Saved on this browser only'}
              </summary>
              <p className="mt-1">
                {book.cloud
                  ? 'Your care records are separate from public pet reports.'
                  : 'Use a personal device. Clearing site data removes your pet profiles and reminders.'}
              </p>
            </details>
            {book.pending && !panel && (
              <Card className="space-y-3 p-4">
                <h2 className={heading}>Use these pets on other devices</h2>
                <p className={subtle + ' break-words'}>
                  Saved on this browser · {book.pending.pets.map((p) => p.name).join(', ')}
                </p>
                <p className={subtle}>
                  Move these profiles and their care history to your private account. Existing
                  account profiles stay intact.
                </p>
                <Button fullWidth onClick={transfer}>
                  Move to my account
                </Button>
              </Card>
            )}
            {pet && (
              <div className="flex flex-wrap items-center gap-2">
                {book.pets.map((p) => (
                  <button
                    key={p.id}
                    aria-pressed={pet.id === p.id}
                    onClick={() =>
                      panel === 'treatment' && !editing
                        ? select(p.id)
                        : panel === 'task' && !editing && provider ? select(p.id) : choose(p.id)
                    }
                    className={
                      'max-w-full truncate rounded-full px-4 py-2 text-sm font-semibold ' +
                      (pet.id === p.id ? 'bg-harbor-700 text-white' : 'bg-stone-100 text-stone-700')
                    }
                  >
                    {p.name}
                  </button>
                ))}
                <button onClick={() => setPanel('new')} className={link}>
                  + Add pet
                </button>
              </div>
            )}
            <div role="status" className={link + ' empty:hidden'}>
              {busy ? 'Saving…' : message}
            </div>
            {!pet && shared && panel !== 'new' && (
              <button className={link} onClick={()=>setPanel('new')}>Add a different pet</button>
            )}
            {!pet && !shared && (
              <div className="relative overflow-hidden rounded-3xl">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/pet-care.webp"
                  alt="A dog and a tabby cat"
                  className="h-44 w-full object-cover object-[50%_41%]"
                />
              </div>
            )}
            {!pet && shared && panel !== 'new' ? null : !pet || panel === 'new' || panel === 'edit' ? (
              <ProfileForm
                key={panel + pet?.id}
                pet={panel === 'edit' ? pet : undefined}
                save={(p) => update(p, 'Pet ID saved.')}
                cancel={pet ? () => setPanel('') : undefined}
                remove={
                  panel === 'edit' && pet
                    ? () => {
                        if (
                          confirm(
                            `Permanently delete ${pet.name}’s profile and care history? Published reports, provider links and shared packs may remain. Cancel to review access first.`,
                          )
                        )
                          void save(
                            book.pets.filter((p) => p.id !== pet.id),
                            '',
                            'Profile deleted.',
                          );
                      }
                    : undefined
                }
              />
            ) : (
              <>
                <div
                  role="group"
                  aria-label="Pet sections"
                  className="grid grid-cols-2 gap-1 rounded-3xl bg-harbor-100/70 p-1 min-[435px]:grid-cols-[1fr_0.8fr_1.1fr_1fr] dark:bg-stone-800"
                >
                  {['Overview', 'Health', 'Documents', 'Timeline'].map((label) => (
                    <button
                      key={label}
                      aria-pressed={section === label}
                      onClick={() => {
                        setSection(label);
                        setPanel('');
                        setEditing(undefined);
                        setRepeat('');
                        setProvider(undefined);
                        setMessage('');
                      }}
                      className={
                        'rounded-3xl px-1 text-sm font-bold ' +
                        (section === label
                          ? 'bg-harbor-800 text-white dark:bg-harbor-100 dark:text-harbor-900'
                          : 'hover:underline')
                      }
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {section === 'Overview' && (
                  <>
                    <div className="pet-passport overflow-hidden rounded-4xl bg-harbor-800 p-5 text-white shadow-card">
                      <div className="flex items-center gap-4">
                        <div className="h-24 w-24 sm:h-36 sm:w-36 shrink-0 overflow-hidden rounded-3xl ring-2 ring-white/25">
                          <PetPhoto
                            photoUrl={pet.photo}
                            species={pet.species}
                            alt={pet.name}
                            illoClassName="h-4/5 w-4/5"
                          />
                        </div>
                        <div className="min-w-0 break-words">
                          <p className="text-xs font-bold uppercase tracking-widest text-harbor-100">
                            Beacon ID
                          </p>
                          <h2 className="font-display text-3xl font-bold">{pet.name}</h2>
                          <p className="text-sm capitalize">
                            {[pet.species, pet.breed, pet.colour].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                      </div>
                      <div className="mt-4 space-y-1 break-words text-sm">
                        {pet.birth && <p>Born {pretty(pet.birth)}</p>}
                        {pet.clinic && <p>Vet · {pet.clinic}</p>}
                        {pet.insurance && (
                          <details>
                            <summary>Insurance</summary>
                            {pet.insurance}
                          </details>
                        )}
                        {pet.chip && (
                          <details>
                            <summary>Microchip number</summary>
                            {pet.chip}
                          </details>
                        )}
                      </div>
                      <div className="mt-3 flex items-center justify-between border-t border-white/20 pt-1 text-sm">
                        <span className="font-mono tracking-wider">
                          BC–{pet.id.slice(0, 8).toUpperCase()}
                        </span>
                        <button onClick={() => setPanel('edit')} className="font-bold">
                          Edit ID
                        </button>
                      </div>
                    </div>

                    <button
                      onClick={() => setSection('Timeline')}
                      className="flex w-full items-center justify-between gap-3 rounded-2xl bg-harbor-100 p-4 text-left text-harbor-900 dark:bg-harbor-900 dark:text-white"
                    >
                      <span className="min-w-0 break-words">
                        <strong>
                          {open[0] ? (open[0].date < day() ? 'Overdue' : 'Next up') : 'Plan care'}
                        </strong>
                        <span className="block text-sm">
                          {open[0]
                            ? open[0].title +
                              ' · ' +
                              pretty(open[0].date) +
                              (open[0].provider ? ' · ' + open[0].provider.name : '') +
                              (open[0].time ? ' at ' + open[0].time : '')
                            : 'Set a reminder or scan a vet note'}
                        </span>
                      </span>
                      →
                    </button>
                    {enabled&&<Card className="p-4"><div className="flex items-center justify-between"><h3 className="font-bold">Care history</h3><button className="min-h-11 text-sm font-semibold" onClick={()=>setSection('Timeline')}>Full timeline →</button></div>
                    {done.slice(0,4).map(t=><div key={t.id} className="ml-2 border-l-2 border-harbor-300 pb-3 pl-4 text-sm"><strong className="block break-words">{t.title}</strong>{pretty(t.done!)}{t.provider&&' · '+t.provider.name}</div>)}
                    {!done.length&&<p className="text-sm">Completed care will appear here.</p>}<Link href="/providers" className="inline-block py-3 font-semibold">My providers →</Link></Card>}
                  </>
                )}
                {section === 'Timeline' && (
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      onClick={() => {
                        setEditing(undefined);
                        setRepeat('');
                        setProvider(undefined);
                        setPanel(panel === 'task' ? '' : 'task');
                      }}
                    >
                      <PlusIcon className="h-4 w-4" />
                      Reminder
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setProvider(undefined);
                        setPanel(panel === 'scan' ? '' : 'scan');
                      }}
                    >
                      <CameraIcon className="h-4 w-4" />
                      Scan note
                    </Button>
                  </div>
                )}
                {(section === 'Health' || section === 'Timeline' || section === 'Overview') && (
                  <div className="flex flex-wrap items-center justify-around gap-2">
                    <button className={link + ' min-h-11'} onClick={() => treatmentEditor()}>Log treatment</button>
                    <button
                      className={link + ' py-2'}
                      onClick={() => {
                        setEditing(undefined);
                        setRepeat('');
                        setProvider(undefined);
                        setPanel(panel === 'history' ? '' : 'history');
                      }}
                    >
                      Log past care
                    </button>
                    <button
                      className={link + ' py-2'}
                      aria-expanded={panel === 'share'}
                      onClick={() => setPanel(panel === 'share' ? '' : 'share')}
                    >
                      {panel === 'share' ? 'Close summary' : 'Share summary'}
                    </button>
                  </div>
                )}
                {(panel === 'treatment' || panel === 'given' || panel === 'scan' ||
                  panel === 'task' ||
                  panel === 'history' ||
                  panel === 'share') && (
                  <div id="care-editor" className="scroll-mt-24 scroll-mb-32">
                    {(panel === 'treatment' || panel === 'given') && (
                      <TreatmentForm key={pet.id + panel + editing?.id} pet={pet} entry={editing}
                        completing={panel === 'given'} busy={busy}
                        save={(events, notice) => void update({ ...pet, events }, notice)}
                        cancel={() => choose(pet.id)} />
                    )}
                    {panel === 'share' && <Handoff key={pet.id} pet={pet} />}
                    {panel === 'scan' && (
                      <>
                        <Picker value={provider} change={setProvider} />
                        <VetScan key={pet.id} onAdd={(t, d, s) => add(t, d, s, true)} />
                      </>
                    )}
                    {(panel === 'task' || panel === 'history') && (
                      <Card className="p-4">
                        <form
                          key={editing?.id ?? panel + repeat}
                          className="space-y-3"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const fields = new FormData(e.currentTarget);
                            add(
                              String(fields.get('title')),
                              String(fields.get('date')),
                              String(fields.get('notes')).trim(),
                              false,
                              String(fields.get('time') ?? '') || undefined,
                              panel === 'history',
                            );
                          }}
                        >
                          <p className="text-sm font-bold break-words">For {pet.name}</p>
                          <label className="block">
                            {panel === 'history' ? 'Care or milestone' : 'Care reminder'}
                            <Select
                              name="title"
                              defaultValue={
                                editing?.title ??
                                (repeat || 'Vet appointment')
                              }
                            >
                              {Array.from(
                                new Set(
                                  [
                                    'Vet appointment',
                                    'NexGard',
                                    'Vaccination',
                                    'Deworming',
                                    'Grooming',
                                    'Boarding visit',
                                    ...(panel === 'history'
                                      ? ['Adoption day', 'Milestone', 'Favourite memory']
                                      : []),
                                    'Other',
                                    editing?.title,
                                    repeat,
                                  ].filter(Boolean),
                                ),
                              ).map((x) => (
                                <option key={x}>{x}</option>
                              ))}
                            </Select>
                          </label>
                          <label className="block">
                            {panel === 'history' ? 'Date completed' : 'Due date'}
                            <Input
                              name="date"
                              type="date"
                              required
                              max={panel === 'history' ? day() : undefined}
                              defaultValue={panel === 'history' ? day() : editing?.date}
                            />
                          </label>
                          {panel === 'task' && (
                            <label className="block">
                              Time (optional)
                              <Input type="time" name="time" defaultValue={editing?.time} />
                              <span className={subtle}>
                                Timed calendar exports reserve 30 minutes in local time and request
                                an alert one hour before.
                              </span>
                            </label>
                          )}
                          <Picker value={provider} change={setProvider} />
                          <label className="block">
                            Notes
                            <Input
                              name="notes"
                              maxLength={180}
                              defaultValue={editing?.source}
                              placeholder="Clinic or instructions"
                            />
                          </label>
                          {panel === 'task' && (
                            <label className="flex gap-2 text-sm">
                              <input type="checkbox" required />I checked the date against the
                              appointment or care instructions.
                            </label>
                          )}
                          <Button fullWidth type="submit">
                            {panel === 'history' ? 'Save record' : 'Save reminder'}
                          </Button>
                          <Button
                            fullWidth
                            type="button"
                            variant="ghost"
                            onClick={() => setPanel('')}
                          >
                            Cancel
                          </Button>
                        </form>
                      </Card>
                    )}
                  </div>
                )}
                {section === 'Timeline' && (
                  <Card id="upcoming" className="scroll-mt-24 space-y-2 p-5">
                    <div className="flex items-center justify-between">
                      <h2 className={heading + ' flex items-center gap-2'}>
                        <CalendarIcon aria-hidden /> Coming up · {open.length}
                      </h2>
                      <Link href="/planner" className={link}>
                        All pets →
                      </Link>
                    </div>
                    <p className={subtle}>
                      {open.length
                        ? 'Import an event into your calendar for an alert. Calendar copies do not sync.'
                        : 'Add a reminder or scan a printed vet note to get started.'}
                    </p>
                    {open.map(task)}
                  </Card>
                )}
                {section === 'Health' && (
                  <Card className="space-y-2 break-words p-5">
                    <div className="flex items-center justify-between">
                      <h2 className={heading}>Health profile</h2>
                      <button className={link} onClick={() => setPanel('edit')}>
                        Edit ID
                      </button>
                    </div>
                    {pet.weight && <p>Last recorded weight · {pet.weight} kg</p>}
                    {(['allergies', 'medication', 'conditions', 'handling'] as const).map(
                      (key, i) => (
                        <p key={key}>
                          <strong>
                            {['Allergies', 'Medication', 'Conditions', 'Handling'][i]}
                          </strong>{' '}
                          · {pet[key] || 'Not recorded'}
                        </p>
                      ),
                    )}
                  </Card>
                )}
                {section === 'Timeline' && (
                  <Card id="history" className="scroll-mt-24 p-5">
                    <h2 className={heading + ' mb-2 flex items-center gap-2'}>
                      <ClockIcon aria-hidden />
                      Care history
                    </h2>
                    {done.length ? (
                      done.map(task)
                    ) : (
                      <p className={subtle}>Completed reminders will appear here.</p>
                    )}
                  </Card>
                )}
                {section === 'Documents' && (
                  <>
                    <div className="flex items-center justify-between gap-3">
                      <p className="min-w-0 break-words">
                        <strong>Insurance</strong>
                        <br />
                        {pet.insurance || 'No policy added'}
                      </p>
                      <button className={link} onClick={() => setPanel('edit')}>
                        Edit ID
                      </button>
                    </div>
                    <Records key={pet.id + book.revision} pet={pet} save={update} />
                  </>
                )}
                {(section === 'Overview' || section === 'Documents') && (
                  <Link
                    className="flex w-full justify-between rounded-2xl bg-harbor-100 p-4 font-bold text-harbor-900"
                    href={'/requests?pet=' + pet.id}
                  >
                    Create a PDF for {pet.name} →
                  </Link>
                )}
                {section === 'Overview' && (
                  <Card id="lost" className="scroll-mt-20 space-y-2 p-5">
                    <h2 className={heading}>Lost &amp; found</h2>
                    {report ? (
                      <Link href={'/pets/' + report.id} className={link}>
                        View missing report or mark reunited →
                      </Link>
                    ) : (
                      <>
                        <p className={subtle}>
                          Missing your pet? Start with their ID and review the details before
                          sharing. Care notes stay private.
                        </p>
                        <Button variant="outline" fullWidth onClick={() => lost(pet)}>
                          Start missing report
                        </Button>
                      </>
                    )}
                  </Card>
                )}
              </>
            )}
          </fieldset>
        )}
      </div>
    </AppShell>
  );
}
export default function Page() {
  const { user, isLive } = useBeacon();
  return (
    <Guard>{(!isLive || user.id !== 'demo-user') && <Care key={user.id} owner={user.id} />}</Guard>
  );
}
