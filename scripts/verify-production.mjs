// Runs only on production Vercel builds. No network access or credential logging.
export function verifyProduction(env) {
  if (env.VERCEL_ENV !== 'production') return;
  const browser = env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  let origin;
  try {
    origin = new URL(env.NEXT_PUBLIC_SUPABASE_URL);
  } catch {
    throw Error('Missing or invalid production Supabase URL');
  }
  if (
    origin.protocol !== 'https:' ||
    origin.origin !== env.NEXT_PUBLIC_SUPABASE_URL ||
    origin.hostname.endsWith('.invalid') ||
    !browser?.trim()
  ) {
    throw Error(
      'Production requires a valid Supabase origin and browser key',
    );
  }
  for (const [name, value] of Object.entries(env)) {
    if (!name.startsWith('NEXT_PUBLIC_') || !value) continue;
    if (
      (env.SUPABASE_SERVICE_ROLE_KEY && value.includes(env.SUPABASE_SERVICE_ROLE_KEY)) ||
      value.startsWith('sb_secret_')
    ) {
      throw Error('Private credentials cannot be shipped to browsers');
    }
  }
  if (browser.split('.').length === 3) {
    let payload;
    try {
      payload = JSON.parse(Buffer.from(browser.split('.')[1], 'base64url').toString());
    } catch {
      throw Error('Invalid anonymous key format');
    }
    if (payload?.role !== 'anon') throw Error('Expected the anonymous browser role');
  } else if (!browser.startsWith('sb_publishable_')) {
    throw Error('Expected a publishable browser key');
  }
}
