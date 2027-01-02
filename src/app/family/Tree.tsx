'use client';
import { useBeacon } from '@/lib/store';
import { useFamilyPictures, SharedFaces } from '@/components/care/FamilyPictures';
import { useMyPortrait } from '@/components/care/PrivateAvatar';
import Link from 'next/link';
import { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Person, useHousehold, type Group } from '@/components/care/Household';
import { family } from '@/components/care/FamilyStrip';
import { Button } from '@/components/ui/Button';
import { PetPhoto } from '@/components/pets/PetPhoto';
import { Card } from '@/components/ui/Card';
import { field, textLink } from '@/lib/clientDesk';
import { readBook, type Pet } from '@/lib/care';
import type { Json } from '@/lib/database.types';

export function Scope() {
  return (
    <div className="space-y-2 rounded-2xl bg-harbor-100/60 p-4 dark:bg-harbor-900">
      <strong>Just the selected pets</strong>
      <p>
        Caregivers see the family name, their nickname, pet names, species and treatment labels,
        dates and times. They can mark existing treatments given. The owner sees who updated care
        and when.
      </p>
      <details>
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">
          What stays private?
        </summary>
        Pet photos, notes, providers, contact details, other people’s details and future pets stay
        private. Keep personal details out of names and treatment labels. Either person can end
        access. Past updates stay in the owner’s history.
      </details>
    </div>
  );
}
export function Tree({ owner }: { owner: string }) {
  const { user } = useBeacon();
  const pixels = useMyPortrait(owner);
  const [reload, refresh] = useState(0);
  const { data, failed } = useHousehold(reload);
  const photos = useFamilyPictures(
    owner,
    data ? [...(data.name ? ['mine'] : []), ...data.shared.map((g) => g.id)] : [],
    pixels,
  );
  const [pets, setPets] = useState<Pet[]>();
  const [bad, error] = useState(false);
  const [busy, wait] = useState(false);
  const [message, say] = useState('');
  const [share, show] = useState('');
  const [mode, edit] = useState(() =>
    new URL(location.href).searchParams.has('invite') ? 'invite' : '',
  );
  useEffect(() => {
    let active = true;
    readBook(owner)
      .then((b) => {
        if (active && b.cloud) setPets(b.pets);
        else if (active) error(true);
      })
      .catch(() => {
        if (active) error(true);
      });
    return () => {
      active = false;
    };
  }, [owner]);
  async function act(op: string, args: Json, success: string) {
    if (busy) return;
    wait(true);
    say('');
    try {
      const result = await family<string | boolean>(op, args);
      show(op === 'issue' ? String(result) : '');
      edit('');
      say(success);
      refresh((x) => x + 1);
    } catch {
      say(
        op === 'issue'
          ? 'Check your selection and nickname. Use a different name for each person. An invitation may already exist or the limit may be reached.'
          : 'Could not update your family. Check your connection and refresh.',
      );
    } finally {
      wait(false);
    }
  }
  if (failed || bad)
    return (
      <button className={textLink} onClick={() => location.reload()}>
        Couldn’t open your family. Retry
      </button>
    );
  if (!data || !pets) return <p role="status">Opening your family…</p>;
  const url = location.origin + '/family#' + share;
  function branch(g: Group, own: boolean) {
    return (
      <Card key={g.id} className="space-y-3 p-4">
        <div className="flex items-center gap-3">
          <Person label={g.label} shared={own} pixels={own ? photos.member(g.id) : pixels} />
          <div className="min-w-0 break-words">
            <strong>{own ? g.label : g.name}</strong>
            <p>
              {own
                ? g.accepted
                  ? 'Caregiver'
                  : 'Invitation pending'
                : 'You · ' + g.label + ' · Caregiver'}
            </p>
            {own && <p>{g.email}</p>}
          </div>
        </div>
        {!own && (
          <>
            <SharedFaces faces={photos.faces(g.id)} />
            {photos.controls(g.id)}
          </>
        )}
        <div className="ml-5 border-l-2 border-harbor-300 pl-4">
          {g.pets.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-x-3">
              {own ? (
                <strong className="break-words">{p.name}</strong>
              ) : (
                <Link href={'/family?link=' + p.id} className={textLink}>
                  {p.name} · Treatments →
                </Link>
              )}
              {own && g.accepted && g.pets.length > 1 && (
                <button
                  className="min-h-11 font-semibold"
                  disabled={busy}
                  onClick={() => {
                    if (confirm('End ' + g.label + '’s access to ' + p.name + ' only?'))
                      void act('revoke', { id: p.id }, 'Updated pet access.');
                  }}
                >
                  Stop sharing {p.name}
                </button>
              )}
            </div>
          ))}
        </div>
        {own && !g.accepted && (
          <>
            <Button variant="secondary" aria-haspopup="dialog" onClick={() => show(g.id)}>
              Share invitation
            </Button>
            {share === g.id && <InviteSheet url={url} close={() => show('')} />}
          </>
        )}
        <button
          className="block min-h-11 font-semibold"
          disabled={busy}
          onClick={() => {
            if (
              confirm(
                'End this invitation or all access for ' +
                  g.label +
                  '? Past updates stay in care history.',
              )
            )
              void act('end', { id: g.id }, 'Family access ended.');
          }}
        >
          {own ? (g.accepted ? 'Remove member' : 'Cancel invitation') : 'Leave family'}
        </button>
      </Card>
    );
  }
  return (
    <div className="space-y-4 break-words text-sm leading-relaxed">
      {message && (
        <p role="status" className="rounded-xl bg-harbor-100 p-3 text-harbor-900">
          {message}
        </p>
      )}
      {photos.message && <p role="status">{photos.message}</p>}
      {data.shared.map((g) => branch(g, false))}
      {(!data.name || mode === 'name') && (
        <Card className="space-y-3 p-5">
          <h2 className="font-display text-2xl font-bold">
            {data.name ? 'Rename your family' : 'Make a home for your pets'}
          </h2>
          <p>
            Your pets stay together on Home. Choose who helps with each one when you invite someone.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void act(
                'name',
                { name: String(new FormData(e.currentTarget).get('name')).trim() },
                'Family saved.',
              );
            }}
          >
            <label className="block font-bold">
              Family name
              <input
                required
                maxLength={42}
                className={field}
                name="name"
                placeholder="The Willow family"
                defaultValue={data.name || ''}
              />
            </label>
            <Button loading={busy}>{data.name ? 'Save name' : 'Create family'}</Button>
            {data.name && (
              <Button type="button" variant="ghost" onClick={() => edit('')}>
                Cancel
              </Button>
            )}
          </form>
        </Card>
      )}
      {data.name && (
        <>
          <section className="rounded-3xl bg-harbor-100 p-4 text-center text-harbor-900 dark:bg-harbor-900 dark:text-white">
            <h2 className="font-display text-2xl font-bold">{data.name}</h2>
            <button className="min-h-11 font-semibold" onClick={() => edit('name')}>
              Rename family
            </button>
            <div className="flex flex-wrap justify-center gap-3">
              <span className="grid justify-items-center">
                <Person label={user.name || 'You'} pixels={pixels} />
                You · Family admin
              </span>
              {data.members
                .filter((g) => g.accepted)
                .map((g) => (
                  <button
                    key={g.id}
                    className="grid max-w-24 justify-items-center"
                    onClick={() => document.getElementById(g.id)?.focus()}
                  >
                    <Person label={g.label} shared pixels={photos.member(g.id)} />
                    {g.label}
                  </button>
                ))}
            </div>
            <div className="mx-auto h-5 w-px bg-current" />
            <h3 className="mx-auto w-fit rounded-full bg-white px-4 py-1 font-bold text-harbor-900">
              Family tree
            </h3>
            <div className="mx-auto h-5 w-px bg-current" />
            <div className="flex flex-wrap justify-evenly gap-y-3 border-t border-harbor-400 pt-3">
              {pets.map((p) => (
                <Link
                  key={p.id}
                  href={'/care?pet=' + p.id}
                  className="w-1/3 max-w-28 px-1 font-bold"
                >
                  <div className="mx-auto mb-1 aspect-square max-w-20 overflow-hidden rounded-full">
                    <PetPhoto photoUrl={p.photo} species={p.species} alt="" />
                  </div>
                  {p.name}
                </Link>
              ))}
            </div>
            <Link href="/care?action=new" className={textLink}>
              + Add pet
            </Link>
          </section>
          {pets.length > 0 &&
            (mode === 'invite' ? (
              <form
                aria-label="Add family member"
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const selection = pets
                    .filter((p) => f.getAll('pet').includes(p.id))
                    .map(({ id, name, species }) => ({ id, name, species }));
                  if (!selection.length || selection.length > 12)
                    return say('Choose between one and twelve pets.');
                  void act(
                    'issue',
                    {
                      pets: selection,
                      label: String(f.get('label')),
                      agree: true,
                    },
                    'Invitation ready.',
                  );
                }}
              >
                <h3 className="text-lg font-bold">Add family member</h3>
                <p>Choose the pets they can help with. Share the link privately with one trusted person.
                  The first eligible person to accept joins immediately. No further approval is needed.</p>
                <p>The link expires in 24 hours. Copy or send it before closing the share sheet.</p>
                <label className="block font-bold">
                  Nickname for their updates
                  <input name="label" required maxLength={30} className={field} />
                </label>
                <fieldset>
                  <legend className="font-bold">Which pets can they help with?</legend>
                  {pets.map((p) => (
                    <label className="flex min-h-11 items-center gap-3" key={p.id}>
                      <input type="checkbox" name="pet" className="h-5 w-5" value={p.id} />
                      {p.name} · {p.species}
                    </label>
                  ))}
                </fieldset>
                <Scope />
                <label className="flex items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 shrink-0" required />
                  Share these pets and their treatment history and upcoming dates.
                </label>
                <Button loading={busy}>Create private link</Button>
                <Button type="button" variant="ghost" onClick={() => edit('')}>
                  Cancel
                </Button>
              </form>
            ) : (
              <Button id="add-member" fullWidth onClick={() => edit('invite')}>
                Add family member
              </Button>
            ))}
          {share.length === 64 && (
            <InviteSheet url={location.origin + '/join-family.html#' + share} close={() => show('')} single />
          )}
          {data.passes?.map((pass) => (
            <Card key={pass.id} className="space-y-2 p-4">
              <strong>{pass.label} · Link pending</strong>
              <p>{pets.filter(p => pass.pets.includes(p.id)).map(p => p.name).join(', ')}</p>
              <p>Expires {new Date(pass.expires).toLocaleString('en-ZA', {dateStyle:'medium',timeStyle:'short'})}.
                Lost the link? Cancel it before creating another.</p>
              <Button variant="outline" disabled={busy} onClick={() => {
                if (confirm('Cancel this link and end access if it was just used?'))
                  void act('cancel_pass', {id:pass.id}, 'Link cancelled.');
              }}>Cancel link</Button>
            </Card>
          ))}
          {photos.controls('mine')}
          {data.members.map((g) => (
            <div key={g.id} id={g.id} tabIndex={-1}>
              {branch(g, true)}
            </div>
          ))}
        </>
      )}

      <Link className={textLink} href="/home">
        Back to Home →
      </Link>
    </div>
  );
}

