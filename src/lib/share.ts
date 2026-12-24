// Beacon - share a pet report as a single clean link.
//
// Only share the link. The generic preview contains no report details.

import type { PetReport } from './types';
import { siteUrl } from './config';

export function reportShareUrl(report: PetReport): string {
  const origin = (typeof window !== 'undefined' && window.location.origin) || siteUrl;
  return `${origin}/pets/${report.id}`;
}

export async function shareReport(report: PetReport): Promise<'shared' | 'copied' | 'cancelled'> {
  const url = reportShareUrl(report);
  try {
    if (typeof navigator !== 'undefined' && navigator.share) {
      await navigator.share({ url });
      return 'shared';
    }
    await navigator.clipboard.writeText(url);
    return 'copied';
  } catch {
    return 'cancelled';
  }
}
