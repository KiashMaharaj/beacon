"use client";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { BeaconProvider } from "@/lib/store";
import { PushListener } from "@/components/PushListener";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
export function PublicServices({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  if (path === "/operations" || path === "/operations/") return <>{children}</>;
  return (
    <>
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
    </>
  );
}
