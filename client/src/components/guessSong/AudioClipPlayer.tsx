import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, Pause, Play } from 'lucide-react';
import { useMusicPlayerStore } from '../../services/musicPlayerStore';

interface AudioClipPlayerProps {
  src: string;
  /** 音频类型标签，如「前奏片段」「AI 变音片段」 */
  label?: string;
  accent?: string;
  /** 挂载后自动播放（用于「再揭一个字」这类用户刚点击过的动作） */
  autoPlay?: boolean;
  onPlay?: () => void;
}

function formatTime(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds || 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const WAVE_BARS = [0.42, 0.82, 0.58, 1, 0.5, 0.74, 0.36];

/** 猜歌用音频播放器：播放/暂停、进度拖拽、自动暂停背景音乐 */
export function AudioClipPlayer({
  src,
  label,
  accent = '#fbbf24',
  autoPlay = false,
  onPlay,
}: AudioClipPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const autoPlayedRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [failed, setFailed] = useState(false);

  const startPlayback = useCallback(() => {
    const element = audioRef.current;
    if (!element) return;
    // 播放猜歌音频时静音《喜洋洋》背景音乐，避免两条音轨打架
    const bgm = useMusicPlayerStore.getState();
    if (!bgm.muted) bgm.setMuted(true);
    onPlay?.();
    void element.play().catch(() => setIsPlaying(false));
  }, [onPlay]);

  useEffect(() => {
    if (!autoPlay || autoPlayedRef.current) return;
    autoPlayedRef.current = true;
    startPlayback();
  }, [autoPlay, startPlayback]);

  const handleToggle = () => {
    const element = audioRef.current;
    if (!element) return;
    if (isPlaying) {
      element.pause();
      return;
    }
    if (duration > 0 && currentTime >= duration - 0.05) {
      element.currentTime = 0;
    }
    startPlayback();
  };

  const handleSeek = (nextTime: number) => {
    const element = audioRef.current;
    const clamped = Math.max(0, Math.min(duration || 0, nextTime));
    setCurrentTime(clamped);
    if (element) element.currentTime = clamped;
  };

  const progressPercent =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="rounded-2xl border border-amber-200/20 bg-rose-950/45 p-3 sm:p-3.5">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(event) => {
          const value = event.currentTarget.duration;
          if (Number.isFinite(value) && value > 0) setDuration(value);
        }}
        onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
        onPlay={() => setIsPlaying(true)}
        onPause={() => setIsPlaying(false)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
          if (audioRef.current) audioRef.current.currentTime = 0;
        }}
        onError={() => {
          setFailed(true);
          setIsPlaying(false);
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleToggle}
          aria-label={isPlaying ? '暂停音频' : '播放音频'}
          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-extrabold text-rose-950 shadow-[0_6px_20px_rgba(245,158,11,0.32)] transition hover:brightness-105 sm:text-sm"
          style={{
            background: isPlaying
              ? `linear-gradient(135deg, ${accent}dd, ${accent}88)`
              : `linear-gradient(135deg, ${accent}, #fb923c)`,
          }}
        >
          {isPlaying ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="h-4 w-4 fill-current" />
          )}
          <span>{isPlaying ? '暂停' : '播放'}</span>
        </button>

        {label && (
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold"
            style={{
              borderColor: `${accent}55`,
              backgroundColor: `${accent}1f`,
              color: '#fffbeb',
            }}
          >
            {label}
          </span>
        )}

        <div className="ml-auto flex h-5 items-end gap-1" aria-hidden="true">
          {WAVE_BARS.map((ratio, index) => (
            <span
              key={index}
              className={`w-1 rounded-full transition-all duration-300 ${
                isPlaying ? 'animate-guess-wave' : ''
              }`}
              style={{
                height: isPlaying ? `${Math.round(ratio * 18)}px` : '5px',
                backgroundColor: isPlaying ? accent : 'rgba(253, 230, 138, 0.3)',
                animationDelay: isPlaying ? `${index * 90}ms` : undefined,
              }}
            />
          ))}
        </div>
      </div>

      <div className="relative mt-3 h-7">
        <div className="pointer-events-none absolute inset-x-0 top-1/2 h-2 -translate-y-1/2 overflow-hidden rounded-full bg-black/45">
          <div
            className="h-full rounded-full transition-[width] duration-100"
            style={{
              width: `${progressPercent}%`,
              background: `linear-gradient(90deg, ${accent}, #fb7185)`,
            }}
          />
        </div>
        <input
          type="range"
          aria-label="音频播放进度条"
          min={0}
          max={Math.max(duration, 0.1)}
          step={0.1}
          value={currentTime}
          onChange={(event) => handleSeek(Number(event.target.value))}
          className="absolute inset-0 z-10 h-full w-full cursor-pointer touch-none appearance-none bg-transparent opacity-0"
        />
      </div>

      <div className="flex items-center justify-between font-mono text-[11px] text-amber-200/75">
        <span>{formatTime(currentTime)}</span>
        <span>{formatTime(duration)}</span>
      </div>

      {failed && (
        <div className="mt-2 flex items-start gap-1.5 rounded-xl border border-rose-400/40 bg-rose-500/15 px-2.5 py-2 text-[11px] text-rose-100">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>音频加载失败，请检查网络后刷新页面重试。</span>
        </div>
      )}
    </div>
  );
}
