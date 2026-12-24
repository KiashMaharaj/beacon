'use client';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Select, Textarea, Input } from '@/components/ui/Field';
import { PetPhoto } from '@/components/pets/PetPhoto';
import {
  HeartIcon,
  HomeIcon,
  ShieldIcon,
  SparkleIcon,
  CheckIcon,
  ChevronRightIcon,
  CameraIcon,
  ShareIcon,
} from '@/components/ui/icons';
import { type Pet } from '@/lib/care';
import {
  type Service,
  templates,
  labels,
  fields,
  packetSchema,
  type Packet,
  type RequestRow,
} from '@/lib/intake';
import {
  assemble,
  empty,
  filled,
  purposes,
  prompts,
  summaryText,
  type ResponseItem,
} from '@/lib/pack';
import { documentImage } from '@/lib/document-image';
import styles from './pack.module.css';

const icons = {
  Clinic: HeartIcon,
  Grooming: SparkleIcon,
  Boarding: HomeIcon,
  Insurance: ShieldIcon,
};
const secondary = 'text-sm text-ink-muted dark:text-stone-300';
const panel = 'rounded-3xl bg-white p-4 shadow-card dark:bg-stone-900 sm:p-6';
export function Preview({ data }: { data: Packet }) {
  return (
    <article className={'record-print ' + styles.paper}>
      <header>
        <span>Beacon · {data.purpose ? purposes[data.purpose].title : 'Pet records'}</span>
        <h3>{data.pet}</h3>
      </header>
      {(data.answers ?? []).map((a, i) => (
        <section key={i}>
          <h4>{a.item}</h4>
          <p>{a.answer}</p>
        </section>
      ))}
      {data.details.length > 0 && (
        <section>
          <h4>Pet details</h4>
          {data.details.map((d) => (
            <p key={d}>{d}</p>
          ))}
        </section>
      )}
      {data.dates.length > 0 && (
        <section>
          <h4>Care timeline</h4>
          {data.dates.map((d, i) => (
            <p key={i}>{d}</p>
          ))}
        </section>
      )}
      {data.note && (
        <section>
          <h4>Message from the owner</h4>
          <p>{data.note}</p>
        </section>
      )}
      {data.photos.map((photo, i) => (
        <figure key={i}>
          <figcaption>
            {i + 1}. {photo.title}
          </figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo.image} alt={photo.title} className="max-h-[65vh] w-full object-contain" />
        </figure>
      ))}
      <footer>Owner supplied. Review original documents with the provider.</footer>
    </article>
  );
}

function Export({ packet }: { packet: Packet }) {
  const [file, setFile] = useState<File>();
  const [status, setStatus] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    import('@/lib/record-pdf')
      .then((m) => m.recordPDF(packet))
      .then((pdf) => {
        if (live) setFile(pdf);
      })
      .catch(() => {
        if (live) setFailed(true);
      });
    return () => {
      live = false;
    };
  }, [packet]);
  function download() {
    if (!file) return;
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    setStatus('Download requested. Look for ' + file.name + ' in your downloads.');
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(summaryText(packet));
      setStatus('Summary copied without photos.');
    } catch {
      setStatus('Copy unavailable. Select the preview text to copy it manually.');
    }
  }
  return (
    <div className="space-y-3">
      {!failed && (
        <Button fullWidth loading={!file} onClick={download}>
          {file ? 'Download PDF' : 'Preparing PDF…'}
        </Button>
      )}
      {failed && (
        <p role="status">
          Use Print and choose Save as PDF to preserve the original text and images.
        </p>
      )}
      {file && navigator.canShare?.({ files: [file] }) && (
        <Button
          fullWidth
          variant="secondary"
          onClick={async () => {
            try {
              await navigator.share({ files: [file] });
            } catch (e) {
              if (!(e instanceof Error && e.name === 'AbortError'))
                setStatus('Download the PDF and attach it in your messaging app.');
            }
          }}
        >
          <ShareIcon />
          Share PDF
        </Button>
      )}
      <div className="flex flex-wrap gap-2">
        <Button className="grow" variant="outline" onClick={copy}>
          Copy text
        </Button>
        <Button className="grow" variant="outline" onClick={() => window.print()}>
          Print
        </Button>
      </div>
      <p role="status" className={secondary}>
        {status || 'The PDF is created on this device. Only send it to someone you trust.'}
      </p>
    </div>
  );
}

