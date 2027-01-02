'use client';
import { useState, useEffect } from 'react';
import { useBeacon } from '@/lib/store';
import { useFamilyPictures, SharedFaces } from './FamilyPictures';
import { MyPortrait, useMyPortrait } from './PrivateAvatar';
import Link from 'next/link';
import { enabled, family } from './FamilyStrip';
import { PetPhoto } from '@/components/pets/PetPhoto';
import { type Pet, day } from '@/lib/care';
import { localDay, textLink } from '@/lib/clientDesk';
import { HeartIcon } from '@/components/ui/icons';

export type Animal = {
  id: string;
  name: string;
  species: Pet['species'];
  next?: string;
  title?: string;
};
export type Group = {
  id: string;
  label: string;
  name: string;
  pets: Animal[];
  accepted?: boolean;
  email?: string;
};
export type Household = {
  passes?: { id: string; label: string; expires: string; pets: string[] }[];
  name: string | null; members: Group[]; shared: Group[] };
export function useHousehold(reload = 0) {
  const [data, set] = useState<Household>();
  const [failed, fail] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    let version = 0;
    function read() {
      const v = ++version;
      if (document.hidden) {
        set(undefined);
        return;
      }
      family<Household>('house')
        .then((x) => {
          if (v === version) {
            set(x);
            fail(false);
          }
        })
        .catch(() => {
          if (v === version) {
            set(undefined);
            fail(true);
          }
        });
    }
    read();
    document.addEventListener('visibilitychange', read);
    window.addEventListener('pageshow', read);
    return () => {
      version++;
      document.removeEventListener('visibilitychange', read);
      window.removeEventListener('pageshow', read);
    };
  }, [reload]);
  return { data, failed };
}
export function Person({
  label,
  pixels,
  shared,
}: {
  label: string;
  shared?: boolean;
  pixels?: string | null;
}) {
  return (
    <span className="inline-grid h-11 w-11 shrink-0 place-items-center rounded-full bg-harbor-100 ring-2 ring-white/60 font-bold text-harbor-900 dark:bg-harbor-800 dark:text-white">
      {pixels ? (
        <MyPortrait pixels={pixels} label={shared ? 'Shared family photo' : undefined} />
      ) : (
        Array.from(label)[0]?.toUpperCase()
      )}
    </span>
  );
}
const surface = 'rounded-3xl bg-white dark:bg-stone-900 shadow-card';
export function Scrapbook({ house, pets }: { house: Household; pets: Pet[] }) {
  const { user } = useBeacon();
  const pixels = useMyPortrait(user.id);
  const photos = useFamilyPictures(user.id, [
    ...(house.name ? ['mine'] : []),
    ...house.shared.map((g) => g.id),
  ]);
  const members = house.members.filter((x) => x.accepted);
  const dates = [
    ...pets.flatMap((p) =>
      p.events
        .filter((t) => !t.done)
        .map((t) => ({
          name: p.name,
          title: t.title,
          date: t.date,
          href: '/care?pet=' + p.id + '#entry-' + t.id,
        })),
    ),
    ...house.shared.flatMap((g) =>
      g.pets.flatMap((p) =>
        p.next
          ? [
              {
                name: p.name,
                title: p.title || 'Treatment',
                date: p.next,
                href: '/family?link=' + p.id,
              },
            ]
          : [],
      ),
    ),
  ].sort((a, b) => a.date.localeCompare(b.date));
  function hero(title: string, animals: Animal[], own: boolean) {
    return (
      <section className="rounded-[1.75rem] bg-harbor-100 px-4 py-5 text-harbor-900 dark:bg-harbor-900 dark:text-white sm:p-6">
        <HeartIcon aria-hidden className="float-right h-6 w-6 fill-current text-orange-500" />
        <p className="text-xs font-bold uppercase tracking-widest">
          {own ? 'Our pet family' : 'Family · Caregiver'}
        </p>
        <h2 className="mt-1 break-words font-display text-2xl font-bold">{title}</h2>
        <div className="mt-4 flex flex-wrap justify-evenly gap-y-4">
          {animals.map((p, i) => (
            <Link
              key={p.id}
              href={(own ? '/care?pet=' : '/family?link=') + p.id}
              className="w-1/3 min-w-0 max-w-36 px-1 text-center text-sm font-bold"
            >
              <div className="mx-auto mb-2 aspect-square w-full max-w-28 overflow-hidden rounded-full shadow-card ring-4 ring-white/60">
                <PetPhoto
                  species={p.species}
                  photoUrl={own ? pets.find((item) => item.id === p.id)?.photo : undefined}
                  alt=""
                  priority={i < 3}
                  illoClassName="h-5/6 w-5/6"
                />
              </div>
              <span className="break-words">{p.name}</span>
            </Link>
          ))}
        </div>
        {own && (
          <div className="mt-2 flex flex-wrap justify-between gap-x-3">
            <Link className={textLink} href="/care?action=new">
              + Add pet
            </Link>
            <Link className={textLink} href="/report/missing">
              Lost Mode →
            </Link>
          </div>
        )}
      </section>
    );
  }
  return (
    <div className="space-y-3">
      {house.name && hero(house.name, pets, true)}
      {house.shared.map((g) => (
        <div key={g.id}>{hero(g.name, g.pets, false)}</div>
      ))}
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">The family</h2>
          <Link href="/family" className={textLink}>
            Family tree →
          </Link>
        </div>
        <div className={surface + ' flex flex-wrap gap-3 p-3 text-center text-sm font-semibold'}>
          {[
            ...(house.name
              ? [
                  { name: 'You', self: true, id: '' },
                  ...members.map((m) => ({ name: m.label, self: false, id: m.id })),
                ]
              : []),
            ...house.shared.map((g) => ({ name: g.label + ' (you)', self: true, id: g.id })),
          ].map(({ name, self, id }, i) => (
            <div key={i} className="flex min-w-0 flex-wrap gap-3">
              <Link className="w-16 break-words" href="/family">
                <Person
                  label={self ? user.name || name : name}
                  shared={!self}
                  pixels={self ? pixels : photos.member(id)}
                />
                <span className="mt-1 block">{name}</span>
              </Link>
              {self && id && photos.faces(id).length > 0 && (
                <div className="min-w-0 break-words">
                  <p className="mb-1">{house.shared.find((g) => g.id === id)?.name}</p>
                  <SharedFaces faces={photos.faces(id)} />
                </div>
              )}
            </div>
          ))}
          {house.name && (
            <Link className="w-20" href="/family?invite=1">
              <Person label="+" />
              <span className="mt-1 block">Add family member</span>
            </Link>
          )}
        </div>
      </section>
      <section>
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Upcoming care</h2>
          <Link className={textLink} href="/planner">
            Planner →
          </Link>
        </div>
        <div className={surface + ' divide-y divide-stone-200 px-4 dark:divide-stone-700'}>
          {dates.slice(0, 4).map((t) => (
            <Link
              key={t.href}
              className="flex items-center justify-between gap-2 py-4 text-sm"
              href={t.href}
            >
              <strong className="min-w-0 break-words">
                {t.name}
                <span className="block font-normal">{t.title}</span>
              </strong>
              <span className="max-w-[44%] shrink-0 text-right text-xs font-semibold">
                {t.date < day() && (
                  <span className="block text-orange-800 dark:text-orange-200">Overdue</span>
                )}
                {t.date === day() ? 'Today' : localDay(t.date)} ›
              </span>
            </Link>
          ))}
          {!dates.length && (
            <p className="py-4 text-sm">
              No upcoming dates.{' '}
              {house.name && (
                <Link href="/care" className={textLink}>
                  Plan care →
                </Link>
              )}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
