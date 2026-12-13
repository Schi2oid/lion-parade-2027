import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Volume2, VolumeX } from 'lucide-react';
import {
  BGM_TRACK_SRC,
  useMusicPlayerStore,
} from '../services/musicPlayerStore';

export function GlobalMusicPlayer() {
  const { pathname } = useLocation();
  const audioRef = useRef<HTMLAudioElement>(null);
  const muted = useMusicPlayerStore((state) => state.muted);
  const ducked = useMusicPlayerStore((state) => state.ducked);
  const isPlaying = useMusicPlayerStore((state) => state.isPlaying);
  const failed = useMusicPlayerStore((state) => state.failed);
  const attach = useMusicPlayerStore((state) => state.attach);
  const detach = useMusicPlayerStore((state) => state.detach);
  const toggleMuted = useMusicPlayerStore((state) => state.toggleMuted);
  const duck = useMusicPlayerStore((state) => state.duck);
  const unduck = useMusicPlayerStore((state) => state.unduck);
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

  // 进入猜歌页时自动压低并暂停背景音乐，离开后渐恢复
  useEffect(() => {
    if (pathname === '/guess-song') {
      duck();
    } else {
      unduck();
    }
  }, [pathname, duck, unduck]);

  const soundOn = !muted && !ducked;
  const label = failed
    ? '背景音乐加载失败'
    : soundOn
      ? '全局静音'
      : '开启';
  const showHomeHint = pathname === '/' && !soundOn && !failed;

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
        aria-label={soundOn ? '全局静音背景音乐' : '开启背景音乐'}
        aria-pressed={soundOn}
        className={`fixed bottom-5 right-4 z-40 flex h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-bold shadow-[0_10px_30px_rgba(8,1,4,0.55)] backdrop-blur-xl transition duration-300 sm:bottom-6 sm:right-6 ${
          soundOn
            ? 'border-amber-100/70 bg-gradient-to-br from-amber-200 via-amber-400 to-orange-400 text-rose-950 shadow-[0_10px_30px_rgba(245,158,11,0.35)] hover:brightness-105'
            : 'border-amber-300/35 bg-[#240710]/88 text-amber-200/80 hover:border-amber-300/70 hover:text-amber-100'
        }`}
      >
        {soundOn ? (
          <Volume2 className="h-4 w-4" />
        ) : (
          <VolumeX className="h-4 w-4" />
        )}
        <span>{label}</span>

        <span
          aria-hidden="true"
          className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#240710] ${
            failed
              ? 'bg-rose-400'
              : soundOn && isPlaying
                ? 'bg-emerald-300'
                : 'bg-amber-300/60'
          }`}
        />
      </button>

      {showHomeHint && (
        <button
          type="button"
          onClick={toggleMuted}
          aria-label="开启《喜洋洋》背景音乐"
          className="animate-callout-in fixed right-3 top-[4.25rem] z-40 flex w-[232px] max-w-[calc(100vw-1.5rem)] items-start gap-2.5 rounded-2xl border border-amber-300/45 bg-[#240710]/95 px-3.5 py-3 text-left shadow-[0_16px_50px_rgba(0,0,0,0.55),0_0_30px_rgba(251,191,36,0.14)] backdrop-blur-xl transition hover:border-amber-300/75 hover:bg-[#2d0814]/95 sm:bottom-24 sm:right-6 sm:top-auto"
        >
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-amber-400/15 text-amber-200">
            <VolumeX className="h-4 w-4" />
            <span className="animate-pulse-ring absolute inset-0 rounded-xl border border-amber-300/50" />
          </span>

          <span className="min-w-0">
            <span className="block text-xs font-extrabold text-amber-100">
              背景音乐已静音
            </span>
            <span className="mt-0.5 block text-[10px] leading-relaxed text-amber-100/65">
              点击这里或右下角小喇叭，开启《喜洋洋》
            </span>
            <span className="mt-1.5 inline-flex items-center rounded-full border border-amber-300/35 bg-amber-400/15 px-2 py-0.5 text-[9px] font-bold text-amber-200">
              点击开启声音
            </span>
          </span>

          <span
            aria-hidden="true"
            className="absolute -bottom-1.5 right-5 hidden h-3 w-3 rotate-45 border-b border-r border-amber-300/45 bg-[#240710] sm:block"
          />
        </button>
      )}
    </>
  );
}
