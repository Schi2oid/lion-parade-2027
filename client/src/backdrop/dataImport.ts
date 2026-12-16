import {
  ANIMATION_OPTIONS,
  AURA_OPTIONS,
  EXPRESSION_OPTIONS,
  HANDHELD_OPTIONS,
  HEADWEAR_OPTIONS,
  OUTFIT_OPTIONS,
} from '../config/avatarOptions';
import {
  AnimationId,
  AuraEffectId,
  AvatarConfig,
  ColorVariantId,
  ExpressionId,
  HandheldId,
  HeadwearId,
  OutfitId,
} from '../types/avatar';
import { BackdropUserItem } from './types';

const HEADWEAR_IDS = HEADWEAR_OPTIONS.map((o) => o.id);
const OUTFIT_IDS = OUTFIT_OPTIONS.map((o) => o.id);
const HANDHELD_IDS = HANDHELD_OPTIONS.map((o) => o.id);
const EXPRESSION_IDS = EXPRESSION_OPTIONS.map((o) => o.id);
const WALKING_ANIMATION_IDS: AnimationId[] = ANIMATION_OPTIONS.map((o) => o.id).filter(
  (id) => id !== 'Idle',
);
const AURA_IDS = AURA_OPTIONS.map((o) => o.id);

const VALID_HEADWEAR = new Set<string>([...HEADWEAR_IDS, 'hardhat']);
const VALID_OUTFIT = new Set<string>([...OUTFIT_IDS, 'hoodie']);
const VALID_HANDHELD = new Set<string>(HANDHELD_IDS);
const VALID_EXPRESSION = new Set<string>(EXPRESSION_IDS);
const VALID_ANIMATION = new Set<string>(ANIMATION_OPTIONS.map((o) => o.id));
const VALID_AURA = new Set<string>(AURA_IDS);

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pickFrom<T>(list: readonly T[], seed: number, shift: number): T {
  const idx = ((seed >>> shift) + seed * 3) % list.length;
  return list[Math.abs(idx) % list.length];
}

export function resolveParadeConfig(
  raw: Partial<AvatarConfig> | undefined,
  seedText: string,
): AvatarConfig {
  const seed = fnv1aHash(seedText || 'lion-2027');
  const headwear: HeadwearId =
    raw?.headwear && VALID_HEADWEAR.has(raw.headwear)
      ? raw.headwear
      : pickFrom(HEADWEAR_IDS, seed, 0);
  const outfit: OutfitId =
    raw?.outfit && VALID_OUTFIT.has(raw.outfit)
      ? raw.outfit
      : pickFrom(OUTFIT_IDS, seed, 4);
  const handheld: HandheldId =
    raw?.handheld && VALID_HANDHELD.has(raw.handheld)
      ? raw.handheld
      : pickFrom(HANDHELD_IDS, seed, 8);
  const expression: ExpressionId =
    raw?.expression && VALID_EXPRESSION.has(raw.expression)
      ? raw.expression
      : pickFrom(EXPRESSION_IDS, seed, 12);

  let animation: AnimationId =
    raw?.animation && VALID_ANIMATION.has(raw.animation)
      ? raw.animation
      : pickFrom(WALKING_ANIMATION_IDS, seed, 16);
  if (animation === 'Idle') {
    animation = 'Walk_Happy';
  }

  const aura_effect: AuraEffectId =
    raw?.aura_effect && VALID_AURA.has(raw.aura_effect)
      ? raw.aura_effect
      : pickFrom(AURA_IDS, seed, 20);

  const color_variant: ColorVariantId = raw?.color_variant ?? 'classic_gold';

  return {
    headwear,
    outfit,
    handheld,
    animation,
    expression,
    color_variant,
    aura_effect,
  };
}

