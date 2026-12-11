import { useEffect, useRef } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import {
  BGM_TRACK_SRC,
  useMusicPlayerStore,
} from '../services/musicPlayerStore';

export function GlobalMusicPlayer() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const muted = useMusicPlayerStore((state) => state.muted);
  const isPlaying = useMusicPlayerStore((state) => state.isPlaying);
  const failed = useMusicPlayerStore((state) => state.failed);
  const attach = useMusicPlayerStore((state) => state.attach);
  const detach = useMusicPlayerStore((state) => state.detach);
  const toggleMuted = useMusicPlayerStore((state) => state.toggleMuted);
  const setPlaying = useMusicPlayerStore((state) => state.setPlaying);
  const setTime = useMusicPlayerStore((state) => state.setTime);
  const setDuration = useMusicPlayerStore((state) => state.setDuration);
  const setFailed = useMusicPlayerStore((state) => state.setFailed);

  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;
    attach(element);
    return () => detach();
  }, [attach, detach]);

  const label = failed
    ? '背景音乐加载失败'
    : muted
      ? '开启背景音乐'
      : '静音背景音乐';

  return (
    <>
      <audio
        ref={audioRef}
        src={BGM_TRACK_SRC}
        loop
        preload="auto"
        muted={muted}
        onLoadedMetadata={(event) => setDuration(event.currentTarget.duration)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => {
          setFailed(true);
          setPlaying(false);
        }}
        className="hidden"
      />

      <button
        type="button"
        onClick={toggleMuted}
        aria-label={label}
        aria-pressed={!muted}
        title={label}
        className={`group fixed bottom-5 right-4 z-40 flex h-11 w-11 items-center justify-center rounded-full border shadow-[0_10px_30px_rgba(8,1,4,0.55)] backdrop-blur-xl transition duration-300 sm:bottom-6 sm:right-6 ${
          muted
            ? 'border-amber-300/35 bg-[#240710]/88 text-amber-200/80 hover:border-amber-300/70 hover:text-amber-100'
            : 'border-amber-100/70 bg-gradient-to-br from-amber-200 via-amber-400 to-orange-400 text-rose-950 shadow-[0_10px_30px_rgba(245,158,11,0.35)] hover:brightness-105'
        }`}
      >
        {muted ? (
          <VolumeX className="h-5 w-5" />
        ) : (
          <Volume2 className="h-5 w-5" />
        )}

        <span
          aria-hidden="true"
          className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#240710] ${
            failed
              ? 'bg-rose-400'
              : !muted && isPlaying
                ? 'bg-emerald-300'
                : 'bg-amber-300/60'
          }`}
        />

        <span className="pointer-events-none absolute right-full mr-2 hidden whitespace-nowrap rounded-lg border border-amber-300/25 bg-[#1b050b]/95 px-2 py-1 text-[10px] font-semibold text-amber-100 opacity-0 shadow-lg transition group-hover:opacity-100 lg:block">
          {label} · 《喜洋洋》
        </span>
      </button>
    </>
  );
}
