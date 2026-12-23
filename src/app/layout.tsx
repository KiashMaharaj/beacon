import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import './globals.css';
import { BeaconProvider } from '@/lib/store';
import { ThemeScript } from '@/components/ThemeScript';
import { PushListener } from '@/components/PushListener';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { siteUrl } from '@/lib/config';

export const metadata: Metadata = {
  title: {
    default: 'Beacon · Digital Pet ID, Care Reminders & Lost Pets',
    template: '%s · Beacon',
  },
  description:
    'Create a digital pet ID, scan vet notes on your device and track care reminders. Report missing or found pets and check neighbourhood sightings.',
  applicationName: 'Beacon',
  keywords: [
    'digital pet ID',
    'pet care reminders',
    'vet note scanner',
    'lost pets',
    'found pets',
    'lost and found pets',
    'missing pet',
    'lost dog',
    'lost cat',
    'found dog',
    'found cat',
    'reunite lost pets',
    'pet alerts',
    'neighbourhood pets',
    'South Africa',
    'Beacon',
  ],
  authors: [{ name: 'Beacon' }],
  creator: 'Beacon',
  publisher: 'Beacon',
  category: 'lifestyle',
  metadataBase: new URL(siteUrl),
  alternates: { canonical: '/' },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180' }],
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'default', title: 'Beacon' },
  openGraph: {
    type: 'website',
    siteName: 'Beacon',
    title: 'Beacon · Pet ID, care reminders and lost & found',
    description: 'Keep a digital pet ID, review care dates from vet notes and find missing pets with neighbours.',
    url: siteUrl,
    images: [
      {
        url: '/pet-care.webp',
        width: 1240,
        height: 1240,
        alt: 'Beacon · Everyday pet care',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Beacon · Pet ID, care reminders and lost & found',
    description: 'Keep a digital pet ID, review care dates from vet notes and find missing pets with neighbours.',
    images: ['/pet-care.webp'],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#faf9f3' },
    { media: '(prefers-color-scheme: dark)', color: '#0c0a09' },
  ],
  width: 'device-width',
  initialScale: 1,
};

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${siteUrl}/#organization`,
      name: 'Beacon',
      url: siteUrl,
      logo: `${siteUrl}/icon-512.png`,
      email: 'support@usebeacon.co.za',
      description: 'A digital pet identity, care and neighbourhood lost-and-found app.',
      areaServed: 'ZA',
    },
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      url: siteUrl,
      name: 'Beacon',
      inLanguage: 'en',
      publisher: { '@id': `${siteUrl}/#organization` },
    },
    {
      '@type': 'WebApplication',
      name: 'Beacon',
      url: siteUrl,
      applicationCategory: 'LifestyleApplication',
      operatingSystem: 'Web, Android',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'ZAR' },
      description:
        'Keep a digital pet ID, review care dates from vet notes and find missing pets with neighbours.',
    },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <ThemeScript />
        <link rel="preload" href="/fonts/manrope.woff2" as="font" type="font/woff2" crossOrigin="anonymous"/>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
      </head>
      <body className="font-sans">
        <BeaconProvider>{children}</BeaconProvider>
        <PushListener />
        <Analytics />
        <SpeedInsights />
        {/* Google Analytics (gtag.js) */}
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-02ESFJB4K1"
          strategy="afterInteractive"
        />
        <Script id="google-analytics" strategy="afterInteractive">
          {`
            window.dataLayer = window.dataLayer || [];
            function gtag(){dataLayer.push(arguments);}
            gtag('js', new Date());
            gtag('config', 'G-02ESFJB4K1');
          `}
        </Script>
      </body>
    </html>
  );
}
