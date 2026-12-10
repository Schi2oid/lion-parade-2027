export interface SongQuestion {
  id: string;
  modeTag: string;
  modeColor: string;
  rule: string;
  answer: string;
  acceptedAnswers: string[];
  /**
   * 音频文件路径（暂留空占位；后续将音频放入 client/public/audio/ 后填入如 '/audio/song-1.mp3'）
   */
  audioUrl: string;
  /** 音频文件为空占位时的演示时长（秒） */
  placeholderDuration: number;
}

export interface SongTitleTier {
  minCorrect: number;
  badge: string;
  title: string;
  accent: string;
}

export const SONG_TITLE_TIERS: SongTitleTier[] = [
  {
    minCorrect: 0,
    badge: '热身中',
    title: '听歌热身中',
    accent: '#94a3b8',
  },
  {
    minCorrect: 1,
    badge: '1 道达成',
    title: '新春听歌萌狮',
    accent: '#fbbf24',
  },
  {
    minCorrect: 2,
    badge: '2 道达成',
    title: '跨年金曲雷达',
    accent: '#fb7185',
  },
  {
    minCorrect: 3,
    badge: '3+ 道达成',
    title: '2027 殿堂中华小曲库',
    accent: '#fde047',
  },
];

export const UNLOCKABLE_TITLE_TIERS = SONG_TITLE_TIERS.filter(
  (tier) => tier.minCorrect > 0,
);

export function getSongTitleInfo(correctCount: number): SongTitleTier {
  let matched = SONG_TITLE_TIERS[0];
  for (const tier of SONG_TITLE_TIERS) {
    if (correctCount >= tier.minCorrect) {
      matched = tier;
    }
  }
  return matched;
}

export const GUESS_SONG_QUESTIONS: SongQuestion[] = [
  {
    id: 'song-1',
    modeTag: '全曲倒放',
    modeColor: '#fb7185',
    rule: '本段为全曲倒放处理，人声与伴奏均逆向播放，请凭旋律轮廓猜出原曲歌名。（答案：难忘今宵）',
    answer: '难忘今宵',
    acceptedAnswers: ['难忘今宵'],
    audioUrl: '',
    placeholderDuration: 18,
  },
  {
    id: 'song-2',
    modeTag: 'AI 戏腔翻唱',
    modeColor: '#f59e0b',
    rule: '本段由 AI 重制为「国风戏腔 + 唢呐伴奏」版本，请结合咬字与主旋律猜出原曲歌名。（答案：恭喜发财）',
    answer: '恭喜发财',
    acceptedAnswers: ['恭喜发财'],
    audioUrl: '',
    placeholderDuration: 16,
  },
  {
    id: 'song-3',
    modeTag: 'AI 8-bit 像素风',
    modeColor: '#22d3ee',
    rule: '本段由 AI 重编为复古 8-bit 电子芯片音效纯音乐，请根据主音轨旋律猜出原曲歌名。（答案：好运来）',
    answer: '好运来',
    acceptedAnswers: ['好运来'],
    audioUrl: '',
    placeholderDuration: 15,
  },
  {
    id: 'song-4',
    modeTag: '2倍速魔性加速',
    modeColor: '#a855f7',
    rule: '本段音频经过 2.0 倍速加速并略微升调，请从飞快节拍中猜出原曲歌名。（答案：春节序曲）',
    answer: '春节序曲',
    acceptedAnswers: ['春节序曲'],
    audioUrl: '',
    placeholderDuration: 14,
  },
  {
    id: 'song-5',
    modeTag: 'AI 交响纯伴奏',
    modeColor: '#34d399',
    rule: 'AI 剥离了人声，仅保留重编配的弦乐与古筝交响伴奏，请从配乐中猜出歌名。（答案：青花瓷）',
    answer: '青花瓷',
    acceptedAnswers: ['青花瓷'],
    audioUrl: '',
    placeholderDuration: 20,
  },
  {
    id: 'song-6',
    modeTag: 'AI 方言播音腔',
    modeColor: '#fb923c',
    rule: 'AI 将歌词转为带节奏的方言播音腔朗诵并叠加鼓点，请根据词意猜出原曲歌名。（答案：稻香）',
    answer: '稻香',
    acceptedAnswers: ['稻香'],
    audioUrl: '',
    placeholderDuration: 17,
  },
];

const PUNCTUATION_RE = /[\s《》〈〉「」『』""''()（）【】[\].,!?，。！？、·:：;；\-_]/g;

export function normalizeSongAnswer(raw: string): string {
  return raw.trim().toLowerCase().replace(PUNCTUATION_RE, '');
}

export function checkSongAnswer(
  question: SongQuestion,
  userInput: string,
): boolean {
  const normalizedInput = normalizeSongAnswer(userInput);
  if (!normalizedInput) return false;
  return question.acceptedAnswers.some(
    (candidate) => normalizeSongAnswer(candidate) === normalizedInput,
  );
}
