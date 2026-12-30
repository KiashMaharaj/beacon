'use client';
import { Back } from '@/components/layout/Back';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useBeacon } from '@/lib/store';
import { getBrowserClient } from '@/lib/supabase/client';
import { Button } from '@/components/ui/Button';
import { z } from 'zod';

export default function Invite() {
  const { ready, signedIn, signOut } = useBeacon();
  const [id, setId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    try {
      const hash = location.hash.slice(1);
      if (hash) history.replaceState(history.state, '', '/invite');
      const key = z
        .string()
        .uuid()
        .parse(hash || sessionStorage.getItem('beacon.invite'));
      sessionStorage.setItem('beacon.invite', key);
      setId(key);
    } catch {
      setError('Reopen the original invitation in a browser with session storage enabled.');
    }
  }, []);
  async function accept() {
    setBusy(true);
    try {
      const client = getBrowserClient();
      if (!client) throw Error();
      const result = await client.rpc('accept_record_invite', { locator: id });
      if (result.error) throw Error();
      if (!result.data) {
        setError(
          'Already opened, expired, cancelled or wrong account. Check My requests or sign in with the invited email.',
        );
        return;
      }
      sessionStorage.removeItem('beacon.invite');
      location.replace('/requests#' + id);
    } catch {
      setError('Could not connect. Check your inbox before retrying.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="mx-auto max-w-lg space-y-5 px-5 py-16">
      <Back label="Beacon" fallback={signedIn?"/home":"/"}/>
      <h1 className="text-3xl font-extrabold">Review a pet record request</h1>
      <p>
        Use the exact email you gave the business. Confirm your email, then return to this tab or
        reopen the link. Only continue if you expected this request.
      </p>
      <p>
        Accepting links the request to your account. No pet data is shared until you preview a copy
        and consent.
      </p>
      {error && <p role="alert">{error}</p>}
      {!ready ? (
        <p>Checking account…</p>
      ) : signedIn ? (
        <>
          <Button fullWidth disabled={!id || busy} onClick={accept}>
            Accept and view request
          </Button>
          <Link className="block py-3 underline" href="/requests">
            My requests
          </Link>
          <button className="py-3 underline" onClick={() => void signOut()}>
            Switch account
          </button>
        </>
      ) : id ? (
        <>
          <Link
            className="block rounded-full bg-harbor-800 p-4 text-center font-bold text-white"
            href="/welcome?mode=signup&next=invite"
          >
            Create an account
          </Link>
          <Link className="block py-3 underline" href="/welcome?mode=login&next=invite">
            Log in instead
          </Link>
        </>
      ) : null}
    </main>
  );
}
