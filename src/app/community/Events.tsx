'use client';
import { Cover, coverPixels } from './Cover';
import Image from 'next/image';
import { useState, useEffect, useRef } from 'react';
import { getBrowserClient } from '@/lib/supabase/client';
import type { Json } from '@/lib/database.types';
type Row = {
  id: string;
  title: string;
  venue: string;
  starts: string;
  state: string;
  cover?: string;
  summary?: string;
};
type Call = (op: string, args: Json) => Promise<unknown>;
async function member(op: string, args: Json) {
  const response = await getBrowserClient()?.rpc('events', { op, args });
  return response?.error ? null : response?.data;
}
const date = new Intl.DateTimeFormat('en-ZA', {
  timeZone: 'Africa/Johannesburg',
  dateStyle: 'medium',
  timeStyle: 'short',
});
function useFeatureWindow() {
  const [visible, set] = useState(false);
  useEffect(() => {
    const check = () =>
      set(Date.now() < Date.parse('2027-01-23T20:00:00+02:00'));
    check();
    const timer = setInterval(check, 60000);
    return () => clearInterval(timer);
  }, []);
  return visible;
}
function Featured() {
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const dismiss = () => {
    if (dialog.current?.open) history.back();
  };
  useEffect(() => {
    const sync = () => {
      const d = dialog.current;
      if (!d) return;
      if (location.hash === '#events/poster' && history.state?.beaconPoster) {
        if (!d.open) d.showModal();
      } else if (d.open) {
        d.close();
        opener.current?.focus({ preventScroll: true });
      }
    };
    sync();
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);

  return (
    <article className="overflow-hidden rounded-3xl bg-harbor-900 text-white">
      <div className="flex items-center gap-4 p-4 sm:gap-6 sm:p-6">
        <dialog
          ref={dialog}
          aria-label="Event poster"
          className="m-auto max-h-[100dvh] max-w-full bg-transparent text-white backdrop:bg-black/90"
          onCancel={(e) => {
            e.preventDefault();
            dismiss();
          }}
        >
          <button
            type="button"
            onClick={dismiss}
            className="ml-auto block min-h-11 rounded-full bg-black px-4 font-bold"
            aria-label="Close poster"
          >
            Close ×
          </button>
          <Image
            src="/padel-paws-jan-2027.jpg"
            width={900}
            height={1600}
            alt="Padel Paws, rescheduled for 23 January 2027 in Westville"
            className="max-h-[calc(100dvh-4rem)] w-auto object-contain"
            unoptimized
          />
        </dialog>
        <button
          ref={opener}
          type="button"
          onClick={() => {
            history.pushState({ beaconPoster: true }, '', '#events/poster');
            dialog.current?.showModal();
          }}
          aria-label="Open full Padel Paws poster"
          className="block w-[42%] max-w-[190px] shrink-0 rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4"
        >
          <Image
            src="/padel-paws-jan-2027.jpg"
            width={900}
            height={1600}
            sizes="(max-width: 520px) 42vw, 190px"
            loading="eager"
            alt="Padel Paws poster with the new date, Saturday 23 January 2027, from 3 to 8 pm"
            className="block h-auto w-full rounded-xl"
          />
          <span className="flex min-h-11 items-center justify-center text-sm font-semibold underline underline-offset-4">
            Full poster
          </span>
        </button>
        <div className="min-w-0 space-y-3">
          <span className="inline-block rounded-full bg-white/15 px-2.5 py-1 text-xs font-bold">
            Rescheduled
          </span>
          <h3 className="text-lg font-bold leading-tight sm:text-2xl">
            Padel Paws charity tournament
          </h3>
          <p className="font-bold leading-snug">
            <time dateTime="2027-01-23T15:00:00+02:00">
              Sat 23 January 2027
            </time>
            <br />
            15:00–20:00 SAST
          </p>
          <p className="leading-snug">
            Chiltern Park Padel Ace, Pitlochry Rd, Westville
          </p>
        </div>
      </div>
      <div className="border-t border-white/20 px-4 pt-3 pb-1 sm:px-6">
        <p>
          Beacon is sponsoring Padel Paws. Proceeds support Stray Paws and KZN
          Doghouse.
        </p>
        <details>
          <summary className="min-h-11 py-3 font-bold cursor-pointer">
            Family activities and entry
          </summary>
          <p>Games, a movie and snacks. Keep dogs on a leash. No alcohol.</p>
          <p className="mt-2">
            From the organiser’s updated poster. Confirm details before
            travelling.
          </p>
          <a className="inline-block py-3 mr-5 underline" href="tel:0842685777">
            Entry · 084 268 5777
          </a>
          <a
            className="inline-block py-3 underline"
            href="https://www.padelace.co.za/locations/"
            rel="noreferrer"
          >
            Venue details
          </a>
        </details>
      </div>
    </article>
  );
}
export default function Events({ review }: { review?: Call }) {
  const call = review || member;
  const [area, filter] = useState('');
  const [query, search] = useState('');
  const [media, enable] = useState(false);
  const [cover, setCover] = useState<string | null>(null);
  const [imageError, error] = useState('');
  useEffect(() => {
    if (review) return;
    let current = true;
    void member('capabilities', {})
      .then((data) => {
        if (current)
          enable((data as { covers?: boolean } | null)?.covers === true);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [review]);
  const match = (venue: string) =>
    venue.toLowerCase().includes(query.trim().toLowerCase());
  const town = (venue: string) =>
    venue.includes(',') ? venue.split(',').pop()!.trim() : 'Town unspecified';
  const [mode, select] = useState(review ? 'review' : 'list'),
    [page, go] = useState(0),
    [rows, show] = useState<Row[]>(),
    [reload, refresh] = useState(0),
    [failed, fail] = useState(false),
    [busy, wait] = useState(false),
    [notice, say] = useState('');
  useEffect(() => {
    let current = true;
    const read = async () => {
      try {
        const result = await call(mode, {
          page,
          ...(mode === 'list' && media ? { area: query } : {}),
        });
        if (!Array.isArray(result)) throw Error();
        if (current) {
          show(result);
          fail(false);
        }
      } catch {
        if (current) {
          show(undefined);
          fail(true);
        }
      }
    };
    show(undefined);
    fail(false);
    void read();
    const focus = () => {
      if (!document.hidden) refresh((n) => n + 1);
    };
    const timer = setInterval(focus, 60000);
    document.addEventListener('visibilitychange', focus);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', focus);
    };
  }, [mode, page, call, reload, query, media]);
  async function run(op: string, args: Json, form?: HTMLFormElement) {
    if (
      !form &&
      !window.confirm(
        op === 'approve'
          ? 'I checked the venue, text, image permissions and privacy. Publish in Community?'
          : 'Confirm this event decision?',
      )
    )
      return;
    wait(true);
    say('');
    try {
      if ((await call(op, args)) !== true) throw Error();
      if (form) {
        form.reset();
        setCover(null);
        error('');
        form.closest('details')?.removeAttribute('open');
        select('mine');
        go(0);
      }
      say(form ? 'Submitted for review.' : 'Event updated.');
    } catch {
      say(
        form
          ? 'Check your details and submissions limit. Check My events before retrying.'
          : 'Unable to confirm. Check the updated list.',
      );
    } finally {
      wait(false);
      refresh((n) => n + 1);
    }
  }
  const hasFeature =
    useFeatureWindow() &&
    mode === 'list' &&
    page === 0 &&
    match(
      'Westville Durban KwaZulu-Natal KZN Chiltern Park Padel Ace Pitlochry Road',
    );
  const listings = rows?.slice(0, 10);
  const visible =
    mode === 'list'
      ? listings
          ?.filter((r) => match(r.venue))
          .sort((a, b) => town(a.venue).localeCompare(town(b.venue)))
      : listings;
  const control = 'min-h-11 px-3 rounded-xl font-bold underline';
  const field =
    'block w-full min-w-0 rounded-xl bg-transparent border border-current/30 p-3';
  return (
    <section className="my-4 space-y-4 text-sm leading-relaxed break-words">
      <div className="flex flex-wrap items-center">
        {(review
          ? [
              ['review', 'Pending'],
              ['published', 'Published'],
            ]
          : [
              ['list', 'Upcoming'],
              ['mine', 'My events'],
            ]
        ).map(([key, label]) => (
          <button
            key={key}
            disabled={busy}
            aria-pressed={key === mode}
            className={
              control + (key === mode ? ' bg-harbor-100 text-harbor-900' : '')
            }
            onClick={() => {
              select(key);
              go(0);
              say('');
            }}
          >
            {label}
          </button>
        ))}
        <button
          className={control}
          disabled={busy}
          onClick={() => refresh((n) => n + 1)}
        >
          Reload
        </button>
      </div>
      {mode === 'list' && (
        <>
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              go(0);
              search(area.trim());
            }}
          >
            <label className="min-w-0 grow font-semibold">
              Where do you want to go?
              <input
                className={field}
                type="search"
                maxLength={60}
                placeholder="Search town or venue"
                value={area}
                onChange={(e) => filter(e.target.value)}
              />
            </label>
            <button className="min-h-12 rounded-xl bg-harbor-900 px-4 font-bold text-white">
              Search
            </button>
          </form>
          <div className="flex items-center justify-between gap-2 text-ink-soft dark:text-stone-300">
            <span>
              {query || 'All areas'} ·{' '}
              {media ? 'No GPS needed' : 'Matches on this page only'}
            </span>
            {query && (
              <button
                className={control + ' shrink-0'}
                onClick={() => {
                  filter('');
                  search('');
                  go(0);
                }}
              >
                All areas
              </button>
            )}
          </div>
        </>
      )}
      {!review && (
        <details className="rounded-2xl bg-harbor-50 px-4 pb-1 dark:bg-white/10">
          <summary className="cursor-pointer min-h-11 font-bold py-3">
            Submit an event
          </summary>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              const form = e.currentTarget;
              const f = new FormData(form);
              void run(
                media ? 'submit_cover' : 'submit',
                {
                  title: String(f.get('title')),
                  venue: [f.get('venue'), f.get('area')]
                    .map((v) => String(v).trim())
                    .join(', '),
                  ...(media
                    ? {
                        cover,
                        summary: String(f.get('summary')),
                        publish: !!cover,
                      }
                    : {}),
                  start: String(f.get('start')),
                  consent: true,
                },
                form,
              );
            }}
          >
            <p>
              Submit up to three events per 24 hours within the next year. Use
              plain text without links, phone numbers or private addresses. To
              reschedule, cancel in My events and submit again.
            </p>
            <label className="block">
              Event name
              <input
                className={field}
                name="title"
                required
                minLength={4}
                maxLength={80}
              />
            </label>
            <label className="block">
              Public venue
              <input
                className={field}
                name="venue"
                required
                minLength={3}
                maxLength={72}
              />
            </label>
            <label className="block">
              Town or suburb
              <input
                name="area"
                className={field}
                required
                minLength={2}
                maxLength={36}
                pattern="[^,]+"
              />
            </label>
            <label className="block">
              Starts (SAST)
              <input
                className={field}
                type="datetime-local"
                name="start"
                required
              />
            </label>
            {media && (
              <fieldset disabled={busy} className="space-y-2">
                <label className="block">
                  Short description (optional)
                  <textarea name="summary" maxLength={220} className={field} />
                </label>
                <p>
                  Optional cover · JPEG or PNG up to 4 MB. Keep private details
                  out of the image.
                </p>
                {cover && <Cover data={cover} />}
                <label className="relative inline-flex min-h-11 items-center rounded-xl bg-harbor-900 px-4 font-bold text-white focus-within:ring-2">
                  {cover ? 'Replace image' : 'Choose image'}
                  <input
                    type="file"
                    accept="image/png,image/jpeg"
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      wait(true);
                      error('');
                      setCover(null);
                      try {
                        setCover(await coverPixels(file));
                      } catch {
                        error(
                          'Choose a valid JPEG or PNG up to 4 MB and 16 megapixels.',
                        );
                      } finally {
                        wait(false);
                      }
                    }}
                  />
                </label>
                {cover && (
                  <button
                    type="button"
                    className={control}
                    onClick={() => setCover(null)}
                  >
                    Remove image
                  </button>
                )}
                {imageError && <p role="alert">{imageError}</p>}
              </fieldset>
            )}
            <label className="block">
              {media && (
                <span className="mb-3 block">
                  Include only artwork you may share. Approved details and
                  images are visible to Beacon members.
                </span>
              )}
              <input type="checkbox" required /> I have permission to publish
              these details in Community after review. Listings expire at the
              start time.
            </label>
            <button className={control} disabled={busy}>
              Submit for review
            </button>
          </form>
        </details>
      )}
      {mode === 'list' && <>{hasFeature && <Featured />}</>}
      {review && (
        <p>
          Confirm the event independently. Reject private addresses, contact
          details, unsafe or misleading content. Listings disappear at the start
          time.
        </p>
      )}
      <p role="status" className="empty:hidden">
        {notice}
      </p>
      {failed ? (
        <p role="alert">Listings unavailable. Try reloading.</p>
      ) : !rows ? (
        <p role="status">Loading events…</p>
      ) : !visible?.length ? (
        mode === 'list' ? (
          !hasFeature && (
            <p
              role="status"
              className="rounded-xl bg-stone-100 p-4 dark:bg-white/5"
            >
              {query
                ? 'No events here on this page. Try another town or choose All areas.'
                : 'No upcoming events on this page.'}
            </p>
          )
        ) : (
          <p>No events on this page.</p>
        )
      ) : (
        visible.map((r, i) => (
          <article key={r.id} className="border-t border-current/20 py-3">
            {mode === 'list' &&
              (!i || town(visible[i - 1].venue) !== town(r.venue)) && (
                <h2 className="mb-2 text-lg font-bold">{town(r.venue)}</h2>
              )}
            {mode === 'list' ? (
              <div className="overflow-hidden rounded-2xl border border-current/10 p-3 sm:p-4">
                <div className="flex items-center gap-3">
                  {r.cover && (
                    <div className="w-1/3 max-w-44 shrink-0">
                      <Cover data={r.cover} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <time
                      dateTime={r.starts}
                      className="text-xs font-bold text-harbor-800 dark:text-harbor-100"
                    >
                      {date.format(new Date(r.starts))} SAST
                    </time>
                    <h3 className="my-1 text-base font-bold leading-tight">
                      {r.title}
                    </h3>
                    <p>{r.venue}</p>
                  </div>
                </div>
                {r.summary && (
                  <details className="mt-2 border-t border-current/10">
                    <summary className="min-h-11 cursor-pointer py-3 font-bold">
                      Event details
                      <span className="sr-only"> for {r.title}</span>
                    </summary>
                    <p>{r.summary}</p>
                  </details>
                )}
              </div>
            ) : (
              <>
                <p>
                  {date.format(new Date(r.starts))} SAST · {r.state}
                </p>
                <h3 className="font-bold text-base">{r.title}</h3>
                <p>{r.venue}</p>
                {r.summary && <p className="mt-2">{r.summary}</p>}
                {r.cover && <Cover data={r.cover} />}
              </>
            )}
            {mode === 'review' && (
              <>
                <button
                  className={control}
                  disabled={busy}
                  onClick={() => run('approve', { id: r.id, reviewed: true })}
                >
                  Approve
                </button>
                <button
                  className={control}
                  disabled={busy}
                  onClick={() => run('decline', { id: r.id })}
                >
                  Decline
                </button>
              </>
            )}
            {(mode === 'published' ||
              (mode === 'mine' &&
                ['Pending', 'Approved'].includes(r.state))) && (
              <button
                disabled={busy}
                className={control}
                onClick={() =>
                  run(review ? 'cancel' : 'withdraw', { id: r.id })
                }
              >
                Cancel listing
              </button>
            )}
          </article>
        ))
      )}
      {page > 0 && (
        <button
          className={control}
          disabled={busy}
          onClick={() => go(page - 1)}
        >
          Previous
        </button>
      )}
      {rows && rows.length > 10 && (
        <button
          className={control}
          disabled={busy}
          onClick={() => go(page + 1)}
        >
          Next
        </button>
      )}
    </section>
  );
}
