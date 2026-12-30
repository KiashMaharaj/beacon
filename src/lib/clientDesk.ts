import { getBrowserClient } from './supabase/client';
import type { Json } from './database.types';
import { z } from 'zod';
export async function desk<T>(schema: z.ZodType<T>, op: string, args: Json = {}) {
  const r = await getBrowserClient()?.rpc('client_desk', { op, args });
  if (!r || r.error) throw Error('Connection unavailable');
  return schema.parse(r.data);
}
export const field =
  'mt-1 block min-h-11 w-full min-w-0 rounded-xl border border-current/20 bg-transparent px-3 text-base dark:[color-scheme:dark]';
export const textLink =
  'min-h-11 inline-flex items-center text-sm font-bold text-harbor-800 underline underline-offset-4 dark:text-harbor-100';
export function localDay(date: string) {
  return new Date(date.length === 10 ? date + 'T12:00:00Z' : date).toLocaleDateString('en-GB', {
    timeZone: 'Africa/Johannesburg',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
