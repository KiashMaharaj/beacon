import assert from 'node:assert/strict';
import { verifyProduction } from './verify-production.mjs';
verifyProduction({});
const env = {
  VERCEL_ENV: 'production',
  NEXT_PUBLIC_SUPABASE_URL: 'https://project.example.org',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_fixture',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_fixture',
};
verifyProduction(env);
for (const name of Object.keys(env).slice(1))
  assert.throws(() => verifyProduction({ ...env, [name]: '' }));
for (const override of [
  { NEXT_PUBLIC_SUPABASE_URL: 'https://pilot.invalid' },
  { NEXT_PUBLIC_TEST: env.SUPABASE_SERVICE_ROLE_KEY },
  { NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_private' },
  {
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      'x.' + Buffer.from('{"role":"service_role"}').toString('base64url') + '.y',
  },
])
  assert.throws(() => verifyProduction({ ...env, ...override }));
console.log('PASS production configuration and public credential guards');
