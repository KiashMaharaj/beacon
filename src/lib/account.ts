import { getBrowserClient } from './supabase/client';
export async function setting(op: string, val: string | null = null) {
  const response = await getBrowserClient()?.rpc('account_setting', {
    op,
    val,
  });
  if (!response || response.error) throw Error('Settings unavailable');
  return response.data;
}
export function mapsListing(raw: string) {
  const url = raw.trim().replaceAll('%20', '+');
  if (
    url.length > 360 ||
    url.includes('..') ||
    url.includes('/./') ||
    !/^https:\/\/www\.google\.com\/maps(?:\?cid=[1-9][0-9]{0,19}|\/place\/[A-Za-z0-9_+~-]+(?:\/[0-9A-Za-z_@!,+~.:-]+)*\/?)$/.test(
      url,
    )
  )
    return null;
  return url;
}
