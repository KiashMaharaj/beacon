'use client';
import { Tile, useLogos } from '@/components/care/DirectoryLogo';
import { MapsReviews } from '@/components/care/MapsReviews';

import { getBrowserClient } from '@/lib/supabase/client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { Guard } from '@/components/layout/Guard';
import { Input, Select } from '@/components/ui/Field';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import {
  MapPinIcon,
  HeartIcon,
  HomeIcon,
  SparkleIcon,
  ShieldIcon,
  PhoneIcon,
  SearchIcon,
  PetIDIcon,
} from '@/components/ui/icons';
import { useBeacon } from '@/lib/store';
import { formatDistance, type LatLng } from '@/lib/geo';
import {
  filters,
  matches,
  nearby,
  type Area,
  type Filter,
  type Venue,
} from '@/lib/discovery';
const icons = {
  Vets: ShieldIcon,
  'Dog parks': MapPinIcon,
  'Food & coffee': SearchIcon,
  Boarding: HomeIcon,
  Groomers: SparkleIcon,
  'Pet shops': PetIDIcon,
  Shelters: HeartIcon,
  Parks: MapPinIcon,
};
const muted = 'text-sm text-ink-soft dark:text-stone-300';
const action =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-harbor-100 px-3 text-sm font-bold text-harbor-900 hover:bg-harbor-200';
function Place({
  logo,
  connected,
  member,
  verified,
  place,
  km,
  saved,
  toggle,
}: {
  logo?: string;
  connected: boolean;
  member?: boolean;
  verified: boolean;
  place: Venue;
  km: number | null;
  saved: boolean;
  toggle: () => void;
}) {
  const [, name, lat, lng, kind, address, phone, hours, dog] = place;
  const Icon = icons[kind];
  const park = kind === 'Parks' || kind === 'Dog parks';
  const purpose =
    kind === 'Vets'
      ? 'Clinic'
      : kind === 'Groomers'
        ? 'Grooming'
        : kind === 'Shelters'
          ? 'Clinic'
          : kind === 'Boarding'
            ? 'Boarding'
            : '';
  return (
    <Card className="flex min-w-0 flex-col gap-2 p-3">
      <div className="flex items-center gap-3">
        {park ? (
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-orange-100 text-orange-900">
            <Icon />
          </span>
        ) : (
          <Tile name={name} pixels={logo} />
        )}
        <div className="flex-1 min-w-0 break-words text-sm">
          <h3 className="text-base font-bold leading-tight">{name}</h3>
          <p className={muted}>
            {kind} ·{' '}
            {place[0] === 'za-vetcare-sherwood'
              ? 'Sherwood area · approximate'
              : formatDistance(km)}
          </p>
        </div>
        <button
          aria-label={'Save ' + name}
          aria-pressed={saved}
          onClick={toggle}
          className={
            'grid h-11 w-11 shrink-0 place-items-center rounded-full ' +
            (saved
              ? 'bg-rose-100 text-rose-700'
              : 'bg-stone-100 text-stone-700')
          }
        >
          <HeartIcon fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="break-words">
        {purpose && (
          <span className="inline-block rounded-md bg-harbor-100 px-2 py-1 text-xs font-semibold text-harbor-900 dark:bg-white/10 dark:text-harbor-100">
            {member !== undefined
              ? 'Verified Beacon'
              : verified
                ? 'Verified listing'
                : connected
                  ? 'Unclaimed listing'
                  : 'Directory listing · Confirm directly'}
          </span>
        )}{' '}
        <span className={muted}>{address}</span>
        {hours === '24/7' && (
          <p className="mt-2 text-sm font-bold">
            24h emergency care listed · Call first
          </p>
        )}
        {kind === 'Parks' ? (
          <p className={muted}>Dog policy unknown</p>
        ) : kind === 'Dog parks' || kind === 'Food & coffee' ? (
          <p className="mt-2 text-sm font-semibold">
            {dog === 'outside'
              ? 'Dogs outdoors only'
              : dog === 'leashed' || dog === 'on_leash'
                ? 'Dogs on lead'
                : 'Dog access listed'}{' '}
            · Check local rules
          </p>
        ) : null}
      </div>
      <div className="flex gap-2">
        {phone && (
          <a className={action + ' flex-1'} href={'tel:' + phone}>
            <PhoneIcon />
            Call
          </a>
        )}
        <a
          href={
            'https://www.google.com/maps/dir/?api=1&destination=' +
            (place[0].startsWith('za-')
              ? encodeURIComponent(name + ', ' + address + ', South Africa')
              : lat + ',' + lng)
          }
          target="_blank"
          rel="noreferrer"
          className="inline-flex flex-1 items-center justify-center min-h-11 rounded-xl bg-harbor-800 text-sm font-bold text-white"
        >
          <MapPinIcon aria-hidden className="mr-1 h-4 w-4" /> Directions
        </a>
      </div>
      {!park && <MapsReviews place={place} />}
      {(purpose || (hours && hours !== '24/7')) && (
        <details className="border-t border-stone-200 dark:border-white/10">
          <summary className="cursor-pointer py-3 text-sm font-semibold">
            {purpose ? 'Care actions' : ''}
            {purpose && hours && hours !== '24/7' ? ' & ' : ''}
            {hours && hours !== '24/7' ? 'Listed hours' : ''}
          </summary>
          {hours && hours !== '24/7' && (
            <p className={muted + ' break-words'}>{hours}</p>
          )}
          <div>
            {purpose && (
              <Link
                className="text-sm font-bold underline min-h-11 inline-flex items-center"
                href={
                  '/care?action=task&provider=' + encodeURIComponent(place[0])
                }
              >
                Add to pet timeline →
              </Link>
            )}
          </div>
          {purpose && (
            <Link
              className="flex min-h-11 items-center border-t border-stone-200 pt-2 text-sm font-bold text-harbor-800 dark:text-harbor-200"
              href={'/requests?create=1&purpose=' + purpose}
            >
              Prepare{' '}
              {kind === 'Shelters'
                ? 'care handover'
                : purpose === 'Clinic'
                  ? 'vet visit'
                  : purpose.toLowerCase()}{' '}
              records →
            </Link>
          )}
        </details>
      )}
    </Card>
  );
}
async function data<T>(file: string, signal: AbortSignal): Promise<T[]> {
  const res = await fetch('/' + file + '.json', { signal });
  if (!res.ok) throw Error();
  const rows = await res.json();
  if (!Array.isArray(rows)) throw Error();
  return rows;
}
function Directory({ owner }: { owner: string }) {
  const [connected, setConnected] = useState(false);
  const [members, setMembers] = useState(new Map<string, boolean>());
  const [only, setOnly] = useState(false);
  const [verified, setVerified] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    void getBrowserClient()
      ?.rpc('care_network', { op: 'directory' })
      .then(({ data }) => {
        if (live && Array.isArray(data)) {
          setConnected(true);
          setMembers(
            new Map(
              (data as { id: string; points: boolean }[]).map((x) => [
                x.id,
                x.points,
              ]),
            ),
          );
        }
      });
    void getBrowserClient()
      ?.from('verified_places')
      .select('place_id')
      .then(({ data }) => {
        if (live && data) setVerified(data.map((v) => v.place_id));
      });
    return () => {
      live = false;
    };
  }, []);
  const key = 'beacon:places:' + owner;
  const [areas, setAreas] = useState<Area[]>([]),
    [places, setPlaces] = useState<Venue[]>([]);
  const [error, setError] = useState(false),
    [attempt, retry] = useState(0);
  const [origin, setOrigin] = useState<LatLng & { label: string }>();
  const [query, setQuery] = useState(''),
    [term, setTerm] = useState(''),
    [radius, setRadius] = useState(25);
  const [filter, setFilter] = useState<Filter>('Picks'),
    [limit, setLimit] = useState(9);
  const [saved, setSaved] = useState<string[]>([]),
    [notice, setNotice] = useState(''),
    [finding, setFinding] = useState(false);
  const [expanded, expand] = useState(false);
  const [changing, setChanging] = useState(false);
  const seq = useRef(0);
  useEffect(() => {
    const requested = new URLSearchParams(location.search).get('category');
    setFilter(filters.find((f) => f === requested) ?? 'Picks');
    try {
      const ids = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(ids))
        setSaved(ids.filter((id) => typeof id === 'string'));
    } catch {}
    const requests = seq;
    return () => {
      requests.current++;
    };
  }, [key]);
  useEffect(() => {
    const c = new AbortController();
    setError(false);
    Promise.all([
      data<Area>('areas', c.signal),
      data<Venue>('places', c.signal),
    ])
      .then(([a, p]) => {
        if (!c.signal.aborted) {
          setAreas(a);
          setPlaces(p);
        }
      })
      .catch(() => {
        if (!c.signal.aborted) setError(true);
      });
    return () => c.abort();
  }, [attempt]);
  function choose(lat: number, lng: number, label: string) {
    seq.current++;
    setChanging(false);
    setOrigin({ lat, lng, label });
    setQuery('');
    setFinding(false);
    setNotice('');
    setLimit(9);
    setTerm('');
  }
  function locate() {
    const id = ++seq.current;
    setFinding(true);
    setNotice('');
    const fail = () => {
      if (seq.current === id) {
        setFinding(false);
        setNotice('Location unavailable. Choose a suburb or town below.');
      }
    };
    if (!navigator.geolocation) return fail();
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (id === seq.current)
          choose(coords.latitude, coords.longitude, 'Current location');
      },
      fail,
      { timeout: 10000, maximumAge: 60000 },
    );
  }
  function toggle(id: string) {
    const next = saved.includes(id)
      ? saved.filter((v) => v !== id)
      : [...saved, id];
    setSaved(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      setNotice('Saved places will clear when you leave this screen.');
    }
  }
  const suggestions = query.trim()
    ? matches(areas, query)
    : areas
        .filter(
          (a) =>
            a[3] === '' &&
            ['Cape Town', 'Johannesburg', 'Durban', 'Pretoria'].includes(a[0]),
        )
        .reverse();
  const list = nearby(
    only ? places.filter((v) => members.has(v[0])) : places,
    origin,
    filter,
    radius,
    saved,
    term,
  );
  const logos = useLogos(
    list
      .slice(0, limit)
      .map(({ place }) => place[0])
      .filter((id) => members.has(id)),
  );
  const show = !!origin || filter === 'Saved';
  return (
    <div className="space-y-3">
      {origin && !changing && !error && !notice ? (
        <section className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
          <div>
            <h2 className="text-base font-bold">{origin.label}</h2>
            <p className="text-xs opacity-80">Straight-line distances</p>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setChanging(true)}
          >
            Change area
          </Button>
        </section>
      ) : (
        <section className="pb-2 border-b">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold">
                {origin?.label || 'Explore nearby'}
              </h2>
              <p className="mt-1 text-sm opacity-80">
                {origin
                  ? 'Straight-line distances from this point'
                  : 'Distances calculated on this device.'}
              </p>
            </div>
            <Button variant="secondary" loading={finding} onClick={locate}>
              <MapPinIcon />
              Use my location
            </Button>
          </div>

          {notice && (
            <p role="status" className="mt-2 font-semibold">
              {notice}
            </p>
          )}
          <Input
            type="search"
            className="mt-3"
            aria-label="Suburb or town"
            placeholder="SA suburb or town"
            value={query}
            maxLength={80}
            onChange={(e) => {
              setQuery(e.target.value);
              if (finding) {
                seq.current++;
                setFinding(false);
              }
            }}
          />
          {error ? (
            <Button
              className="mt-3"
              variant="secondary"
              onClick={() => retry(attempt + 1)}
            >
              Retry loading directory
            </Button>
          ) : !places.length ? (
            <p role="status">Loading places…</p>
          ) : (
            (!origin || query.trim()) && (
              <div className="mt-2 flex flex-wrap gap-2">
                {suggestions.map(([name, lat, lng, town]) => (
                  <button
                    key={lat + ',' + lng + name}
                    className="min-h-11 rounded-xl bg-harbor-100 px-3 text-sm font-bold text-harbor-900 hover:bg-harbor-200 dark:bg-stone-800 dark:text-cream-50"
                    onClick={() => choose(lat, lng, name)}
                  >
                    {name}
                    {town && ' · near ' + town}
                  </button>
                ))}
                {!suggestions.length && (
                  <p role="status" className="text-sm">
                    No match yet. Try a nearby town or use your location.
                  </p>
                )}
              </div>
            )
          )}
          {origin && changing && (
            <button
              className="min-h-11 font-bold"
              onClick={() => {
                seq.current++;
                setNotice('');
                setQuery('');
                setFinding(false);
                setChanging(false);
              }}
            >
              Keep current area
            </button>
          )}
        </section>
      )}
      {show && !!places.length && (
        <div className="space-y-2">
          <div className="flex items-center gap-2">
            <Input
              className="min-w-0 flex-1"
              type="search"
              placeholder={
                filter === 'Picks' ? 'Search all places' : 'Name or area'
              }
              aria-label="Search places"
              value={term}
              onChange={(e) => {
                setTerm(e.target.value);
                setLimit(9);
              }}
            />
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls="place-options"
              onClick={() => expand(!expanded)}
              className="min-h-11 shrink-0 rounded-xl bg-harbor-100 px-3 text-sm font-bold text-harbor-900 focus-visible:ring-2 dark:bg-harbor-900 dark:text-harbor-100"
            >
              Filters{only ? ' •' : ''}
              {filter !== 'Saved' && ' · ' + radius + ' km'}
            </button>
          </div>
          <div id="place-options" hidden={!expanded}>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-stone-100 px-3 py-2 dark:bg-white/5">
              {filter !== 'Saved' && (
                <Select
                  className="w-auto"
                  aria-label="Search radius"
                  value={radius}
                  onChange={(e) => {
                    setRadius(Number(e.target.value));
                    setLimit(9);
                  }}
                >
                  {[5, 10, 25, 50, 100].map((k) => (
                    <option key={k} value={k}>
                      {k} km
                    </option>
                  ))}
                </Select>
              )}
              <label className="flex min-h-11 items-center gap-2 text-sm font-bold">
                <input
                  className="h-5 w-5"
                  type="checkbox"
                  disabled={!connected}
                  checked={only}
                  onChange={(e) => {
                    setOnly(e.target.checked);
                    setLimit(9);
                  }}
                />
                Verified Beacon businesses only
              </label>
              {!connected && (
                <p className={muted}>
                  Provider links unavailable or loading. Confirm details
                  directly.
                </p>
              )}
              {only && !list.length && (
                <p className={muted}>
                  No linked Beacon businesses in these results. Turn off the
                  filter for other listings.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
      <div
        className="flex overflow-x-auto md:flex-wrap gap-2 pb-1"
        role="group"
        aria-label="Place categories"
      >
        {filters.map((f) => (
          <button
            key={f}
            aria-pressed={filter === f}
            className={
              'min-h-11 shrink-0 rounded-full px-3 text-sm font-bold ' +
              (filter === f
                ? 'bg-harbor-800 text-white dark:bg-harbor-200 dark:text-harbor-900'
                : 'border border-stone-300 bg-white text-ink hover:bg-harbor-50 dark:border-stone-700 dark:bg-stone-900 dark:text-stone-200')
            }
            onClick={() => {
              setFilter(f);
              setLimit(9);
            }}
          >
            {f}
            {f === 'Saved' && ' · ' + saved.length}
          </button>
        ))}
      </div>
      {show && !!places.length ? (
        <section className="space-y-3">
          <div aria-live="polite">
            <h2 className="text-base font-bold">
              {filter === 'Picks'
                ? term
                  ? 'Search results'
                  : 'Nearby picks'
                : filter}{' '}
              · {list.length}
            </h2>
            {only && (
              <button
                className="min-h-11 text-sm font-bold underline"
                onClick={() => setOnly(false)}
              >
                Verified only · Remove filter
              </button>
            )}
            <p className={muted}>
              {filter === 'Saved'
                ? 'Saved on this device, across all areas.'
                : filter === 'Picks' && !term
                  ? 'One per category · vets with phone numbers first.'
                  : 'Nearest first · confirm before travelling.'}{' '}
            </p>
          </div>
          {!list.length ? (
            <Card className="p-5">
              {filter === 'Saved' && !term ? (
                'Tap the heart on a place to keep it here.'
              ) : (
                <>
                  <p>
                    No matching listings.{' '}
                    {filter === '24h vets'
                      ? 'Call a nearby clinic for emergency options.'
                      : ''}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {radius < 100 && filter !== 'Saved' && (
                      <Button
                        variant="secondary"
                        onClick={() => setRadius(100)}
                      >
                        Try 100 km
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      onClick={() => {
                        setFilter(filter === '24h vets' ? 'Vets' : 'Picks');
                        setTerm('');
                      }}
                    >
                      {filter === '24h vets' ? 'See vets' : 'See picks'}
                    </Button>
                  </div>
                </>
              )}
            </Card>
          ) : (
            <div className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
              {list.slice(0, limit).map(({ place, km }) => (
                <Place
                  logo={logos[place[0]]}
                  connected={connected}
                  member={members.get(place[0])}
                  verified={verified.includes(place[0])}
                  key={place[0]}
                  place={place}
                  km={km}
                  saved={saved.includes(place[0])}
                  toggle={() => toggle(place[0])}
                />
              ))}
            </div>
          )}
          {list.length > limit && (
            <Button
              fullWidth
              variant="outline"
              onClick={() => setLimit(limit + 9)}
            >
              Show more
            </Button>
          )}
        </section>
      ) : (
        <p className={muted}>
          Choose a location above to see{' '}
          {filter === 'Picks' ? 'local picks' : filter.toLowerCase()} in Beacon.
        </p>
      )}
      <footer className={muted}>
        South Africa · December 2026 ·{' '}
        <a className="underline" href="https://www.openstreetmap.org/copyright">
          © OpenStreetMap contributors
        </a>{' '}
        via Geofabrik ·{' '}
        <a className="underline" href="/places-credits.txt">
          Data &amp; ODbL licence
        </a>
      </footer>
    </div>
  );
}
export default function Discover() {
  const { user } = useBeacon();
  return (
    <Guard>
      <AppShell wide title="Discover">
        {user && <Directory owner={user.id} key={user.id} />}
      </AppShell>
    </Guard>
  );
}
