import { useEffect, useState } from 'react';
// Standard OSM tiles use the browser cache and require visible attribution.
export const STANDARD = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const LIGHT_TILES = process.env.NEXT_PUBLIC_MAP_TILE_URL?.trim() || STANDARD;
export const DARK_TILES =
  process.env.NEXT_PUBLIC_MAP_TILE_URL_DARK?.trim() || LIGHT_TILES;
export const ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>';

export function useIsDark() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setDark(root.classList.contains('dark'));
    read();
    const obs = new MutationObserver(read);
    obs.observe(root, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}
