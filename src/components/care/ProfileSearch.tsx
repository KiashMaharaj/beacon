import { useEffect, useId, useRef, useState } from 'react';
import { Input } from '@/components/ui/Field';
import { normal } from '@/lib/discovery';
import { getBrowserClient } from '@/lib/supabase/client';
import { directory } from './Provider';

// Public product pages checked 28 December 2026. No affiliation or coverage implied.
export const insurers = [
  ['dotsure.co.za', 'https://www.dotsure.co.za/pet-plan-options'],
  ['MediPet', 'https://medipet.co.za/faq/'],
  ['Oneplan', 'https://www.oneplan.co.za/plans/PetPlans'],
  ['OUTsurance', 'https://www.outsurance.co.za/pet-insurance/'],
  ['PawPaw', 'https://pawpawpets.co.za/plans/'],
];

type Choice = { name: string; id?: string; detail: string };
async function clinics() {
  const rows = await directory();
  const members = new Set<string>();
  try {
    const result = await Promise.race([
      getBrowserClient()?.rpc('care_network', { op: 'directory' }),
      new Promise<undefined>((resolve) => setTimeout(resolve, 3000)),
    ]);
    if (Array.isArray(result?.data)) {
      for (const row of result.data as { id: string }[]) members.add(row.id);
    }
  } catch {
    // A failed membership check must never promote a public listing.
  }
  return rows
    .filter((p) => p[4] === 'Vets')
    .map(([id, name, , , , area]) => ({
      id,
      name,
      detail:
        area +
        ' · ' +
        (members.has(id) ? 'Verified Beacon' : 'Public directory'),
    }));
}

export function ProfileSearch({
  field,
  initial = '',
  initialId,
}: {
  field: 'clinic' | 'insurance';
  initial?: string;
  initialId?: string;
}) {
  const vet = field === 'clinic';
  const uid = useId();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(initial);
  const [selected, select] = useState(initialId);
  const [open, setOpen] = useState(false);
  const [active, activate] = useState(-1);
  const [rows, setRows] = useState<Choice[]>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  const term = normal(value);
  const show = open && term.length >= 2;
  useEffect(() => {
    if (!show || rows || failed) return;
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const data = vet
          ? await clinics()
          : insurers.map(([name]) => ({ name, detail: 'Insurance provider' }));
        if (live) {
          activate(-1);
          setRows(data);
        }
      } catch {
        if (live) fail(true);
      }
    }, 240);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [show, term, vet, attempt, rows, failed]);
  const options: Choice[] =
    show && rows
      ? rows
          .filter((row) => {
            const haystack = normal(
              row.name + ' ' + (vet ? row.detail.split(' · ')[0] : ''),
            );
            return term.split(' ').every((word) => haystack.includes(word));
          })
          .slice(0, 6)
      : [];
  const count = options.length;
  if (show)
    options.push({ name: value.trim(), detail: 'Use my entry · Unverified' });
  function close() {
    setOpen(false);
    activate(-1);
  }
  function choose(row: Choice) {
    setValue(row.name);
    select(row.id);
    input.current?.focus();
    close();
  }
  useEffect(() => {
    if (active >= 0)
      document
        .getElementById(uid + '-' + active)
        ?.scrollIntoView?.({ block: 'nearest' });
  }, [active, uid]);
  useEffect(() => {
    if (show && document.activeElement === input.current)
      input.current?.scrollIntoView?.({ block: 'center' });
  }, [show]);
  const status = failed
    ? 'Search unavailable. You can still type a name.'
    : !rows
      ? 'Searching…'
      : count
        ? count + ' suggestions'
        : 'No listed match. You can use your own entry.';
  return (
    <div
      className="min-w-0 space-y-1"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) close();
      }}
    >
      <label htmlFor={uid}>
        {vet
          ? 'Usual vet or clinic'
          : 'Insurance provider and policy reference'}
      </label>
      <Input
        id={uid}
        name={field}
        ref={input}
        value={value}
        autoComplete="off"
        maxLength={vet ? 90 : 120}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={show}
        aria-controls={show ? uid + '-list' : undefined}
        aria-describedby={uid + '-help'}
        aria-activedescendant={
          show && options[active] ? uid + '-' + active : undefined
        }
        onClick={() => setOpen(true)}
        onChange={(e) => {
          setValue(e.target.value);
          select(undefined);
          activate(-1);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          if (e.key === 'Escape' && show) {
            e.preventDefault();
            close();
          }
          if (
            (e.key === 'ArrowDown' || e.key === 'ArrowUp') &&
            term.length >= 2
          ) {
            e.preventDefault();
            setOpen(true);
            if (show)
              activate(
                e.key === 'ArrowDown'
                  ? (active + 1) % options.length
                  : active <= 0
                    ? options.length - 1
                    : active - 1,
              );
          }
          if (e.key === 'Enter' && show) {
            e.preventDefault();
            if (options[active]) choose(options[active]);
            else close();
          }
        }}
      />
      {!vet && (
        <button
          className="min-h-11 px-1 text-sm font-bold underline"
          type="button"
          onClick={() => {
            setValue('No insurance');
            close();
          }}
        >
          No insurance
        </button>
      )}
      {vet && <input type="hidden" name="clinicId" value={selected ?? ''} />}
      <p
        className="text-xs text-ink-muted dark:text-stone-300"
        id={uid + '-help'}
      >
        {vet
          ? selected
            ? 'Directory entry selected. No access granted.'
            : 'Type 2 letters of a name or area. Unlisted names are unverified. No account is linked.'
          : 'Search by name or type your own. Add your reference after the name. This stays in your profile.'}
      </p>
      {show && (
        <>
          <p className="text-xs" role="status">
            {status}
          </p>
          {failed && (
            <button
              className="min-h-11 underline"
              type="button"
              onClick={() => {
                input.current?.focus();
                fail(false);
                retry((n) => n + 1);
              }}
            >
              Retry search
            </button>
          )}
          <ul
            role="listbox"
            aria-label={vet ? 'Clinics' : 'Insurers'}
            id={uid + '-list'}
            className="max-h-56 overflow-y-auto rounded-xl bg-white dark:bg-stone-900"
          >
            {options.map((row, i) => (
              <li
                key={row.id ?? i}
                id={uid + '-' + i}
                role="option"
                aria-selected={active === i}
                className="scroll-mb-28 min-h-11 cursor-pointer break-words px-3 py-2 hover:bg-black/5 aria-selected:bg-beacon-100 aria-selected:text-black"
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(row)}
              >
                {row.name}
                <span className="block text-xs">{row.detail}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
