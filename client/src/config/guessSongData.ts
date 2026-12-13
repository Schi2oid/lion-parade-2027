/**
 * 线上猜歌题库（2027 攻城狮大游行 · 新年晚会预热）
 *
 * 四大玩法与现场游戏对应，音频全部取自晚会音乐素材包：
 *   01 听音识曲  —— 环节一「前奏 / 唱段」
 *   02 百变歌声  —— 环节一「AI 变音」
 *   05 逆向旋律  —— 环节三 Part 2「15 秒倒放」
 *   06 循迹寻歌  —— 环节三 Part 3「15 秒伴奏 + 递进关键词」
 *
 * 现场第二环节「词曲错位」依赖演员现场演唱、第三环节 Part 1「只字寻音」
 * 依赖主持人逐级播放，二者保留在线下舞台，不进入线上题库。
 *
 * 音频由 scripts/buildGuessAudio.py 生成到 client/public/audio/guess/，
 * 题库与音频的对应关系见该脚本的 BANK 表。
 */

export type SongModeId = 'hear' | 'voice' | 'reverse' | 'clue';

export interface SongModeMeta {
  id: SongModeId;
  /** 玩法编号，与现场环节编号保持一致（01 / 02 / 05 / 06） */
  no: string;
  name: string;
  /** 一句话玩法，卡片副标题 */
  tagline: string;
  /** 详细规则，题目区展示 */
  rule: string;
  /** 难度标签 */
  level: string;
  /** 主题色（十六进制） */
  accent: string;
}

export interface SongTitleTier {
  minCorrect: number;
  badge: string;
  title: string;
  accent: string;
}

/** 猜出 3 道即可拿到最难称号 */
export const HARDEST_TITLE_MIN_CORRECT = 3;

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
    minCorrect: HARDEST_TITLE_MIN_CORRECT,
    badge: '3 道达成',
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

export const GUESS_SONG_MODES: SongModeMeta[] = [
  {
    id: 'hear',
    no: '01',
    name: '听音识曲',
    tagline: '前奏一响，DNA 动了',
    rule:
      '播放歌曲的前奏或最具辨识度的片段，请根据旋律猜出歌曲名称。同一段可以反复播放，想清楚再作答。',
    level: '热身',
    accent: '#fbbf24',
  },
  {
    id: 'voice',
    no: '02',
    name: '百变歌声',
    tagline: '人声变了，旋律没变',
    rule:
      '歌曲人声经过 AI 变音处理，音色变得陌生，但旋律与节奏基本保留。请透过陌生的声音，找出那首熟悉的歌。',
    level: '进阶',
    accent: '#f472b6',
  },
  {
    id: 'reverse',
    no: '05',
    name: '逆向旋律',
    tagline: '倒着放，你还认得吗',
    rule:
      '歌曲片段将以倒放形式呈现，人声与伴奏一起被逆转。当熟悉的旋律被倒转，请凭轮廓猜出它原本的模样。',
    level: '挑战',
    accent: '#38bdf8',
  },
  {
    id: 'clue',
    no: '06',
    name: '循迹寻歌',
    tagline: '先听伴奏，再看线索',
    rule:
      '先播放 15 秒伴奏，关键词会逐条给出（主题、背景、歌手或歌词意象）。实在想不起来，可以听原曲片段进入第二阶段；两个阶段答对都算过关。',
    level: '挑战',
    accent: '#fb923c',
  },
];

export function getSongModeMeta(id: SongModeId): SongModeMeta {
  return GUESS_SONG_MODES.find((mode) => mode.id === id) ?? GUESS_SONG_MODES[0];
}

interface SongQuestionBase {
  id: string;
  mode: SongModeId;
  /** 标准答案，用于展示 */
  answer: string;
  artist: string;
  /** 判定用答案集合（已包含标准答案的常见写法） */
  acceptedAnswers: string[];
  /** 答对后的一句补充说明 */
  revealNote?: string;
}

