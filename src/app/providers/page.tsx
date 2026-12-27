'use client';
import { Connections } from '@/components/care/Connections';
import { Guard } from '@/components/layout/Guard';
import { AppShell } from '@/components/layout/AppShell';
import { useBeacon } from '@/lib/store';
export default function Page() {
  const { user } = useBeacon();
  return (
    <Guard>
      <AppShell title="My providers">
        <Connections key={user.id} />
      </AppShell>
    </Guard>
  );
}
