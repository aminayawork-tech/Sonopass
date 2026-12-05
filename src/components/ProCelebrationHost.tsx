'use client';

import { useEffect, useState } from 'react';
import ProCelebration from '@/components/ProCelebration';
import { maybeAskForRating } from '@/lib/rating';

type Request = { restored: boolean; onDone?: () => void };
const EVENT = 'sonopass:pro-celebrate';
let pendingDone: (() => void) | undefined;

// Shows the "Welcome to Pro" celebration from anywhere. It lives at the top of the app, so it stays
// on screen even though the paywall that triggered it disappears the moment the user becomes Pro.
export function celebratePro(restored: boolean, onDone?: () => void) {
  pendingDone = onDone;
  window.dispatchEvent(new CustomEvent<Request>(EVENT, { detail: { restored } }));
}

export default function ProCelebrationHost() {
  const [request, setRequest] = useState<Request | null>(null);

  useEffect(() => {
    const show = (e: Event) => setRequest((e as CustomEvent<Request>).detail);
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);

  if (!request) return null;
  return (
    <ProCelebration
      restored={request.restored}
      onDone={() => {
        // Rating: right after a new Pro purchase is celebrated (not after a restore)
        if (!request.restored) maybeAskForRating('pro-unlocked', 900);
        setRequest(null);
        const done = pendingDone;
        pendingDone = undefined;
        done?.();
      }}
    />
  );
}