function pickString(
  obj: Record<string, unknown>,
  keys: string[],
): string | null {
  for (const k of keys) {
    const val = obj[k];
    if (typeof val === 'string' && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

function normalizeRecord(
  rawInput: unknown,
  idx: number,
): BackdropUserItem | null {
  if (!rawInput || typeof rawInput !== 'object') return null;
  const obj = rawInput as Record<string, unknown>;

  const nickname =
    pickString(obj, ['nickname', 'name', 'user', 'author', 'displayName', '昵称']) ??
    `攻城狮 #${idx + 1}`;
  const blessing =
    pickString(obj, ['blessing', 'message', 'text', 'wish', 'content', '祝福语', '祝福']) ??
    '2027 新年快乐，所愿皆成，鸿运当头！';

  const id =
    pickString(obj, ['id', '_id']) ??
    `import-${idx + 1}-${fnv1aHash(`${nickname}:${blessing}`).toString(16)}`;

  const photoFilename = pickString(obj, ['photoFilename', 'photo_filename']);
  let avatarUrl = pickString(obj, [
    'avatarUrl',
    'avatar',
    'photoUrl',
    'photo_url',
    'photoDataUrl',
    'photo',
    'image',
    'headimg',
    '头像',
  ]);

  // 如果是相对文件名而非完整 URL/DataURL，仅保存为 photoFilename 供本地文件夹匹配
  let resolvedPhotoFilename = photoFilename;
  if (
    avatarUrl &&
    !avatarUrl.startsWith('data:') &&
    !avatarUrl.startsWith('blob:') &&
    !avatarUrl.startsWith('http://') &&
    !avatarUrl.startsWith('https://') &&
    !avatarUrl.startsWith('/')
  ) {
    if (!resolvedPhotoFilename) {
      resolvedPhotoFilename = avatarUrl;
    }
    avatarUrl = null;
  }

  const reviewStatus = pickString(obj, ['reviewStatus', 'photo_status', 'status']);
  const rawConfig =
    obj.config && typeof obj.config === 'object'
      ? (obj.config as Partial<AvatarConfig>)
      : {
          headwear: pickString(obj, ['headwear']) as HeadwearId | undefined,
          outfit: pickString(obj, ['outfit']) as OutfitId | undefined,
          handheld: pickString(obj, ['handheld']) as HandheldId | undefined,
          animation: pickString(obj, ['animation']) as AnimationId | undefined,
          expression: pickString(obj, ['expression']) as ExpressionId | undefined,
          aura_effect: pickString(obj, ['aura_effect', 'aura']) as AuraEffectId | undefined,
        };

  return {
    id,
    nickname,
    blessing,
    avatarUrl,
    photoFilename: resolvedPhotoFilename,
    reviewStatus,
    config: resolveParadeConfig(rawConfig, `${id}:${nickname}:${idx}`),
  };
}

function extractArrayFromJson(parsed: unknown): unknown[] {
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.items)) return obj.items;
    if (Array.isArray(obj.records)) return obj.records;
    if (Array.isArray(obj.data)) return obj.data;
    if (Array.isArray(obj.users)) return obj.users;
    if (Array.isArray(obj.list)) return obj.list;
    if (typeof obj.nickname === 'string' || typeof obj.blessing === 'string') {
      return [obj];
    }
  }
  return [];
}

export function parseJsonImport(text: string): BackdropUserItem[] {
  const cleaned = text.replace(/^\uFEFF/, '').trim();
  if (!cleaned) return [];
  const parsed = JSON.parse(cleaned) as unknown;
  const arr = extractArrayFromJson(parsed);
  const out: BackdropUserItem[] = [];
  arr.forEach((item, idx) => {
    const normalized = normalizeRecord(item, idx);
    if (normalized) out.push(normalized);
  });
  return out;
}

export async function parseMultipleSubmissionFiles(
  files: FileList | File[],
): Promise<BackdropUserItem[]> {
  const list = Array.from(files);
  const jsonFiles = list.filter((f) => f.name.toLowerCase().endsWith('.json'));
  const results: BackdropUserItem[] = [];
  for (const file of jsonFiles) {
    const text = await file.text();
    const items = parseJsonImport(text);
    results.push(...items);
  }
  return results;
}

function splitCsvRow(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

const CSV_HEADER_MAP: Record<string, string> = {
  id: 'id',
  nickname: 'nickname',
  name: 'nickname',
  user: 'nickname',
  昵称: 'nickname',
  姓名: 'nickname',
  blessing: 'blessing',
  message: 'blessing',
  wish: 'blessing',
  text: 'blessing',
  祝福语: 'blessing',
  祝福: 'blessing',
  avatar: 'avatarUrl',
  avatarurl: 'avatarUrl',
  photo: 'avatarUrl',
  photourl: 'avatarUrl',
  photofilename: 'photoFilename',
  头像: 'avatarUrl',
  照片: 'avatarUrl',
  headwear: 'headwear',
  头饰: 'headwear',
  outfit: 'outfit',
  服装: 'outfit',
  handheld: 'handheld',
  手持: 'handheld',
  animation: 'animation',
  动作: 'animation',
  expression: 'expression',
  表情: 'expression',
  aura: 'aura_effect',
  aura_effect: 'aura_effect',
  reviewstatus: 'reviewStatus',
};

export function parseCsvImport(text: string): BackdropUserItem[] {
  const cleaned = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').trim();
  if (!cleaned) return [];
  const lines = cleaned.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length < 2) return [];

  const headers = splitCsvRow(lines[0]).map((h) => {
    const key = h.toLowerCase().replace(/[\s_-]+/g, '');
    return CSV_HEADER_MAP[key] ?? CSV_HEADER_MAP[h.toLowerCase()] ?? h;
  });

  const out: BackdropUserItem[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const cells = splitCsvRow(lines[i]);
    const rowObj: Record<string, unknown> = {};
    headers.forEach((key, colIdx) => {
      if (cells[colIdx] !== undefined && cells[colIdx] !== '') {
        rowObj[key] = cells[colIdx];
      }
    });
    const normalized = normalizeRecord(rowObj, i - 1);
    if (normalized) out.push(normalized);
  }
  return out;
}

function stripExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return (dot > 0 ? name.slice(0, dot) : name).toLowerCase();
}

export function matchLocalAvatarFiles(
  users: BackdropUserItem[],
  files: FileList | File[],
): { users: BackdropUserItem[]; matchedCount: number; objectUrls: string[] } {
  const imageFiles = Array.from(files).filter((f) =>
    /\.(png|jpe?g|webp|gif|svg)$/i.test(f.name),
  );
  if (imageFiles.length === 0) {
    return { users, matchedCount: 0, objectUrls: [] };
  }

  const byExactName = new Map<string, File>();
  const byStem = new Map<string, File>();
  for (const file of imageFiles) {
    byExactName.set(file.name.toLowerCase(), file);
    byStem.set(stripExt(file.name), file);
  }

  let matchedCount = 0;
  const objectUrls: string[] = [];

  const nextUsers = users.map((u) => {
    const candidates = [
      u.photoFilename?.toLowerCase() ?? '',
      u.photoFilename ? stripExt(u.photoFilename) : '',
      u.id.toLowerCase(),
      u.nickname.toLowerCase(),
    ].filter(Boolean);

    let hit: File | undefined;
    for (const key of candidates) {
      hit = byExactName.get(key) ?? byStem.get(key);
      if (hit) break;
    }

    if (!hit) return u;
    const url = URL.createObjectURL(hit);
    objectUrls.push(url);
    matchedCount += 1;
    return { ...u, avatarUrl: url };
  });

  return { users: nextUsers, matchedCount, objectUrls };
}

