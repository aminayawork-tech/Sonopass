'use client';

import { useRef } from 'react';
import { decodeTap, encodeTap, type HotspotTarget } from '@/lib/hotspot';

// Image for a "tap the spot" question. Tapping records the point; once the answer is shown, the correct
// area is outlined in green and the tap is marked green (right) or red (wrong).
export default function HotspotImage({
  src,
  alt,
  answer,
  targets,
  reveal,
  correct,
  disabled,
  onTap,
}: {
  src: string;
  alt: string;
  answer?: string;
  targets: HotspotTarget[];
  reveal: boolean;
  correct: boolean;
  disabled: boolean;
  onTap: (answer: string) => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const tap = decodeTap(answer);

  const handle = (e: React.MouseEvent<HTMLDivElement>) => {
    if (disabled || !boxRef.current) return;
    const r = boxRef.current.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    if (x < 0 || x > 1 || y < 0 || y > 1) return;
    onTap(encodeTap(x, y));
  };

  return (
    <div
      ref={boxRef}
      onClick={handle}
      role="button"
      aria-label="Tap the image to answer"
      className={`relative w-full rounded-2xl overflow-hidden border border-gray-100 bg-black select-none ${disabled ? '' : 'cursor-crosshair'}`}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} className="w-full block pointer-events-none" draggable={false} />
      {reveal &&
        targets.map((t, i) => (
          <span
            key={i}
            className="absolute rounded-full pointer-events-none"
            style={{
              left: `${(t.x - t.rx) * 100}%`,
              top: `${(t.y - t.ry) * 100}%`,
              width: `${t.rx * 200}%`,
              height: `${t.ry * 200}%`,
              border: '3px solid #3abc83',
              boxShadow: '0 0 0 3px rgba(58,188,131,0.35), inset 0 0 0 999px rgba(58,188,131,0.12)',
            }}
          />
        ))}
      {tap && (
        <span
          className="absolute pointer-events-none"
          style={{ left: `${tap.x * 100}%`, top: `${tap.y * 100}%`, transform: 'translate(-50%, -50%)' }}
        >
          <span
            className="block w-7 h-7 rounded-full border-[3px]"
            style={{
              borderColor: !reveal ? '#FACC15' : correct ? '#3abc83' : '#EF4444',
              background: !reveal ? 'rgba(250,204,21,0.25)' : correct ? 'rgba(58,188,131,0.3)' : 'rgba(239,68,68,0.3)',
            }}
          />
        </span>
      )}
    </div>
  );
}
