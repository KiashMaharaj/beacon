'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Select, Textarea } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { type Pet } from '@/lib/care';
import {
  type Service,
  templates,
  labels,
  fields,
  makePacket,
  type Packet,
  packetSchema,
  type RequestRow,
} from '@/lib/intake';

export function Preview({ data }: { data: Packet }) {
  return (
    <article className="record-print space-y-3 break-words rounded-2xl border border-harbor-200 bg-white p-4 text-ink">
      <p className="text-xs font-bold uppercase tracking-widest text-harbor-700">
        Beacon · Owner record
      </p>
      <h3 className="text-xl font-extrabold">{data.pet}</h3>
      {data.details.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {data.dates.map((line, i) => (
        <p key={i}>{line}</p>
      ))}
      {data.note && <p className="whitespace-pre-wrap">{data.note}</p>}
      {data.photos.map((photo, i) => (
        <figure key={i}>
          <figcaption className="mb-2 font-bold">{photo.title}</figcaption>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photo.image}
            alt={photo.title}
            className="max-h-[65vh] w-full rounded-xl object-contain"
          />
        </figure>
      ))}
      <p className="text-sm text-ink-muted">
        Supplied by the owner. No veterinary verification, booking or claim approval.
      </p>
    </article>
  );
}

export function Composer({
  pets,
  initial,
  request,
  busy,
  send,
}: {
  pets: Pet[];
  initial?: string;
  request?: RequestRow;
  busy: boolean;
  send?: (data: Packet) => void;
}) {
  const [id, setId] = useState(initial);
  const [type, setType] = useState<Service>(request?.service ?? 'Clinic');
  const [selection, setSelection] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [confirmed, confirm] = useState(false);
  const pet = pets.find((p) => p.id === id) ?? pets[0];
  if (!pet)
    return (
      <Link href="/care" className="block rounded-2xl bg-harbor-100 p-4 font-bold text-harbor-900">
        Create a pet ID to prepare records →
      </Link>
    );
  const packet = makePacket(pet, selection, note);
  const valid = packetSchema.safeParse(packet).success;
  function choice(key: string, title: string) {
    return (
      <label
        key={key}
        className="flex min-h-12 items-center gap-3 border-b border-harbor-200/50 py-2"
      >
        <input
          type="checkbox"
          className="h-5 w-5 shrink-0"
          checked={selection.includes(key)}
          onChange={(e) => {
            confirm(false);
            setSelection(
              e.target.checked ? [...selection, key] : selection.filter((k) => k !== key),
            );
          }}
        />
        <span className="min-w-0 break-words">{title}</span>
      </label>
    );
  }
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block font-bold">
          Pet
          <Select
            value={pet.id}
            onChange={(e) => {
              setId(e.target.value);
              setSelection([]);
              setNote('');
              confirm(false);
            }}
          >
            {pets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </label>
        {!request && (
          <label className="block font-bold">
            Prepare for
            <Select
              value={type}
              onChange={(e) => {
                setType(e.target.value as Service);
                setSelection([]);
                setNote('');
              }}
            >
              {Object.keys(templates).map((t) => (
                <option key={t}>{t}</option>
              ))}
            </Select>
          </label>
        )}
      </div>
      {!request && (
        <div className="rounded-2xl bg-harbor-50 p-4 text-harbor-900">
          <strong>Suggested checklist</strong>
          <p>{templates[type].join(' · ')}</p>
          <p className="mt-1 text-sm">Check the provider’s requirements before sharing.</p>
        </div>
      )}
      <p>Name and species are included. Choose any additional information below.</p>
      <div>{fields.filter((f) => pet[f]).map((f) => choice(f, labels[f] + ' · ' + pet[f]))}</div>
      <Link
        className="inline-flex min-h-11 items-center font-bold underline"
        href={'/care?pet=' + pet.id}
      >
        Edit profile or add documents
      </Link>
      {pet.events.length > 0 && (
        <div>
          <strong>Care dates</strong>
          {pet.events.map((t) =>
            choice(t.id, (t.done ? 'Completed ' : 'Due ') + (t.done ?? t.date) + ' · ' + t.title),
          )}
        </div>
      )}
      {!!pet.documents?.length && (
        <div>
          <strong>Document photos · up to three</strong>
          {pet.documents.map((d) => choice(d.id, d.title))}
        </div>
      )}
      <label className="block font-bold">
        Message
        <Textarea
          maxLength={700}
          value={note}
          placeholder="What should the provider know?"
          onChange={(e) => {
            setNote(e.target.value);
            confirm(false);
          }}
        />
      </label>
      <h3 className="font-bold">Review exactly what’s included</h3>
      <Preview data={packet} />
      {!valid && <p role="alert">Choose at most three photos and 40 care dates.</p>}
      {request && send ? (
        <>
          <label className="flex items-start gap-3 break-words">
            <input
              className="mt-1 h-5 w-5 shrink-0"
              type="checkbox"
              checked={confirmed}
              onChange={(e) => confirm(e.target.checked)}
            />
            <span className="min-w-0">
              I verified {request.provider_email} independently and agree to share this copy with
              that account until the request expires. They may save a copy.
            </span>
          </label>
          <Button fullWidth disabled={!confirmed || !valid} onClick={() => send(packet)}>
            Share selected records
          </Button>
        </>
      ) : (
        <>
          <Button fullWidth disabled={!valid} onClick={() => window.print()}>
            Print or save as PDF
          </Button>
          <p className="text-sm">
            Nothing is sent automatically. Use your provider’s usual channel to send your saved
            file.
          </p>
        </>
      )}
    </fieldset>
  );
}