function makeDemoAvatarSvg(
  emoji: string,
  bgA: string,
  bgB: string,
  ringColor: string,
): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <defs>
      <radialGradient id="g" cx="35%" cy="30%" r="75%">
        <stop offset="0%" stop-color="${bgA}"/>
        <stop offset="100%" stop-color="${bgB}"/>
      </radialGradient>
    </defs>
    <rect width="240" height="240" fill="url(#g)"/>
    <rect x="20" y="20" width="200" height="200" rx="34" fill="none" stroke="${ringColor}" stroke-width="5" stroke-opacity="0.48" stroke-dasharray="10 8"/>
    <circle cx="48" cy="54" r="7" fill="#fef3c7" fill-opacity="0.6"/>
    <circle cx="192" cy="64" r="5" fill="#fef3c7" fill-opacity="0.5"/>
    <circle cx="182" cy="186" r="6" fill="#fef3c7" fill-opacity="0.45"/>
    <text x="120" y="152" text-anchor="middle" font-size="110">${emoji}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_DEMO_USERS: BackdropUserItem[] = [
  {
    id: 'demo-01',
    nickname: '醒狮小队长',
    blessing: '醒狮贺岁，鸿运当头！',
    avatarUrl: makeDemoAvatarSvg('🦁', '#ff9f43', '#b91c1c', '#fde68a'),
    reviewStatus: 'approved',
    config: {
      headwear: 'lion_dance_hat',
      outfit: 'red_cape',
      handheld: 'lantern',
      animation: 'Walk_Bounce',
      expression: 'happy_squint',
      color_variant: 'classic_gold',
      aura_effect: 'firework_sparks',
    },
  },
  {
    id: 'demo-02',
    nickname: 'Schi2oid',
    blessing: '钟声一响，好运开张，祝心里的那个人考完就放飞，寒假想去哪就去哪！',
    avatarUrl: makeDemoAvatarSvg('🐥', '#fde047', '#d97706', '#fffbeb'),
    reviewStatus: 'approved',
    config: {
      headwear: 'little_duck',
      outfit: 'red_cape',
      handheld: 'lantern',
      animation: 'Skate_Cruise',
      expression: 'happy_squint',
      color_variant: 'classic_gold',
      aura_effect: 'golden_ring',
    },
  },
  {
    id: 'demo-03',
    nickname: '碎金的芒果追光者',
    blessing: '熬夜少一点，头发多一点！',
    avatarUrl: null,
    reviewStatus: 'approved',
    config: {
      headwear: 'headphones',
      outfit: 'plaid_shirt',
      handheld: 'coffee',
      animation: 'Cloud_Surf',
      expression: 'bliss_smile',
      color_variant: 'classic_gold',
      aura_effect: 'code_matrix',
    },
  },
  {
    id: 'demo-04',
    nickname: '星火编译官',
    blessing: '祝信科小伙伴代码零 Bug、大作业一遍 AC、绩点一路飙升！',
    avatarUrl: makeDemoAvatarSvg('🎆', '#fb7185', '#7f1d1d', '#fde047'),
    reviewStatus: 'approved',
    config: {
      headwear: 'tiger_hat',
      outfit: 'red_scarf',
      handheld: 'sparkler',
      animation: 'Walk_Swagger',
      expression: 'starry_eyed',
      color_variant: 'classic_gold',
      aura_effect: 'firework_sparks',
    },
  },
  {
    id: 'demo-05',
    nickname: '未名湖畔小锦鲤',
    blessing: '抽奖必出金，选课全抢到！',
    avatarUrl: makeDemoAvatarSvg('🎏', '#f97316', '#9a3412', '#fef08a'),
    reviewStatus: 'approved',
    config: {
      headwear: 'grad_cap',
      outfit: 'bowtie',
      handheld: 'folding_fan',
      animation: 'Broom_Fly',
      expression: 'cool_shades',
      color_variant: 'classic_gold',
      aura_effect: 'golden_ring',
    },
  },
  {
    id: 'demo-06',
    nickname: '糖葫芦大王',
    blessing: '岁末晚宴高朋满座，吃遍食堂窗口永不长肉，2027 新年甜甜美美！',
    avatarUrl: null,
    reviewStatus: 'approved',
    config: {
      headwear: 'beret',
      outfit: 'cloud_poncho',
      handheld: 'candy_jar',
      animation: 'Dance_Groove',
      expression: 'wink_playful',
      color_variant: 'classic_gold',
      aura_effect: 'snow_halo',
    },
  },
  {
    id: 'demo-07',
    nickname: 'CSAPP 护法狮',
    blessing: '深入理解计算机系统，祝大家期末门门高分，保研考研全上岸！',
    avatarUrl: makeDemoAvatarSvg('📘', '#38bdf8', '#1e3a8a', '#bae6fd'),
    reviewStatus: 'approved',
    config: {
      headwear: 'sprout',
      outfit: 'street_bomber',
      handheld: 'csapp_book',
      animation: 'Walk_Happy',
      expression: 'surprised_o',
      color_variant: 'classic_gold',
      aura_effect: 'cyber_pulse',
    },
  },
  {
    id: 'demo-08',
    nickname: '星海漫步者',
    blessing: '少年意气，绝不凋落！',
    avatarUrl: null,
    reviewStatus: 'approved',
    config: {
      headwear: 'ram_horns',
      outfit: 'backpack',
      handheld: 'keyboard',
      animation: 'Skate_Cruise',
      expression: 'starry_eyed',
      color_variant: 'classic_gold',
      aura_effect: 'cyber_pulse',
    },
  },
  {
    id: 'demo-09',
    nickname: '瑞雪贺岁官',
    blessing: '遥寄春信，亲启华章，祝家人平安喜乐、健康顺遂、万事胜意！',
    avatarUrl: makeDemoAvatarSvg('🏮', '#ef4444', '#881337', '#fde68a'),
    reviewStatus: 'approved',
    config: {
      headwear: 'tiger_hat',
      outfit: 'lamb_coat',
      handheld: 'lantern',
      animation: 'Walk_Bounce',
      expression: 'bliss_smile',
      color_variant: 'classic_gold',
      aura_effect: 'golden_ring',
    },
  },
  {
    id: 'demo-10',
    nickname: '极光拿铁猫',
    blessing: '早八不迟到，起床不困难！',
    avatarUrl: makeDemoAvatarSvg('☕', '#fbbf24', '#92400e', '#fef3c7'),
    reviewStatus: 'approved',
    config: {
      headwear: 'beret',
      outfit: 'plaid_shirt',
      handheld: 'coffee',
      animation: 'Walk_Happy',
      expression: 'wink_playful',
      color_variant: 'classic_gold',
      aura_effect: 'snow_halo',
    },
  },
  {
    id: 'demo-11',
    nickname: '鼓点节奏师',
    blessing: '迎着醒狮鼓点开场，2027 一起热闹炸场、闪闪发光！',
    avatarUrl: null,
    reviewStatus: 'approved',
    config: {
      headwear: 'lion_dance_hat',
      outfit: 'street_bomber',
      handheld: 'keyboard',
      animation: 'Dance_Groove',
      expression: 'cool_shades',
      color_variant: 'classic_gold',
      aura_effect: 'firework_sparks',
    },
  },
  {
    id: 'demo-12',
    nickname: '青云折扇客',
    blessing: '径行直遂，青云万里！祝信科所有同学论文登刊、竞赛拿奖！',
    avatarUrl: makeDemoAvatarSvg('🪭', '#c084fc', '#581c87', '#f5d0fe'),
    reviewStatus: 'approved',
    config: {
      headwear: 'grad_cap',
      outfit: 'red_scarf',
      handheld: 'folding_fan',
      animation: 'Cloud_Surf',
      expression: 'happy_squint',
      color_variant: 'classic_gold',
      aura_effect: 'golden_ring',
    },
  },
  {
    id: 'demo-13',
    nickname: '元气向阳苗',
    blessing: '万物向新，轻装出发！2027 的每一步都踩在好运点上！',
    avatarUrl: null,
    reviewStatus: 'approved',
    config: {
      headwear: 'sprout',
      outfit: 'cloud_poncho',
      handheld: 'sparkler',
      animation: 'Walk_Bounce',
      expression: 'starry_eyed',
      color_variant: 'classic_gold',
      aura_effect: 'code_matrix',
    },
  },
  {
    id: 'demo-14',
    nickname: '星夜魔法师',
    blessing: '骑着扫帚来送福啦～ 祝大家所求皆如愿，所行皆坦途！',
    avatarUrl: makeDemoAvatarSvg('✨', '#f472b6', '#831843', '#fbcfe8'),
    reviewStatus: 'approved',
    config: {
      headwear: 'little_duck',
      outfit: 'bowtie',
      handheld: 'laptop',
      animation: 'Broom_Fly',
      expression: 'bliss_smile',
      color_variant: 'classic_gold',
      aura_effect: 'cyber_pulse',
    },
  },
  {
    id: 'demo-15',
    nickname: '暖冬小羊咩',
    blessing: '和好朋友一起把大学过成青春电影，永远和睦永远热忱！',
    avatarUrl: null,
    reviewStatus: 'approved',
    config: {
      headwear: 'ram_horns',
      outfit: 'lamb_coat',
      handheld: 'candy_jar',
      animation: 'Walk_Swagger',
      expression: 'wink_playful',
      color_variant: 'classic_gold',
      aura_effect: 'snow_halo',
    },
  },
  {
    id: 'demo-16',
    nickname: '红红火火过大年',
    blessing: '醒狮起舞贺新岁，愿晚会圆满成功，大家欢欢喜喜迎新春！',
    avatarUrl: makeDemoAvatarSvg('🧧', '#dc2626', '#7f1d1d', '#fde047'),
    reviewStatus: 'approved',
    config: {
      headwear: 'lion_dance_hat',
      outfit: 'red_cape',
      handheld: 'sparkler',
      animation: 'Walk_Happy',
      expression: 'happy_squint',
      color_variant: 'classic_gold',
      aura_effect: 'firework_sparks',
    },
  },
];

export const SAMPLE_TEMPLATE_JSON = JSON.stringify(
  [
    {
      id: 'user-001',
      nickname: '张三',
      blessing: '2027 新年快乐！祝大家学业顺遂、万事胜意！',
      avatarUrl: '',
      photoFilename: 'zhangsan.jpg',
      config: {
        headwear: 'lion_dance_hat',
        outfit: 'red_cape',
        handheld: 'lantern',
        animation: 'Walk_Bounce',
        expression: 'happy_squint',
        aura_effect: 'firework_sparks',
      },
    },
    {
      id: 'user-002',
      nickname: '李四',
      blessing: '代码零 Bug，抽奖必中，寒假旅途愉快！',
      avatarUrl: '',
      photoFilename: 'lisi.png',
    },
  ],
  null,
  2,
);