function InviteSheet({ url, close, single = false }: { single?: boolean; url: string; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const text = single ? 'Join my Pet Family on Beacon. This private link is for you only.' : 'Join my Pet Family on Beacon with the email I invited.';
  const body = encodeURIComponent(text + '\n' + url);
  useEffect(() => {
    const el = dialog.current!;
    const trigger = single ? document.getElementById('add-member') : el.parentElement?.querySelector('button[aria-haspopup="dialog"]');
    el.showModal();
    return () => {
      el.close();
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, [single]);
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus('Private link copied.');
    } catch {
      input.current?.focus();
      input.current?.select();
      setStatus('Copy the selected link below.');
    }
  }
  async function share() {
    try {
      await navigator.share({ title: 'Beacon · Pet Family invitation', text, url });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        setStatus('Sharing is unavailable. Try copying the link.');
      }
    }
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="invite-title"
      onCancel={close}
      className="m-auto max-h-[85dvh] w-[92%] max-w-sm space-y-3 overflow-auto rounded-3xl bg-cream-50 p-5 text-ink shadow-float backdrop:bg-black/50 dark:bg-stone-900 dark:text-cream-50"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id="invite-title" className="text-lg font-bold">Share invitation</h3>
        <Button type="button" variant="ghost" onClick={close}>Close</Button>
      </div>
      <p>{single ? 'One use · 24 hours. The first eligible person to accept joins immediately. Save or send this link now. You cannot reopen it.' : 'Only the invited account can join. The link lasts seven days from creation.'} Beacon hasn’t sent a message.</p>
      <p className="text-sm">Choose an app to pass it the private link. Check the recipient before sending.</p>
      <div className="grid gap-2">
        {typeof navigator.share === 'function' && <Button onClick={share}>Share via device</Button>}
        <Button variant="secondary" onClick={copy}>Copy link</Button>
        <Button variant="outline" onClick={() => window.open('https://wa.me/?text=' + body, '_blank', 'noopener,noreferrer')}>WhatsApp</Button>
        <Button variant="outline" onClick={() => { location.href = 'mailto:?subject=Beacon%20Pet%20Family&body=' + body; }}>Email</Button>
      </div>
      <p role="status">{status}</p>
      <input ref={input} className={field} aria-label="Private invitation link" readOnly
        onFocus={(e) => e.target.select()} value={url} />
      <details>
        <summary className="min-h-11 cursor-pointer py-3 font-semibold">Show QR code</summary>
        <QRCodeSVG className="mx-auto" value={url} title="Private Family invitation" marginSize={4} size={192} />
      </details>
    </dialog>
  );
}
