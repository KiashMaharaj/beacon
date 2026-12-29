import { useRef, useState } from 'react';
import type { Venue } from '@/lib/discovery';

// Only add manually matched Google Place IDs keyed by Beacon directory ID.
const matches: Readonly<Record<string, string>> = {};
export function mapsSearch(
  [, name, lat, lng, , address]: Venue,
  placeId?: string,
) {
  const query = [
    name,
    address && !/^Near /i.test(address) ? address : lat + ',' + lng,
    'South Africa',
  ].join(', ');
  const params = new URLSearchParams({ api: '1', query });
  if (placeId) params.set('query_place_id', placeId);
  return 'https://www.google.com/maps/search/?' + params;
}
let ready: Promise<void> | undefined;
function loadWidget(key: string) {
  if (!ready)
    ready = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src =
        'https://maps.googleapis.com/maps/api/js?' +
        new URLSearchParams({ key, libraries: 'places', v: 'weekly' });
      script.async = true;
      const timeout = setTimeout(() => reject(Error()), 12000);
      script.onerror = () => {
        clearTimeout(timeout);
        reject(Error());
      };
      customElements.whenDefined('gmp-place-details-compact').then(() => {
        clearTimeout(timeout);
        resolve();
      });
      document.head.append(script);
    });
  return ready;
}
export function MapsReviews({ place }: { place: Venue }) {
  const id = Object.hasOwn(matches, place[0]) ? matches[place[0]] : undefined;
  const key =
    process.env.NODE_ENV === 'development' &&
    process.env.NEXT_PUBLIC_GOOGLE_PLACES_DEMO === 'true'
      ? process.env.NEXT_PUBLIC_GOOGLE_MAPS_DEMO_KEY
      : undefined;
  const root = useRef<HTMLDivElement>(null);
  const [status, set] = useState('');
  async function show() {
    if (!key || !id) return;
    set('Loading Google rating…');
    try {
      await loadWidget(key);
      if (!root.current) return;
      const panel = document.createElement('gmp-place-details-compact');
      panel.setAttribute('orientation', 'horizontal');
      const request = document.createElement('gmp-place-details-place-request');
      request.setAttribute('place', id);
      panel.append(
        request,
        ...['name', 'rating', 'attribution'].map((s) =>
          document.createElement('gmp-place-' + s),
        ),
      );
      panel.addEventListener('gmp-error', () => {
        panel.remove();
        set('Rating unavailable');
      });
      set('shown');
      root.current.replaceChildren(panel);
    } catch {
      set('Rating unavailable');
    }
  }
  return (
    <>
      <a
        className="inline-flex items-center min-h-11 text-sm underline"
        target="_blank"
        rel="noopener noreferrer"
        href={mapsSearch(place, id)}
      >
        {id ? 'Reviews on Google Maps' : 'Find reviews on Google Maps'} ↗
      </a>
      {key && id && (
        <div className="w-full min-w-0">
          {!status ? (
            <button type="button" className="min-h-11 underline" onClick={show}>
              Show Google rating
            </button>
          ) : (
            <span role="status">{status === 'shown' ? '' : status}</span>
          )}
          <div ref={root} />
        </div>
      )}
    </>
  );
}
