import { create } from 'zustand';

export const BGM_TRACK_SRC = '/audio/xixiyang.mp3';

let audioElement: HTMLAudioElement | null = null;

interface MusicPlayerState {
  muted: boolean;
  isPlaying: boolean;
  failed: boolean;
  currentTime: number;
  duration: number;
  attach: (element: HTMLAudioElement) => void;
  detach: () => void;
  setMuted: (muted: boolean) => void;
  toggleMuted: () => void;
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
  currentTime: 0,
  duration: 0,

  attach: (element) => {
    audioElement = element;
    element.loop = true;
    element.volume = 0.55;
    element.muted = get().muted;

    // 浏览器允许静音自动播放；默认静音开始，用户点喇叭即可听到声音
    void element
      .play()
      .then(() => set({ isPlaying: true, failed: false }))
      .catch(() => set({ isPlaying: false }));
  },

  detach: () => {
    if (audioElement) {
      audioElement.pause();
    }
    audioElement = null;
    set({ isPlaying: false, muted: true });
  },

  setMuted: (nextMuted) => {
    set({ muted: nextMuted, failed: false });
    if (!audioElement) return;

    audioElement.muted = nextMuted;
    if (!nextMuted) {
      void audioElement
        .play()
        .then(() => set({ isPlaying: true }))
        .catch(() => set({ isPlaying: false }));
    }
  },

  toggleMuted: () => {
    get().setMuted(!get().muted);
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
