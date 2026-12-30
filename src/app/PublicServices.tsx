"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { BeaconProvider } from "@/lib/store";
import { PushListener } from "@/components/PushListener";
import { Analytics } from "@vercel/analytics/react";
import { SpeedInsights } from "@vercel/speed-insights/next";
export function PublicServices({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  // Only the initiating tab can finish a staff PKCE exchange. Hold the
  // consumer client, analytics and push listeners until callback routing is known.
  const callback = path === "/auth/callback" || path === "/auth/callback/";
  const [consumer, allowConsumer] = useState(false);
  useEffect(() => {
    if (!callback) {
      allowConsumer(false);
      return;
    }
    let started = 0;
    try {
      started = Number(sessionStorage.getItem("beacon.staff.started"));
    } catch {}
    if (started && Date.now() - started < 300000) {
      const code = new URLSearchParams(location.search).get("code") || "";
      location.replace("/operations#staff=" + encodeURIComponent(code));
      return;
    }
    allowConsumer(true);
  }, [callback]);
  if (callback && !consumer) return <p role="status">Completing sign-in…</p>;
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
