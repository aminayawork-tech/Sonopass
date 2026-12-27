'use client';

import { useState } from 'react';
import { Play, WifiOff } from 'lucide-react';
import { formatLength, type LessonVideo } from '@/lib/lessonVideos';
import { trackEvent } from '@/lib/analytics';
import { cn } from '@/lib/utils';

// Poster first; the video only loads (and streams) once tapped
export function LessonVideoCard({ lessonId, video }: { lessonId: string; video: LessonVideo }) {
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  return (
    <div className="surface rounded-[22px] overflow-hidden bg-white mb-4">
      <div className={cn('relative bg-slate-900', video.tall ? 'aspect-[720/1106] max-h-[72dvh] mx-auto' : 'aspect-video')}>
        {playing && !failed ? (
          <video
            src={video.src}
            poster={video.poster}
            controls
            autoPlay
            playsInline
            preload="metadata"
            className="absolute inset-0 w-full h-full"
            onError={() => setFailed(true)}
            onEnded={() => trackEvent('lesson_video_end', lessonId)}
          />
        ) : (
          <button
            onClick={() => {
              setFailed(false);
              setPlaying(true);
              trackEvent('lesson_video_play', lessonId);
            }}
            aria-label="Play video lesson"
            className="absolute inset-0 w-full h-full"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={video.poster} alt="" className="absolute inset-0 w-full h-full object-cover" />
            <span className="absolute inset-0 bg-slate-900/10" />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="w-14 h-14 rounded-full flex items-center justify-center shadow-lg" style={{ backgroundColor: '#2ea873' }}>
                <Play size={24} fill="#fff" className="text-white ml-1" />
              </span>
            </span>
            {failed && (
              <span className="absolute left-3 right-3 bottom-3 flex items-center justify-center gap-1.5 rounded-xl bg-slate-900/80 text-white text-[12.5px] font-semibold py-2">
                <WifiOff size={13} /> The video needs an internet connection. Tap to try again.
              </span>
            )}
          </button>
        )}
      </div>
      <div className="px-4 py-2.5 flex items-center justify-between">
        <span className="text-[13px] font-bold text-ink">Watch the video lesson</span>
        <span className="text-[12.5px] font-semibold text-slate-400">{formatLength(video.seconds)}</span>
      </div>
    </div>
  );
}
