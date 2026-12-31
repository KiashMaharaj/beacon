'use client';
import { useEffect, useState } from 'react';
import { getBrowserClient } from '@/lib/supabase/client';
import { PetCard } from '@/components/pets/PetCard';
import type { PetReport } from '@/lib/types';

// Mounted only for the first visible pair. No shared or persisted thumbnail state.
export function ReportPair({ reports, compact = false }: { reports: PetReport[]; compact?: boolean }) {
  const ids = reports.filter(r => r.photoUrl === '/api/report-photo/' + r.id).map(r => r.id).join(',');
  const [photos, set] = useState<Record<string, string> | null>(null);
  useEffect(() => {
    if (!ids) return;
    let active = true;
    let request: AbortController | undefined;
    function refresh() {
      request?.abort();
      set(null);
      if (document.hidden) return;
      const client = getBrowserClient();
      if (!client) return set({});
      const controller = request = new AbortController();
      const timer = setTimeout(() => {
        controller.abort();
        if (active && request === controller) set({});
      }, 900);
      void (async () => {
        const next: Record<string, string> = {};
        try {
          const targets = ids.split(',');
          const { data, error } = await client!.rpc('member_report_cards', { targets })
            .abortSignal(controller.signal);
          if (!error && data && typeof data === 'object' && !Array.isArray(data)) {
            for (const id of targets) {
              const jpg = data[id];
              if (typeof jpg === 'string' && jpg.length <= 87384 && /^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(jpg))
                next[id] = 'data:image/jpeg;base64,' + jpg;
            }
          }
        } catch {
          // Miss, network error or suspended RPC uses the existing protected route.
        } finally {
          clearTimeout(timer);
          if (active && request === controller && !controller.signal.aborted) set(next);
        }
      })();
    }
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      request?.abort();
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [ids]);
  return <>{reports.map(r => (
    <PetCard key={r.id} compact={compact} priority report={r}
      preview={r.photoUrl === '/api/report-photo/' + r.id ? (photos === null ? null : photos[r.id]) : undefined} />
  ))}</>;
}
