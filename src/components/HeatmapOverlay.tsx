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
  const [host, setHost] = useState<HTMLElement | null>(null);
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
    window.addEventListener('message', onMessage);
    window.parent.postMessage({ type: 'sonopass-heat-ready' }, window.location.origin);
    // Re-measure as the screen finishes loading (content height changes)
    const t = window.setInterval(() => setTick((n) => n + 1), 800);
    return () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(t);
    };
  }, []);

  useEffect(() => {
    if (!active || !data) return;
    const scroller = pageScroller();
    const isDoc = scroller === document.scrollingElement || scroller === document.documentElement;
    const target = isDoc ? document.body : scroller;
    if (!isDoc && getComputedStyle(target).position === 'static') target.style.position = 'relative';
    setHost(target);
  }, [active, data]);

  if (!active || !data || !data.show || !host) return null;

  const width = host === document.body ? document.documentElement.clientWidth : host.clientWidth;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const content = data.points.filter((p) => p.layer === 'content');
  const fixed = data.points.filter((p) => p.layer === 'fixed');

  return (
    <>
      {createPortal(
        <div aria-hidden style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: 0, zIndex: 9998, pointerEvents: 'none' }}>
          {content.map((p, i) => <Dot key={i} left={p.x * width} top={p.y} />)}
        </div>,
        host,
      )}
      {createPortal(
        <div aria-hidden style={{ position: 'fixed', inset: 0, zIndex: 9999, pointerEvents: 'none' }}>
          {fixed.map((p, i) => <Dot key={i} left={p.x * vw} top={p.y < 0 ? vh + p.y : p.y} />)}
        </div>,
        document.body,
      )}
    </>
  );
}
