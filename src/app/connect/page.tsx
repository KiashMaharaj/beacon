'use client';
import { Back } from '@/components/layout/Back';
import { useState, useEffect } from 'react';
import { z } from 'zod';
import Link from 'next/link';
import { useBeacon } from '@/lib/store';
import { readBook, writeBook, type Book } from '@/lib/care';
import { desk, field, textLink, localDay } from '@/lib/clientDesk';
import { normalize, Tile } from '@/components/care/DirectoryLogo';
import { Button } from '@/components/ui/Button';

const storage = 'beacon.client.invite';
const schema = z.object({
  business: z.string(),
  sector: z.string(),
  place: z.string(),
  expires: z.string(),
});
export default function Connect() {
  const { ready, signedIn, user, signOut } = useBeacon();
  const [id, set] = useState<string>();
  useEffect(() => {
    function capture() {
      try {
        const hash = location.hash.slice(1);
        if (hash) {
          history.replaceState(history.state, '', '/connect');
          sessionStorage.removeItem(storage);
        }
        const key = z
          .string()
          .uuid()
          .parse(hash || sessionStorage.getItem(storage));
        sessionStorage.setItem(storage, key);
        set(key);
      } catch {
        set('');
      }
    }
    capture();
    window.addEventListener('hashchange', capture);
    return () => window.removeEventListener('hashchange', capture);
  }, []);
  return (
    <main className="mx-auto max-w-lg space-y-5 px-5 py-10 text-sm leading-relaxed">
      <Back label="Beacon" fallback={signedIn?"/home":"/"}/>
      <h1 className="font-display text-2xl font-bold">Connect a pet</h1>
      {!ready || id === undefined ? (
        <p role="status">Checking account…</p>
      ) : !id ? (
        <p role="alert">Reopen the original link in a browser with session storage enabled.</p>
      ) : !signedIn ? (
        <>
          <p>
            Use the email you gave the business. After confirming your account, return here or
            reopen the link. You choose what to share.
          </p>
          <Link
            className="block rounded-full bg-harbor-800 py-3 text-center font-bold text-white"
            href="/welcome?mode=login&next=connect"
          >
            Sign in
          </Link>
          <Link className={textLink} href="/welcome?mode=signup&next=connect">
            Create a free account
          </Link>
        </>
      ) : (
        <Review owner={user.id} key={user.id + id} id={id} switchUser={signOut} />
      )}
    </main>
  );
}
function Review({ owner, id, switchUser }: { owner: string; id: string; switchUser: () => void }) {
  const [info, set] = useState<z.infer<typeof schema> | null>(),
    [book, save] = useState<Book>(),
    [petId, select] = useState(''),
    [client, name] = useState(''),
    [photo, pic] = useState(''),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [done, finish] = useState(''),
    [agree, check] = useState(false),
    [adding, add] = useState(false);
  const pet = book?.pets.find((p) => p.id === petId);
  useEffect(() => {
    let alive = true;
    desk(schema.nullable(), 'preview', { id })
      .then(async (value) => {
        if (!alive) return;
        set(value);
        if (value) {
          const b = await readBook(owner);
          if (!b.cloud) throw Error();
          if (alive) save(b);
        }
      })
      .catch(() => {
        if (alive) fail('Could not load the invitation. Please reload.');
      });
    return () => {
      alive = false;
    };
  }, [id, owner]);
  async function decide(op: string) {
    wait(true);
    fail('');
    try {
      const args =
        op === 'accept' && pet && info
          ? {
              id,
              agree,
              client: client.trim(),
              pet: pet.id,
              portrait: photo || null,
              identity: {
                business: info.business,
                sector: info.sector,
                place: info.place,
                name: pet.name,
                species: pet.species,
              },
            }
          : { id };
      if (!(await desk(z.boolean().nullable(), op, args))) throw Error();
      finish(op === 'accept' ? 'Pet connected' : 'Invitation declined');
      sessionStorage.removeItem(storage);
    } catch {
      check(false);
      fail(
        'Check My providers before retrying. This pet may already be linked or the invitation may have ended.',
      );
    } finally {
      wait(false);
    }
  }
  if (done)
    return (
      <>
        <p role="status" className="text-lg font-bold">
          {done}
        </p>
        {done === 'Pet connected' && (
          <div className="space-y-2">
            <p>Service reminders are off. To receive dates in Beacon, open Sharing preferences in My providers.</p>
            <p className="text-sm">You can unlink there at any time. Revoke separate record access in My record requests.</p>
          </div>
        )}
        <Link className={textLink} href="/providers">
          My providers · permissions and reminders →
        </Link>
      </>
    );
  return (
    <>
      {error && (
        <p role="alert">
          {error}{' '}
          <button className="underline" onClick={() => location.reload()}>
            Reload
          </button>
        </p>
      )}
      {info === null ? (
        <p role="alert">
          This link is unavailable. Check the invited email and My providers. It may have expired,
          been used or cancelled.
        </p>
      ) : !info && !error ? (
        <p role="status">Checking invitation…</p>
      ) : null}
      {info && (
        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className="rounded-2xl bg-harbor-900 p-4 text-white">
            <p className="text-xs">Verified business · {info.sector}</p>
            <h2 className="break-words text-xl font-bold">{info.business}</h2>
            <p>Invite expires {localDay(info.expires)}</p>
          </div>
          {book && (adding || !book.pets.length) ? (
            <form
              className="space-y-3"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget),
                  key = crypto.randomUUID();
                wait(true);
                fail('');
                try {
                  const updated = await writeBook(owner, book, [
                    ...book.pets,
                    {
                      id: key,
                      name: String(f.get('name')).trim(),
                      species: f.get('species') as 'dog' | 'cat' | 'other',
                      breed: '',
                      birth: '',
                      chip: '',
                      colour: '',
                      clinic: '',
                      events: [],
                    },
                  ]);
                  save(updated);
                  select(key);
                  add(false);
                  check(false);
                  pic('');
                } catch {
                  fail('Could not save this pet. Reload and try again.');
                } finally {
                  wait(false);
                }
              }}
            >
              <label className="block">
                Pet name
                <input name="name" maxLength={60} required className={field} />
              </label>
              <label className="block">
                Species
                <select className={field} name="species">
                  <option value="dog">Dog</option>
                  <option value="cat">Cat</option>
                  <option value="other">Other</option>
                </select>
              </label>
              <Button type="submit">Save private pet</Button>
              {book.pets.length > 0 && (
                <button className={textLink} type="button" onClick={() => add(false)}>
                  Cancel
                </button>
              )}
            </form>
          ) : book ? (
            <>
              <label className="block">
                Pet to connect
                <select
                  className={field}
                  value={petId}
                  onChange={(e) => {
                    select(e.target.value);
                    check(false);
                    pic('');
                  }}
                >
                  <option value="">Choose a pet</option>
                  {book.pets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · {p.species}
                    </option>
                  ))}
                </select>
              </label>
              <button className={textLink} onClick={() => add(true)}>
                Add a different pet
              </button>
              {pet && (
                <>
                  <label className="block">
                    Your display name for this business
                    <input
                      value={client}
                      maxLength={60}
                      className={field}
                      onChange={(e) => {
                        name(e.target.value);
                        check(false);
                      }}
                    />
                  </label>
                  {pet.photo && (
                    <button
                      className={textLink}
                      onClick={async () => {
                        check(false);
                        if (photo) {
                          pic('');
                          return;
                        }
                        wait(true);
                        try {
                          if (!pet.photo?.startsWith('data:image/jpeg;base64,')) throw Error();
                          pic(
                            await normalize(
                              new Blob(
                                [
                                  Uint8Array.from(atob(pet.photo.split(',')[1]), (c) =>
                                    c.charCodeAt(0),
                                  ),
                                ],
                                { type: 'image/jpeg' },
                              ),
                            ),
                          );
                        } catch {
                          fail('Photo unavailable. You can still connect without it.');
                        } finally {
                          wait(false);
                        }
                      }}
                    >
                      {photo ? 'Remove thumbnail' : 'Include a small photo'}
                    </button>
                  )}
                  <div className="flex items-center gap-3 rounded-xl border border-current/20 p-3">
                    <Tile name={pet.name} pixels={photo} />
                    <div className="min-w-0 break-words">
                      <strong>
                        {pet.name} · {pet.species}
                      </strong>
                      <p>{client.trim() || 'Enter your display name'}</p>
                    </div>
                  </div>
                  <p>
                    The business already has your invitation email. Only this saved identity is
                    shared. No medical records, phone number or other pets. The business can log
                    visits. Unlink in My providers to end access. Stored history may remain. Record
                    shares and reminders are separate.
                  </p>
                  <label className="flex gap-3 items-start">
                    <input
                      className="mt-1 h-5 w-5 shrink-0"
                      type="checkbox"
                      checked={agree}
                      onChange={(e) => check(e.target.checked)}
                    />
                    I agree to share these details with {info.business} until I unlink.
                  </label>
                  <Button disabled={!client.trim() || !agree} onClick={() => decide('accept')}>
                    Connect pet
                  </Button>
                </>
              )}
            </>
          ) : null}
          <button
            className="block min-h-11 underline"
            onClick={() => {
              if (confirm('Decline this invitation?')) void decide('decline');
            }}
          >
            Decline invitation
          </button>
        </fieldset>
      )}
      <div className="flex justify-between">
        <Link href="/providers" className={textLink}>
          My providers
        </Link>
        <button disabled={busy} className={textLink} onClick={switchUser}>
          Switch account
        </button>
      </div>
    </>
  );
}