/** 01 / 02 / 05：单段音频。 */
export interface SingleClipQuestion extends SongQuestionBase {
  mode: 'hear' | 'voice' | 'reverse';
  audioUrl: string;
  /** 音频类型标签，如「前奏片段」 */
  clipLabel: string;
}

/** 06：15 秒伴奏 + 递进关键词 + 原曲片段。 */
export interface ClueQuestion extends SongQuestionBase {
  mode: 'clue';
  accompanimentUrl: string;
  originalUrl: string;
  keywords: string[];
}

export type SongQuestion = SingleClipQuestion | ClueQuestion;

const AUDIO_BASE = '/audio/guess';

export const GUESS_SONG_QUESTIONS: SongQuestion[] = [
  // ------------------------------------------------------------ 01 听音识曲
  {
    id: 'hear-01',
    mode: 'hear',
    answer: '说爱你',
    artist: '蔡依林',
    acceptedAnswers: ['说爱你'],
    audioUrl: `${AUDIO_BASE}/hear-01.mp3`,
    clipLabel: '前奏片段',
    revealNote: '2003 年的前奏一响，全场自动接上「说爱你」。',
  },
  {
    id: 'hear-02',
    mode: 'hear',
    answer: '下雨天',
    artist: '南拳妈妈',
    acceptedAnswers: ['下雨天'],
    audioUrl: `${AUDIO_BASE}/hear-02.mp3`,
    clipLabel: '前奏片段',
    revealNote: '南拳妈妈的《下雨天》，前奏一响就是青春的味道。',
  },
  {
    id: 'hear-03',
    mode: 'hear',
    answer: '浪费',
    artist: '林宥嘉',
    acceptedAnswers: ['浪费'],
    audioUrl: `${AUDIO_BASE}/hear-03.mp3`,
    clipLabel: '前奏片段',
    revealNote: '林宥嘉式的隐忍，前奏一起就知道要心碎了。',
  },
  {
    id: 'hear-04',
    mode: 'hear',
    answer: 'Havana',
    artist: 'Camila Cabello',
    acceptedAnswers: ['havana', '哈瓦那'],
    audioUrl: `${AUDIO_BASE}/hear-04.mp3`,
    clipLabel: '前奏片段',
    revealNote: '拉丁钢琴前奏，Havana ooh na na。',
  },
  {
    id: 'hear-05',
    mode: 'hear',
    answer: '指纹',
    artist: '杜宣达',
    acceptedAnswers: ['指纹'],
    audioUrl: `${AUDIO_BASE}/hear-05.mp3`,
    clipLabel: '前奏片段',
    revealNote: '旋律一出来就有人小声跟唱的那首指纹。',
  },
  {
    id: 'hear-06',
    mode: 'hear',
    answer: '野子',
    artist: '苏运莹',
    acceptedAnswers: ['野子'],
    audioUrl: `${AUDIO_BASE}/hear-06.mp3`,
    clipLabel: '副歌片段',
    revealNote: '「吹啊吹啊我的骄傲放纵」，副歌比前奏更好认。',
  },

  // ------------------------------------------------------------ 02 百变歌声
  {
    id: 'voice-01',
    mode: 'voice',
    answer: '想你时风起',
    artist: '单依纯',
    acceptedAnswers: ['想你时风起'],
    audioUrl: `${AUDIO_BASE}/voice-01.mp3`,
    clipLabel: 'AI 变音片段',
    revealNote: '音色被 AI 换了一副嗓子，高音位置还是那股情绪。',
  },
  {
    id: 'voice-02',
    mode: 'voice',
    answer: '旅行中忘记',
    artist: '袁娅维',
    acceptedAnswers: ['旅行中忘记'],
    audioUrl: `${AUDIO_BASE}/voice-02.mp3`,
    clipLabel: 'AI 变音片段',
    revealNote: 'R&B 的转音被 AI 保留了下来，反而成了线索。',
  },
  {
    id: 'voice-03',
    mode: 'voice',
    answer: '我用什么把你留住',
    artist: '福禄寿 FloruitShow',
    acceptedAnswers: ['我用什么把你留住'],
    audioUrl: `${AUDIO_BASE}/voice-03.mp3`,
    clipLabel: 'AI 变音片段',
    revealNote: '副歌的层层堆叠，AI 也藏不住的辨识度。',
  },
  {
    id: 'voice-04',
    mode: 'voice',
    answer: 'Beauty And A Beat',
    artist: 'Justin Bieber / Nicki Minaj',
    acceptedAnswers: ['beauty and a beat', 'beauty & a beat'],
    audioUrl: `${AUDIO_BASE}/voice-04.mp3`,
    clipLabel: 'AI 变音片段',
    revealNote: '2012 年的舞曲节拍，换个音色照样跳起来。',
  },
  {
    id: 'voice-05',
    mode: 'voice',
    answer: "If I Ain't Got You",
    artist: 'Alicia Keys',
    acceptedAnswers: ["if i ain't got you", 'if i aint got you', 'if i aint got u'],
    audioUrl: `${AUDIO_BASE}/voice-05.mp3`,
    clipLabel: 'AI 变音片段',
    revealNote: '灵魂乐转音藏在 AI 音色底下，仔细听还能抓到。',
  },

  // ------------------------------------------------------------ 05 逆向旋律
  {
    id: 'reverse-01',
    mode: 'reverse',
    answer: '童话',
    artist: '光良',
    acceptedAnswers: ['童话'],
    audioUrl: `${AUDIO_BASE}/reverse-01.mp3`,
    clipLabel: '倒放片段',
    revealNote: '「童话里都是骗人的」，倒过来也一样苦涩。',
  },
  {
    id: 'reverse-02',
    mode: 'reverse',
    answer: '突然好想你',
    artist: '五月天',
    acceptedAnswers: ['突然好想你'],
    audioUrl: `${AUDIO_BASE}/reverse-02.mp3`,
    clipLabel: '倒放片段',
    revealNote: '五月天《突然好想你》，倒放之后反而更像回忆。',
  },
  {
    id: 'reverse-03',
    mode: 'reverse',
    answer: '天外来物',
    artist: '薛之谦',
    acceptedAnswers: ['天外来物'],
    audioUrl: `${AUDIO_BASE}/reverse-03.mp3`,
    clipLabel: '倒放片段',
    revealNote: '薛之谦《天外来物》，旋律倒着走也藏不住。',
  },
  {
    id: 'reverse-04',
    mode: 'reverse',
    answer: '雪落下的声音',
    artist: '陆虎',
    acceptedAnswers: ['雪落下的声音'],
    audioUrl: `${AUDIO_BASE}/reverse-04.mp3`,
    clipLabel: '倒放片段',
    revealNote: '《雪落下的声音》倒放，像雪从地上飞回天空。',
  },
  {
    id: 'reverse-05',
    mode: 'reverse',
    answer: 'Poker Face',
    artist: 'Lady Gaga',
    acceptedAnswers: ['poker face', 'pokerface'],
    audioUrl: `${AUDIO_BASE}/reverse-05.mp3`,
    clipLabel: '倒放片段',
    revealNote: 'Lady Gaga《Poker Face》，节奏倒着打还是那个劲儿。',
  },
  {
    id: 'reverse-06',
    mode: 'reverse',
    answer: '你是我的风景',
    artist: '何洁',
    acceptedAnswers: ['你是我的风景'],
    audioUrl: `${AUDIO_BASE}/reverse-06.mp3`,
    clipLabel: '倒放片段',
    revealNote: '何洁《你是我的风景》，倒带之后风景依旧。',
  },

  // ------------------------------------------------------------ 06 循迹寻歌
  {
    id: 'clue-01',
    mode: 'clue',
    answer: '爱笑的眼睛',
    artist: '徐若瑄',
    acceptedAnswers: ['爱笑的眼睛'],
    accompanimentUrl: `${AUDIO_BASE}/clue-01-acc.mp3`,
    originalUrl: `${AUDIO_BASE}/clue-01-full.mp3`,
    keywords: [
      '失恋后的释然',
      '藏不住秘密的镜子',
      '林俊杰作曲、徐若瑄原唱',
    ],
    revealNote: '《爱笑的眼睛》，林俊杰作曲、徐若瑄原唱。',
  },
  {
    id: 'clue-02',
    mode: 'clue',
    answer: '想你的365天',
    artist: '李玟',
    acceptedAnswers: ['想你的365天', '想你的三百六十五天'],
    accompanimentUrl: `${AUDIO_BASE}/clue-02-acc.mp3`,
    originalUrl: `${AUDIO_BASE}/clue-02-full.mp3`,
    keywords: [
      '久别后的思念',
      '四季和明信片',
      '《宝莲灯》里的李玟',
    ],
    revealNote: '《想你的365天》，动画电影《宝莲灯》的插曲。',
  },
  {
    id: 'clue-03',
    mode: 'clue',
    answer: 'Hello',
    artist: 'Adele',
    acceptedAnswers: ['hello'],
    accompanimentUrl: `${AUDIO_BASE}/clue-03-acc.mp3`,
    originalUrl: `${AUDIO_BASE}/clue-03-full.mp3`,
    keywords: [
      '多年后的歉意',
      '一通又一通电话',
      'Adele《25》',
    ],
    revealNote: 'Adele《Hello》，收录于 2015 年专辑《25》。',
  },
  {
    id: 'clue-04',
    mode: 'clue',
    answer: '巴拉莱卡（The Rod）',
    artist: '门尼',
    acceptedAnswers: ['巴拉莱卡', 'the rod', '巴拉莱卡 the rod', '巴拉莱卡（the rod）'],
    accompanimentUrl: `${AUDIO_BASE}/clue-04-acc.mp3`,
    originalUrl: `${AUDIO_BASE}/clue-04-full.mp3`,
    keywords: [
      '童年的阴影',
      '风雪和壁炉',
      '俄罗斯三角拨弦琴',
    ],
    revealNote: '门尼《巴拉莱卡（The Rod）》，名字来自俄罗斯三角拨弦琴。',
  },
];

