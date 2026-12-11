'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { pageScroller } from '@/lib/analytics';

export type HeatPoint = { x: number; y: number; layer: 'content' | 'fixed' };
type Message = { type: 'sonopass-heat'; points: HeatPoint[]; show: boolean };

const DOT = 64;

function Dot({ left, top }: { left: number; top: number }) {
  return (
    <span
      style={{
        position: 'absolute',
        left: left - DOT / 2,
        top: top - DOT / 2,
        width: DOT,
        height: DOT,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(239,68,68,0.75) 0%, rgba(249,115,22,0.45) 35%, rgba(250,204,21,0.18) 60%, rgba(250,204,21,0) 72%)',
        mixBlendMode: 'multiply',
        pointerEvents: 'none',
      }}
    />
  );
}

// Inside the admin heatmap preview only: draws tap positions over the real screen. The admin page
// loads a screen in a frame with ?heatmap=1 and sends the taps with postMessage.
export default function HeatmapOverlay() {
  const [active, setActive] = useState(false);
  const [data, setData] = useState<Message | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    if (window.self === window.top) return;
    if (!new URLSearchParams(window.location.search).has('heatmap')) return;
    setActive(true);
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin) return;
      const msg = e.data as Message;
      if (msg?.type === 'sonopass-heat') setData(msg);
    };
    // Redraw on every scroll (of the page or any inner scroll area) and as the screen finishes loading,
    // so dots stay on the spot that was tapped
    let frame = 0;
    const redraw = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setTick((n) => n + 1);
      });
    };
    window.addEventListener('message', onMessage);
    window.addEventListener('scroll', redraw, { capture: true, passive: true });
    window.addEventListener('resize', redraw);
    window.parent.postMessage({ type: 'sonopass-heat-ready' }, window.location.origin);
    const t = window.setInterval(redraw, 800);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('scroll', redraw, { capture: true });
      window.removeEventListener('resize', redraw);
      window.clearInterval(t);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  if (!active || !data || !data.show) return null;

  // Same scroll area the taps were measured in (see onTap in src/lib/analytics.ts), checked on every
  // draw because it can change once the screen has loaded
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const scroller = pageScroller();
  const isDoc = scroller === document.scrollingElement || scroller === document.documentElement;
  const rect = isDoc ? { left: 0, top: 0, width: vw, height: vh } : scroller.getBoundingClientRect();
  const scrollTop = isDoc ? window.scrollY : scroller.scrollTop;
  const content = data.points.filter((p) => p.layer === 'content');
  const fixed = data.points.filter((p) => p.layer === 'fixed');

  return createPortal(
    <>
      <div
        aria-hidden
        style={{ position: 'fixed', left: rect.left, top: rect.top, width: rect.width, height: rect.height, overflow: 'hidden', zIndex: 9998, pointerEvents: 'none' }}
      >
        {content.map((p, i) => <Dot key={i} left={p.x * vw - rect.left} top={p.y - scrollTop} />)}
      </div>
      <div aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 9999, pointerEvents: 'none' }}>
        {fixed.map((p, i) => <Dot key={i} left={p.x * vw} top={p.y < 0 ? vh + p.y : p.y} />)}
      </div>
    </>,
    document.body,
  );
}
