// Run only from an approved, trusted operator environment. Dry-run by default.
import { createClient } from '@supabase/supabase-js';
import { pathToFileURL } from 'node:url';

export async function drain(client, apply = false) {
  const { data, error } = await client.rpc('retired_photos');
  if (error || !Array.isArray(data) || data.length > 50) throw Error('Queue unavailable');
  for (const { object_key: key } of data) {
    if (!/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|jpeg|png|webp)$/.test(key))
      throw Error('Invalid key');
    if (!apply) continue;
    const { error: failure } = await client.storage.from('pet-photos').remove([key]);
    if (failure) throw Error('Storage cleanup incomplete');
    const result = await client.rpc('finish_retired_photo', { removed_key: key });
    if (result.error) throw Error('Acknowledgement failed');
  }
  return data.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: key } = process.env;
  if (!key || !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(url)) throw Error('Invalid environment');
  const apply = process.argv[2] === '--apply' && process.argv[3] === new URL(url).hostname;
  const count = await drain(createClient(url, key, { auth: { persistSession: false } }), apply);
  console.log(apply ? 'Processed' : 'Dry run', count);
}
