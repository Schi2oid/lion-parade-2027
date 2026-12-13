import { create } from 'zustand';

export const BGM_TRACK_SRC = '/audio/xixiyang.mp3';

const BGM_BASE_VOLUME = 0.55;

let audioElement: HTMLAudioElement | null = null;
let fadeTimer: number | null = null;
/** 进入猜歌页前背景音乐是否正在播放，离开时据此决定是否续播 */
let resumeAfterDuck = false;

function stopFade() {
  if (fadeTimer !== null) {
    window.clearInterval(fadeTimer);
    fadeTimer = null;
  }
}

function fadeVolumeTo(target: number, durationMs: number, onDone?: () => void) {
  if (!audioElement) return;
  stopFade();

  const from = audioElement.volume;
  const start = performance.now();
  fadeTimer = window.setInterval(() => {
    if (!audioElement) {
      stopFade();
      return;
    }
    const progress = Math.min(1, (performance.now() - start) / durationMs);
    audioElement.volume = from + (target - from) * progress;
    if (progress >= 1) {
      stopFade();
      onDone?.();
    }
  }, 40);
}

interface MusicPlayerState {
  muted: boolean;
  isPlaying: boolean;
  failed: boolean;
  /** 进入猜歌页后压低音量并暂停，离开时恢复 */
  ducked: boolean;
  currentTime: number;
  duration: number;
  attach: (element: HTMLAudioElement) => void;
  detach: () => void;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
  duck: () => void;
  unduck: () => void;
  setPlaying: (playing: boolean) => void;
  setTime: (time: number) => void;
  setDuration: (duration: number) => void;
  setFailed: (failed: boolean) => void;
  seek: (time: number) => void;
}

export const useMusicPlayerStore = create<MusicPlayerState>((set, get) => ({
  muted: true,
  isPlaying: false,
  failed: false,
  ducked: false,
  currentTime: 0,
  duration: 0,

  attach: (element) => {
    audioElement = element;
    element.loop = true;
    element.volume = get().ducked ? 0 : BGM_BASE_VOLUME;
    element.muted = get().muted;

    // 浏览器允许静音自动播放；默认静音开始，用户点喇叭即可听到声音
    void element
      .play()
      .then(() => set({ isPlaying: true, failed: false }))
      .catch(() => set({ isPlaying: false }));
  },

  detach: () => {
    stopFade();
    if (audioElement) {
      audioElement.pause();
    }
    audioElement = null;
    resumeAfterDuck = false;
    set({ isPlaying: false, muted: true, ducked: false });
  },

  setMuted: (nextMuted) => {
    const wasDucked = get().ducked;

    // 在猜歌页手动点「开启」时，视作用户主动覆盖自动压低
    if (!nextMuted && wasDucked) {
      stopFade();
      resumeAfterDuck = false;
      set({ ducked: false });
    }
    set({ muted: nextMuted, failed: false });
    if (!audioElement) return;

    audioElement.muted = nextMuted;
    if (nextMuted) {
      audioElement.volume = BGM_BASE_VOLUME;
      return;
    }

    audioElement.volume = wasDucked ? 0 : BGM_BASE_VOLUME;
    void audioElement
      .play()
      .then(() => set({ isPlaying: true }))
      .catch(() => set({ isPlaying: false }));

    if (wasDucked) {
      fadeVolumeTo(BGM_BASE_VOLUME, 700);
    }
  },

  toggleMuted: () => {
    const { muted, ducked } = get();
    const soundOn = !muted && !ducked;
    get().setMuted(soundOn);
  },

  duck: () => {
    if (get().ducked) return;
    set({ ducked: true });
    if (!audioElement) return;

    resumeAfterDuck = !audioElement.paused && !audioElement.muted;
    fadeVolumeTo(0, 600, () => {
      if (!audioElement || !get().ducked) return;
      audioElement.pause();
      audioElement.volume = BGM_BASE_VOLUME;
    });
  },

  unduck: () => {
    if (!get().ducked) return;
    stopFade();
    set({ ducked: false });
    if (!audioElement) {
      resumeAfterDuck = false;
      return;
    }

    if (!get().muted && resumeAfterDuck) {
      audioElement.volume = 0;
      void audioElement
        .play()
        .then(() => set({ isPlaying: true }))
        .catch(() => set({ isPlaying: false }));
      fadeVolumeTo(BGM_BASE_VOLUME, 800);
    } else {
      audioElement.volume = BGM_BASE_VOLUME;
    }
    resumeAfterDuck = false;
  },

  setPlaying: (playing) => set({ isPlaying: playing }),
  setTime: (time) => set({ currentTime: Number.isFinite(time) ? time : 0 }),
  setDuration: (duration) =>
    set({ duration: Number.isFinite(duration) && duration > 0 ? duration : 0 }),
  setFailed: (failed) => set({ failed }),
  seek: (time) => {
    if (audioElement) {
      audioElement.currentTime = Math.max(0, time);
      set({ currentTime: Math.max(0, time) });
    }
  },
}));