function Choices({
  pet,
  item,
  index,
  type,
  value,
  change,
  save,
  locked,
  onReading,
}: {
  pet: Pet;
  item: string;
  index: number;
  type: Service;
  value: ResponseItem;
  change: (v: ResponseItem) => void;
  save: (skip: boolean) => void;
  locked: boolean;
  onReading: (v: boolean) => void;
}) {
  const [error, setError] = useState('');
  const match = /date|treatment|vaccin|record|invoice|report|evidence|certificate/i.test(item);
  const sorted = [...pet.events].sort((a, b) => (b.done ?? b.date).localeCompare(a.done ?? a.date));
  function choice(key: string, name: string) {
    return (
      <label key={key} className={styles.check}>
        <input
          type="checkbox"
          checked={value.keys.includes(key)}
          onChange={(e) =>
            change({
              ...value,
              keys: e.target.checked ? [...value.keys, key] : value.keys.filter((k) => k !== key),
            })
          }
        />
        <span>{name}</span>
      </label>
    );
  }
  const details = fields.filter((f) => pet[f]);
  return (
    <div className="space-y-3 px-4 pb-4">
      <label className="block text-sm font-bold">
        Your answer
        <Textarea
          className="mt-1 min-h-20 font-medium"
          value={value.answer}
          maxLength={350}
          placeholder={
            prompts[item] ??
            (index === 0 ? purposes[type].hint : 'Type an answer or select a record below.')
          }
          onChange={(e) => change({ ...value, answer: e.target.value })}
        />
      </label>
      {details.length > 0 && (
        <details open={!match && index !== 0}>
          <summary className="font-bold">Saved details · {details.length}</summary>
          {details.map((f) => choice(f, labels[f] + ' · ' + pet[f]))}
        </details>
      )}
      {sorted.length > 0 && (
        <details open={/date|treatment/i.test(item)}>
          <summary className="font-bold">Care dates · {sorted.length}</summary>
          <div className="max-h-56 overflow-y-auto">
            {sorted.map((t) =>
              choice(t.id, (t.done ? 'Completed ' : 'Due ') + (t.done ?? t.date) + ' · ' + t.title),
            )}
          </div>
        </details>
      )}
      {!!pet.documents?.length && (
        <details open={match}>
          <summary className="font-bold">Saved photos · {pet.documents.length}</summary>
          {pet.documents.map((d) => choice(d.id, d.title))}
        </details>
      )}
      {value.extra ? (
        <div className="space-y-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt="Attachment preview"
            src={value.extra.image}
            className="max-h-48 w-full rounded-xl object-contain"
          />
          <label>
            Photo title
            <Input
              maxLength={60}
              value={value.extra.title}
              onChange={(e) =>
                change({ ...value, extra: { image: value.extra!.image, title: e.target.value } })
              }
            />
          </label>
          <Button variant="outline" onClick={() => change({ ...value, extra: undefined })}>
            Remove photo
          </Button>
        </div>
      ) : (
        <label className={styles.upload}>
          <CameraIcon /> {locked ? 'Reading…' : 'Attach a photo'}
          <input
            type="file"
            className="sr-only"
            accept="image/jpeg,image/png,image/webp"
            onChange={async (e) => {
              const input = e.currentTarget,
                file = input.files?.[0];
              if (!file) return;
              setError('');
              onReading(true);
              try {
                const image = await documentImage(file);
                change({ ...value, extra: { title: item.slice(0, 60), image } });
              } catch {
                setError('Try a smaller JPEG, PNG or WebP under 12 MB.');
              } finally {
                input.value = '';
                onReading(false);
              }
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      <p className={secondary}>
        New photos and answers are for this pack only. Check photos for private details.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className="grow"
          disabled={!filled(value) || !!(value.extra && !value.extra.title.trim())}
          onClick={() => save(false)}
        >
          Next item →
        </Button>
        <Button variant="ghost" onClick={() => save(true)}>
          {filled(value) ? 'Clear & skip' : 'Skip item'}
        </Button>
      </div>
    </div>
  );
}

export function Composer({
  pets,
  initial,
  initialService,
  request,
  busy,
  send,
}: {
  pets: Pet[];
  initial?: string;
  initialService?: Service;
  request?: RequestRow;
  busy: boolean;
  send?: (data: Packet) => void;
}) {
  const [id, setId] = useState(initial);
  const [type, setType] = useState<Service | undefined>(request?.service ?? initialService);
  const [entries, setEntries] = useState<ResponseItem[]>([]);
  const [note, setNote] = useState('');
  const [index, open] = useState(0);
  const [reading, setReading] = useState(false);
  const [confirmed, confirm] = useState(false);
  const [review, setReview] = useState<Packet>();
  const start = useRef<HTMLDivElement>(null);
  const pet = pets.find((p) => p.id === id) ?? pets[0];
  const items = request?.items ?? (type ? templates[type] : []);
  const responses = items.map((_, i) => entries[i] ?? empty);
  const count = responses.filter(filled).length;
  const skipped = responses.filter((r) => r.skip).length;
  const focus = (pos = -1) =>
    requestAnimationFrame(() => {
      const el = pos < 0 ? start.current : document.getElementById('pack-item-' + pos);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView?.({ block: 'start' });
    });
  function reset() {
    if (
      (count || note.trim()) &&
      !window.confirm('Clear your selections, new photos and answers to start a different pack?')
    )
      return false;
    setEntries([]);
    setNote('');
    open(0);
    confirm(false);
    setReview(undefined);
    return true;
  }
  if (!pet)
    return (
      <div className={panel}>
        <h2 className="text-2xl font-bold">Start with a pet</h2>
        <p className="my-3">
          Save their name and species. You can add dates and document photos as you build the pack.
        </p>
        <Link className="inline-flex min-h-12 items-center font-bold underline" href="/care">
          Create a pet ID →
        </Link>
      </div>
    );
  const packet = type ? assemble(pet, type, items, responses, note) : undefined;
  const valid =
    packet && packetSchema.safeParse(packet).success && !packet.photos.some((x) => !x.title.trim());
  const stage = review ? 3 : type ? 2 : 1;
  function edit(i: number, item: ResponseItem) {
    confirm(false);
    setEntries(responses.map((v, k) => (i === k ? { ...item, skip: false } : v)));
  }
  function next(i: number, skip: boolean) {
    if (skip) setEntries(responses.map((v, k) => (i === k ? { ...empty, skip: true } : v)));
    const remaining = responses
      .map((_, k) => (i + 1 + k) % items.length)
      .find((k) => k !== i && !filled(responses[k]) && !responses[k].skip);
    open(remaining ?? -1);
    focus(remaining ?? items.length);
  }
  return (
    <div ref={start} tabIndex={-1} className="scroll-mt-24 space-y-4 focus:outline-none">
      <div className={styles.steps}>
        {['Purpose', 'Records', 'Review'].map((label, i) => (
          <span
            key={label}
            aria-current={stage === i + 1 ? 'step' : undefined}
            data-active={stage >= i + 1}
          >
            {i + 1} · {label}
          </span>
        ))}
      </div>
      <fieldset disabled={busy || reading} className="min-w-0 space-y-4">
        {!review && (
          <div className="pet-passport flex items-center gap-3 rounded-3xl bg-harbor-800 p-4 text-white">
            <div className="h-16 w-16 shrink-0">
              <PetPhoto photoUrl={pet.photo} species={pet.species} alt="" rounded="rounded-2xl" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-harbor-100">
                {type ? purposes[type].title : 'Preparing records for'}
              </p>
              {pets.length > 1 ? (
                <Select
                  aria-label="Pet"
                  className="mt-1 min-h-11 truncate border-none bg-white py-2 font-bold text-ink"
                  value={pet.id}
                  onChange={(e) => {
                    if (reset()) {
                      setId(e.target.value);
                      focus();
                    }
                  }}
                >
                  {pets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </Select>
              ) : (
                <h2 className="break-words text-2xl font-bold">{pet.name}</h2>
              )}
            </div>
          </div>
        )}
        {!type ? (
          <section className="space-y-3">
            <h2 className="text-2xl font-extrabold tracking-tight">
              What are you getting ready for?
            </h2>
            <p className={secondary}>
              Reuse saved records or add a photo here. Get one PDF to send by email, WhatsApp or
              your provider’s portal.
            </p>
            <div className={styles.purposes}>
              {(Object.keys(purposes) as Service[]).map((t) => {
                const Icon = icons[t];
                return (
                  <button
                    key={t}
                    onClick={() => {
                      setType(t);
                      focus();
                    }}
                  >
                    <span>
                      <Icon className="h-6 w-6" />
                    </span>
                    <div>
                      <strong>{purposes[t].title}</strong>
                      <p>{purposes[t].description}</p>
                    </div>
                    <ChevronRightIcon />
                  </button>
                );
              })}
            </div>
          </section>
        ) : !review && packet ? (
          <>
            <section className="space-y-2">
              <div className="flex flex-wrap items-center justify-between">
                <h2 className="text-xl font-extrabold">
                  {request ? 'Requested items' : 'Your checklist'}
                </h2>
                {!request && (
                  <button
                    className={styles.action}
                    onClick={() => {
                      if (reset()) {
                        setType(undefined);
                        focus();
                      }
                    }}
                  >
                    Change purpose
                  </button>
                )}
              </div>
              <p className={secondary}>
                {request
                  ? 'Follow the request below.'
                  : 'These are suggestions. Check what your provider requires.'}{' '}
                Only selected details, your answers and {pet.name}’s name and species will be
                included.
              </p>
              <div className="flex items-center justify-between gap-2 text-sm font-bold">
                <span>
                  {count} of {items.length} included
                </span>
                <span>{skipped} skipped</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-stone-200 dark:bg-stone-700">
                <div
                  className="h-full rounded-full bg-harbor-600 dark:bg-harbor-300"
                  style={{ width: (100 * count) / items.length + '%' }}
                />
              </div>
            </section>
            {items.map((item, i) => {
              const value = responses[i],
                included = filled(value);
              return (
                <section key={type + i} className={styles.item} data-open={i === index}>
                  <button
                    id={'pack-item-' + i}
                    className={styles.toggle}
                    aria-expanded={index === i}
                    onClick={() => {
                      open(index === i ? -1 : i);
                      if (index !== i) focus(i);
                    }}
                  >
                    <span data-done={included}>{included ? <CheckIcon /> : i + 1}</span>
                    <div className="min-w-0 flex-1 break-words">
                      <strong>{item}</strong>
                      <p className={secondary}>
                        {included ? 'Included' : value.skip ? 'Skipped' : 'Add an answer or record'}
                      </p>
                    </div>
                    <ChevronRightIcon className={index === i ? 'rotate-90 h-5 w-5' : 'h-5 w-5'} />
                  </button>
                  {index === i && (
                    <Choices
                      pet={pet}
                      key={pet.id}
                      item={item}
                      index={i}
                      type={type}
                      value={value}
                      change={(v) => edit(i, v)}
                      save={(skip) => next(i, skip)}
                      locked={reading}
                      onReading={setReading}
                    />
                  )}
                </section>
              );
            })}
            <div tabIndex={-1} id={'pack-item-' + items.length} className="scroll-mt-24 space-y-3">
              <label className="block font-bold">
                Extra note (optional)
                <Textarea
                  maxLength={700}
                  className="mt-1 font-normal"
                  value={note}
                  onChange={(e) => {
                    setNote(e.target.value);
                    confirm(false);
                  }}
                  placeholder="Anything else the recipient should know?"
                />
              </label>
              <p className={secondary}>
                {packet.photos.length} of 3 photos · {packet.dates.length} of 40 care dates
              </p>
              {!valid && (
                <p role="alert">
                  Choose up to three named photos and 40 dates. Remove extra items above.
                </p>
              )}
              <Button
                fullWidth
                disabled={!valid}
                onClick={() => {
                  setReview(packet);
                  confirm(false);
                  focus();
                }}
              >
                Review pack →
              </Button>
            </div>
          </>
        ) : (
          review && (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold">Ready to review</h2>
                <button
                  className={styles.action}
                  onClick={() => {
                    setReview(undefined);
                    confirm(false);
                    focus();
                  }}
                >
                  Edit pack
                </button>
              </div>
              {count < items.length && (
                <div className={styles.notice}>
                  <strong>Left out of this pack</strong>
                  <p>{items.filter((_, i) => !filled(responses[i])).join(' · ')}</p>
                  <button
                    className={styles.action}
                    onClick={() => {
                      const i = responses.findIndex((r) => !filled(r));
                      open(i);
                      setReview(undefined);
                      confirm(false);
                      focus(i);
                    }}
                  >
                    Review missing items →
                  </button>
                </div>
              )}
              <Preview data={review} />
              {request && send ? (
                <div className={panel}>
                  <label className="flex items-start gap-3">
                    <input
                      className="mt-1 h-5 w-5 shrink-0"
                      type="checkbox"
                      checked={confirmed}
                      onChange={(e) => confirm(e.target.checked)}
                    />
                    <span className="min-w-0 break-words">
                      I verified {request.provider_email} independently and agree to share this copy
                      until {new Date(request.expires_at).toLocaleDateString('en-ZA')}. They may
                      save a copy.
                    </span>
                  </label>
                  <Button
                    className="mt-4"
                    fullWidth
                    disabled={!confirmed || Date.parse(request.expires_at) <= Date.now()}
                    onClick={() => send(review)}
                  >
                    Share selected records
                  </Button>
                </div>
              ) : (
                <Export packet={review} />
              )}
            </>
          )
        )}
      </fieldset>
    </div>
  );
}
