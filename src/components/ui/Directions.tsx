'use client';
import { useEffect, useRef, useState } from 'react';
import { MapPinIcon, ChevronRightIcon } from './icons';

export function mapOptions(destination: string, coordinates: boolean, android: boolean) {
  const q = encodeURIComponent(destination);
  return [
    ...(android ? [['Device maps', 'geo:0,0?q=' + q]] : []),
    ['Google Maps', 'https://www.google.com/maps/dir/?api=1&destination=' + q],
    ['Waze', 'https://www.waze.com/ul?' + (coordinates ? 'll=' + q + '&navigate=yes' : 'q=' + q)],
    ['Apple Maps', 'https://maps.apple.com/?daddr=' + q],
  ];
}

export function Directions({
  destination,
  coordinates = true,
  className,
  label = 'Directions',
}: {
  destination: string;
  coordinates?: boolean;
  className: string;
  label?: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, set] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!opened) return;
    const d = dialog.current!;
    const previous = history.state;
    history.pushState({ ...previous, beaconDirections: true }, '', location.href);
    const back = () => {
      d.close();
      set(false);
      trigger.current?.focus({ preventScroll: true });
    };
    window.addEventListener('popstate', back);
    d.showModal();
    return () => {
      window.removeEventListener('popstate', back);
      d.close();
    };
  }, [opened]);
  function dismiss() {
    if (history.state?.beaconDirections) history.back();
    else set(false);
  }
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={className}
        aria-haspopup="dialog"
        onClick={() => set(true)}
      >
        <MapPinIcon aria-hidden className="mr-1 h-4 w-4" />
        {label}
      </button>
      {opened && (
        <dialog
          ref={dialog}
          aria-label="Choose a map"
          onCancel={(e) => {
            e.preventDefault();
            dismiss();
          }}
          className="m-auto w-[90%] max-w-sm rounded-3xl bg-white p-5 text-left text-ink shadow-card backdrop:bg-black/60 dark:bg-stone-900 dark:text-white"
        >
          <h2 className="text-xl font-bold">Choose a map</h2>
          <p className="my-2 text-sm">
            Open directions in an app or browser.
            {!coordinates ? ' Check the address before you leave.' : ''}
          </p>
          <div className="divide-y divide-current/10">
            {mapOptions(destination, coordinates, /Android/i.test(navigator.userAgent)).map(
              ([app, url]) => (
                <a
                  key={app}
                  href={url}
                  target={url.startsWith('geo:') ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  onClick={dismiss}
                  className="flex min-h-14 items-center justify-between rounded-lg px-2 font-semibold hover:bg-harbor-100 dark:hover:bg-stone-800"
                >
                  {app}
                  <ChevronRightIcon aria-hidden className="h-4 w-4" />
                </a>
              ),
            )}
          </div>
          <button
            type="button"
            onClick={dismiss}
            className="mt-3 min-h-11 w-full rounded-full bg-harbor-800 font-bold text-white"
          >
            Cancel
          </button>
        </dialog>
      )}
    </>
  );
}
