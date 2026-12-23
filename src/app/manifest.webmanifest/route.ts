import { NextResponse } from 'next/server';

// PWA manifest, served as a route so we avoid a static asset build step.
// Tuned for installability and for wrapping as a Google Play TWA (Bubblewrap).
export function GET() {
  return NextResponse.json({
    id: '/',
    name: 'Beacon: Pet care and recovery',
    short_name: 'Beacon',
    description:
      'Manage pet profiles and care reminders. Report missing or found pets, get nearby alerts, share sightings and celebrate reunions.',
    // Launch straight into the app (the installed app skips the marketing
    // landing at '/'); /home sends unauthenticated users to sign-in.
    start_url: '/care?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    lang: 'en-GB',
    dir: 'ltr',
    background_color: '#faf9f3',
    theme_color: '#165948',
    categories: ['social', 'lifestyle', 'utilities'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
    ],
    shortcuts: [
      { name: 'Care planner', short_name: 'Planner', url: '/planner', icons: [{ src: '/icon-192.png', sizes: '192x192' }] },
      {
        name: 'Report a missing pet',
        short_name: 'Missing',
        url: '/report/missing?source=shortcut',
        icons: [{ src: '/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'Report a found pet',
        short_name: 'Found',
        url: '/report/found?source=shortcut',
        icons: [{ src: '/icon-192.png', sizes: '192x192' }],
      },
    ],
  });
}
