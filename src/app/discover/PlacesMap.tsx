'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, TileLayer, Marker, useMap } from 'react-leaflet';
import {
  STANDARD,
  LIGHT_TILES,
  DARK_TILES,
  ATTRIBUTION,
  useIsDark,
} from '@/components/map/streets';
import type { Venue } from '@/lib/discovery';

function Frame({ bounds, focus }: { bounds: L.LatLngBounds; focus?: Venue }) {
  const map = useMap();
  useEffect(() => {
    const fit = () => {
      map.invalidateSize({ animate: false });
      map.fitBounds(bounds, {
        maxZoom: 15,
        paddingTopLeft: [64, 36],
        paddingBottomRight: [30, 52],
        animate: false,
      });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map, bounds]);
  useEffect(() => {
    if (focus) map.panInside([focus[2], focus[3]], { padding: [50, 48], animate: false });
  }, [map, focus]);
  return null;
}
function pin(index: number, active: boolean) {
  return L.divIcon({
    className: 'discover-point',
    iconSize: [44, 44],
    html:
      '<span class="grid h-8 w-8 m-1.5 place-items-center rounded-full border-2 border-white text-sm font-bold text-white shadow-md ' +
      (active ? 'bg-orange-700' : 'bg-harbor-800') +
      '">' +
      (index + 1) +
      '</span>',
  });
}
type Props = {
  reportError: (v: boolean) => void;
  places: Venue[];
  selected?: string;
  pick: (id: string) => void;
};
export default function PlacesMap({ places, selected, pick, reportError }: Props) {
  const tiles = useIsDark() ? DARK_TILES : LIGHT_TILES;
  const [error, fail] = useState('');
  const [loaded, ready] = useState('');
  useEffect(() => reportError(error === tiles), [error, tiles, reportError]);
  const handlers = useMemo(
    () => ({ tileerror: () => fail(tiles), tileload: () => ready(tiles) }),
    [tiles],
  );
  const bounds = useMemo(
    () => L.latLngBounds(places.map((p) => [p[2], p[3]] as L.LatLngTuple)),
    [places],
  );
  if (error === tiles)
    return (
      <div data-failed className="grid h-full place-content-center text-center text-sm">
        <p role="status">Map unavailable. Places are listed below.</p>
        <button
          className="min-h-11 font-bold underline"
          onClick={() => {
            ready('');
            fail('');
          }}
        >
          Retry map
        </button>
      </div>
    );
  return (
    <>
      {loaded !== tiles && (
        <p
          role="status"
          className="absolute left-1/2 top-3 z-[500] -translate-x-1/2 rounded-full bg-white px-3 py-1 text-xs text-ink"
        >
          Loading map…
        </p>
      )}
      <MapContainer
        className="h-full w-full"
        bounds={bounds}
        boundsOptions={{
          maxZoom: 15,
          paddingTopLeft: [64, 36],
          paddingBottomRight: [30, 52],
        }}
        scrollWheelZoom={false}
        maxZoom={19}
        zoomAnimation={false}
        fadeAnimation={false}
      >
        <TileLayer
          key={tiles}
          url={tiles}
          attribution={ATTRIBUTION}
          className={tiles === STANDARD ? 'beacon-streets' : ''}
          referrerPolicy="strict-origin-when-cross-origin"
          maxZoom={19}
          updateWhenIdle
          eventHandlers={handlers}
        />
        <Frame bounds={bounds} focus={places.find((p) => p[0] === selected)} />
        {places.map(([id, name, lat, lng], i) => (
          <Marker
            key={id}
            position={[lat, lng]}
            title={'View ' + name + (id.startsWith('za-') ? ' (area only)' : '')}
            icon={pin(i, id === selected)}
            zIndexOffset={id === selected ? 1000 : 0}
            eventHandlers={{
              click: () => pick(id),
              keydown: (e) => {
                if (e.originalEvent.key === 'Enter' || e.originalEvent.key === ' ') {
                  e.originalEvent.preventDefault();
                  pick(id);
                }
              },
            }}
          />
        ))}
      </MapContainer>
    </>
  );
}