export const SONG_BANK_SIZE = GUESS_SONG_QUESTIONS.length;

export function getQuestionsByMode(mode: SongModeId): SongQuestion[] {
  return GUESS_SONG_QUESTIONS.filter((question) => question.mode === mode);
}

export function getQuestionById(id: string): SongQuestion | undefined {
  return GUESS_SONG_QUESTIONS.find((question) => question.id === id);
}

const PUNCTUATION_RE =
  /[\s《》〈〉「」『』“”‘’"'()（）【】[\].,!?，。！？、·:：;；\-_&+~～]/g;

/** 全角转半角，便于比较英文歌名 */
function toHalfWidth(input: string): string {
  return input
    .replace(/[\uFF01-\uFF5E]/g, (char) =>
      String.fromCharCode(char.charCodeAt(0) - 0xfee0),
    )
    .replace(/\u3000/g, ' ');
}

export function normalizeSongAnswer(raw: string): string {
  return toHalfWidth(raw)
    .toLowerCase()
    .replace(PUNCTUATION_RE, '');
}

export function checkSongAnswer(
  question: Pick<SongQuestion, 'acceptedAnswers'>,
  userInput: string,
): boolean {
  const normalizedInput = normalizeSongAnswer(userInput);
  if (!normalizedInput) return false;
  return question.acceptedAnswers.some(
    (candidate) => normalizeSongAnswer(candidate) === normalizedInput,
  );
}
