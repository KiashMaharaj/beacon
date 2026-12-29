'use client';
import {LogoSettings} from './DirectoryLogo';
import { useState, useEffect, useRef, useCallback } from 'react';
import { z } from 'zod';
import { setting, mapsListing } from '@/lib/account';
import { Button } from '@/components/ui/Button';
const schema = z.object({
  active: z.boolean(),
  ends: z.string().datetime({ offset: true }),
  manage: z.boolean(),
  listing: z.string().nullable(),
  preference: z.enum(['undecided', 'decline', 'starter', 'pro']),
});
export function BusinessPlan({
  access,
}: {
  access: (active: boolean) => void;
}) {
  const [plan, set] = useState<z.infer<typeof schema>>();
  const [url, edit] = useState('');
  const [message, say] = useState('');
  const [busy, wait] = useState(false);
  const sequence = useRef(0);
  const update = useCallback(
    async (op: string, val: string | null = null) => {
      const request = ++sequence.current;
      if (op === 'plan') {
        access(false);
        set(undefined);
      }
      wait(true);
      say('');
      try {
        const data = schema.parse(await setting(op, val));
        if (request !== sequence.current) return;
        if (data.active && Date.parse(data.ends) <= Date.now()) throw Error();
        set(data);
        access(data.active);
        if (op !== 'preference') edit(data.listing || '');
        if (op === 'preference')
          say('Preference saved. No charge or plan change.');
        if (op === 'listing')
          say(
            val
              ? 'Link saved. Ownership remains unverified.'
              : 'Listing disconnected.',
          );
      } catch {
        if (request !== sequence.current) return;
        set(undefined);
        access(false);
        say(
          'Trial status unavailable. New invitations and service reminders are paused. Refresh to check your settings.',
        );
      } finally {
        if (request === sequence.current) wait(false);
      }
    },
    [access],
  );
  useEffect(() => {
    const invalidate = () => {
      sequence.current += 1;
    };
    update('plan');
    return invalidate;
  }, [update]);
  useEffect(() => {
    if (!plan?.active) return;
    const remaining = () => Date.parse(plan.ends) - Date.now();
    function check() {
      if (remaining() <= 0) update('plan');
    }
    const timer = setTimeout(
      () => update('plan'),
      Math.max(1, Math.min(86400000, remaining())),
    );
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [plan, update]);
  const remaining = plan?.active
    ? Math.min(
        90,
        Math.max(0, Math.ceil((Date.parse(plan.ends) - Date.now()) / 86400000)),
      )
    : 0;
  const href = plan?.listing && mapsListing(plan.listing);
  return (
    <section className="rounded-2xl border border-current/15 px-4 py-2 text-sm">
      {message && (
        <p className="py-2" role="status">
          {message}{' '}
          <button
            className="font-bold underline"
            disabled={busy}
            onClick={() => update('plan')}
          >
            Refresh
          </button>
        </p>
      )}
      {!plan ? (
        !message && <p role="status">Checking trial…</p>
      ) : (
        <>
          <div className="flex items-center gap-3 pt-2">
            <progress
              className="h-2 min-w-0 flex-1 accent-harbor-700"
              max={90}
              value={90 - remaining}
              aria-label="Trial days elapsed"
            />
            <span className="text-xs font-bold">{remaining} days left</span>
          </div>
          <details>
            <summary className="cursor-pointer py-3 font-bold">
              Free trial · {plan.active ? 'ends' : 'ended'}{' '}
              {new Date(plan.ends).toLocaleDateString('en-ZA', {
                dateStyle: 'medium',
                timeZone: 'Africa/Johannesburg',
              })}{' '}
              · Business settings
            </summary>
            <div className="space-y-3 pb-3">
              <p>
                90 days free. No card, automatic upgrade or charge. After
                expiry, new invitations and service reminders pause. Existing
                permissions and expiry dates stay in effect. Pet owners stay
                free.
              </p>
              <h3 className="font-bold">After the trial · draft pricing</h3>
              <p>
                Starter · R300/month for visit preparation. Pro · R500/month for
                follow-ups too. These are proposals. Saving interest does not
                activate a subscription.
              </p>
              {plan.manage ? (
                <label className="block">
                  My plan preference
                  <select
                    className="block min-h-11 w-full rounded-xl border border-current/20 bg-transparent px-2"
                    disabled={busy}
                    value={plan.preference}
                    onChange={(e) => update('preference', e.target.value)}
                  >
                    <option value="undecided">Decide later</option>
                    <option value="starter">Interested in Starter</option>
                    <option value="pro">Interested in Pro</option>
                    <option value="decline">Decline upgrade</option>
                  </select>
                </label>
              ) : (
                <p>Only the workspace owner or manager can change settings.</p>
              )}
              <h3 className="border-t border-current/15 pt-3 font-bold">
                Google Business Profile ·{' '}
                {href ? 'linked, unverified' : 'optional'}
              </h3>
              <p>
                Save a public Google Maps listing in this workspace. No Google
                account connection or directory verification.
              </p>
              {href && (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block break-all underline"
                >
                  Open listing on Google Maps ↗
                </a>
              )}
              {plan.manage && (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const clean = mapsListing(url);
                    if (clean) update('listing', clean);
                    else
                      say(
                        'Use a full https://www.google.com/maps/place/ link or a numeric Maps CID. Short links are unsupported.',
                      );
                  }}
                >
                  <label className="block">
                    Public listing URL
                    <input
                      className="block min-h-11 w-full rounded-xl border border-current/20 bg-transparent px-3"
                      type="url"
                      maxLength={360}
                      value={url}
                      onChange={(e) => edit(e.target.value)}
                      placeholder="https://www.google.com/maps/place/…"
                      required
                    />
                  </label>
                  <Button size="sm" type="submit" disabled={busy}>
                    Save listing
                  </Button>
                  {plan.listing && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => update('listing', null)}
                    >
                      Disconnect listing
                    </Button>
                  )}
                </form>
              )}
            </div>
              {plan.manage && <LogoSettings />}
          </details>
          {!plan.active && (
            <p className="pb-2">
              New invitations and service reminders paused. Existing shares
              remain subject to owner consent.
            </p>
          )}
        </>
      )}
    </section>
  );
}
