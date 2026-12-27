'use client';
import { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import Link from 'next/link';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { getBrowserClient } from '@/lib/supabase/client';
import type { Pet } from '@/lib/care';
import type { Json } from '@/lib/database.types';

const details = z.object({
  place: z.string(),
  business: z.string(),
  sector: z.string(),
});
const summary = z.object({
  name: z.string(),
  species: z.string(),
  since: z.string(),
});
const mine = summary
  .merge(details)
  .extend({ id: z.string(), active: z.boolean() });
type Row = z.infer<typeof mine> | z.infer<typeof summary>;
const panel =
  'my-4 rounded-2xl border border-current/15 p-4 space-y-3 text-sm break-words';
async function call(
  op: string,
  target: string | null = null,
  pet: string | null = null,
  consent: Json = null,
  pg = 0,
) {
  const result = await getBrowserClient()?.rpc('pet_connections', {
    op,
    target,
    pet,
    consent,
    pg,
  });
  if (!result || result.error) throw Error();
  return result.data;
}
export function Offer({ id, pets }: { id: string; pets?: Pet[] }) {
  const [info, set] = useState<z.infer<typeof details>>();
  const [chosen, choose] = useState('');
  const [checked, check] = useState(false);
  const [state, status] = useState('');
  useEffect(() => {
    let active = true;
    call(pets ? 'review' : 'offer', id)
      .then((data) => {
        if (active) set(details.safeParse(data).data);
      })
      .catch(() => {
        if (active) status('offline');
      });
    return () => {
      active = false;
    };
  }, [id, pets]);
  if (state === 'offline')
    return (
      <p role="status">
        Connections unavailable. Reopen this request to retry.
      </p>
    );
  if (!info) return null;
  if (!pets)
    return (
      <div className="text-center">
        <QRCodeSVG
          data-testid="invite-qr"
          className="mx-auto h-auto max-w-full"
          size={196}
          marginSize={4}
          level="M"
          title="Scan invitation"
          value={location.origin + '/invite#' + id}
        />
        <p>
          Private invitation · {info.business}. Only the invited email can
          accept, once, before expiry. Scanning shares nothing.
        </p>
      </div>
    );
  if (state === 'done')
    return (
      <p role="status">
        Pet linked.{' '}
        <Link className="underline" href="/providers">
          My providers
        </Link>
      </p>
    );
  const pet = pets.find((p) => p.id === chosen);
  return (
    <div className={panel}>
      <h3 className="font-bold">Connect with {info.business} · optional</h3>
      <p>
        Verified listing · {info.sector}. Link one pet per invitation. Linking
        shares only a snapshot of their name and species until you unlink in My
        providers. Record packs expire separately.
      </p>
      {!pets.length ? (
        <p>Save a pet below to connect.</p>
      ) : (
        <>
          <label className="block">
            Pet to link
            <select
              className="block w-full rounded-xl bg-transparent p-3"
              value={chosen}
              disabled={state === 'busy'}
              onChange={(e) => {
                choose(e.target.value);
                check(false);
              }}
            >
              <option value="">Choose a pet</option>
              {pets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.species}
                </option>
              ))}
            </select>
          </label>
          {pet && (
            <>
              <label className="flex gap-3 py-2">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={(e) => check(e.target.checked)}
                />
                Show {pet.name} ({pet.species}) to {info.business} until I
                unlink.
              </label>
              <Button
                type="button"
                disabled={!checked || state === 'busy'}
                onClick={async () => {
                  status('busy');
                  try {
                    if (
                      (await call('link', id, pet.id, {
                        ...info,
                        name: pet.name,
                        species: pet.species,
                      })) === true
                    ) {
                      status('done');
                      return;
                    }
                  } catch {}
                  check(false);
                  status('failed');
                }}
              >
                Link pet
              </Button>
            </>
          )}
          {state === 'failed' && (
            <p role="alert">
              Could not link. Check My providers for an existing link or reopen
              the request.
            </p>
          )}
        </>
      )}
    </div>
  );
}
export function Connections({ provider = false }: { provider?: boolean }) {
  const [rows, set] = useState<Row[]>([]);
  const [page, go] = useState(0);
  const [count, refresh] = useState(0);
  const [phase, status] = useState('loading');
  const [message, say] = useState('');
  useEffect(() => {
    let current = true,
      busy = false;
    async function load() {
      if (busy) return;
      busy = true;
      try {
        const data = await call(
          provider ? 'roster' : 'mine',
          null,
          null,
          null,
          page,
        );
        const list = provider
          ? summary.array().parse(data)
          : mine.array().parse(data);
        if (current) {
          set(list);
          status('ready');
        }
      } catch {
        if (current) {
          set([]);
          status('error');
        }
      } finally {
        busy = false;
      }
    }
    load();
    const poll = setInterval(() => {
      if (!document.hidden) load();
    }, 30000);
    window.addEventListener('focus', load);
    return () => {
      current = false;
      clearInterval(poll);
      window.removeEventListener('focus', load);
    };
  }, [provider, page, count]);
  function reload(n: number) {
    set([]);
    go(n);
    status('loading');
    refresh((x) => x + 1);
  }
  const groups = new Map<string, Row[]>();
  for (const row of rows.slice(0, 25)) {
    const key = 'sector' in row ? row.sector : 'Linked pets';
    groups.set(key, [...(groups.get(key) || []), row]);
  }
  return (
    <section className={panel}>
      <h2 className="text-base font-bold">
        {provider ? 'Ongoing connections' : 'Connected pets'}
      </h2>
      <p>
        Only the name and species saved at linking are visible until unlinking.{' '}
        {provider ? (
          'Record access is separate.'
        ) : (
          <>
            Unlinking leaves timed shares unchanged.{' '}
            <Link href="/requests" className="underline">
              Review expiry or revoke record packs
            </Link>
          </>
        )}
      </p>
      {message && <p role="status">{message}</p>}
      {phase === 'loading' ? (
        <p role="status">Loading connections…</p>
      ) : phase === 'error' ? (
        <p role="alert">Connections unavailable.</p>
      ) : !rows.length ? (
        <p>
          {page
            ? 'End of list.'
            : provider
              ? 'No linked pets yet.'
              : 'Open a verified provider’s invitation and select a pet to connect.'}
        </p>
      ) : (
        Array.from(groups, ([key, list]) => (
          <div key={key}>
            <h3 className="font-bold">{key}</h3>
            {list.map((r, i) => (
              <div
                className="flex flex-wrap items-center justify-between gap-2 border-t border-current/10 py-3"
                key={i}
              >
                <div className="min-w-0">
                  {'business' in r && (
                    <p className="font-semibold">
                      {r.business}
                      {!r.active && ' · access paused'}
                    </p>
                  )}
                  <p>
                    {r.name} · {r.species} · since{' '}
                    {new Date(r.since).toLocaleDateString('en-ZA')}
                  </p>
                </div>
                {'id' in r && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      if (
                        !confirm(
                          'Unlink ' +
                            r.name +
                            ' from ' +
                            r.business +
                            '? Revoke any shared records separately in My record requests.',
                        )
                      )
                        return;
                      try {
                        if ((await call('unlink', r.id)) !== true)
                          throw Error();
                        say('Pet unlinked.');
                      } catch {
                        say(
                          'Could not confirm unlinking. Check the list and retry.',
                        );
                      }
                      reload(0);
                    }}
                  >
                    Unlink
                  </Button>
                )}
              </div>
            ))}
          </div>
        ))
      )}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="ghost" onClick={() => reload(page)}>
          Refresh connections
        </Button>
        {!!page && (
          <Button size="sm" onClick={() => reload(page - 1)}>
            Earlier
          </Button>
        )}
        {rows.length > 25 && (
          <Button size="sm" onClick={() => reload(page + 1)}>
            More connections
          </Button>
        )}
      </div>
    </section>
  );
}
