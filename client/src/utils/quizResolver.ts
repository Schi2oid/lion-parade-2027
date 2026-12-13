import {
  AURA_OPTIONS,
  BLESSING_TARGETS,
  BLESSING_TIMES,
  BLESSING_WISH_THEMES,
  BlessingPick,
  QUIZ_QUESTIONS,
} from '../config/avatarOptions';
import {
  AnimationId,
  AvatarConfig,
  ExpressionId,
  HandheldId,
  HeadwearId,
  OutfitId,
} from '../types/avatar';

export interface QuizResolutionResult {
  config: AvatarConfig;
  traits: string[];
  fortuneTag: string;
  nickname: string;
  blessingPick: BlessingPick;
}

const FORTUNE_TAGS = [
  '鸿运满格',
  '福气加倍',
  '万事顺意',
  '岁岁欢喜',
  '喜乐常伴',
  '星光护体',
  '金光锦鲤',
  '步步生花',
];

const Q1_OUTFIT_POOLS: Record<string, OutfitId[]> = {
  q1_fire: ['red_cape', 'red_scarf'],
  q1_street: ['street_bomber', 'plaid_shirt'],
  q1_snow: ['cloud_poncho', 'lamb_coat'],
  q1_cyber: ['backpack', 'bowtie'],
};

const Q2_HEADWEAR_POOLS: Record<string, HeadwearId[]> = {
  q2_spark: ['little_duck', 'headphones'],
  q2_luck: ['tiger_hat', 'lion_dance_hat'],
  q2_wish: ['grad_cap', 'beret'],
  q2_fresh: ['sprout', 'ram_horns'],
};

const Q3_STYLE_POOLS: Record<
  string,
  {
    handheld: HandheldId[];
    animation: AnimationId[];
    expression: ExpressionId[];
  }
> = {
  q3_lantern: {
    handheld: ['lantern', 'folding_fan'],
    animation: ['Skate_Cruise', 'Walk_Swagger'],
    expression: ['cool_shades', 'happy_squint'],
  },
  q3_firework: {
    handheld: ['sparkler', 'candy_jar'],
    animation: ['Broom_Fly', 'Walk_Bounce'],
    expression: ['starry_eyed', 'surprised_o'],
  },
  q3_star: {
    handheld: ['coffee', 'csapp_book'],
    animation: ['Cloud_Surf', 'Walk_Happy'],
    expression: ['bliss_smile', 'happy_squint'],
  },
  q3_party: {
    handheld: ['keyboard', 'laptop'],
    animation: ['Dance_Groove', 'Walk_Bounce'],
    expression: ['wink_playful', 'surprised_o'],
  },
};

const Q2_BLESSING_THEME_POOLS: [number, number][] = [
  [5, 4], // q2_spark -> 未来可期 / 吃喝玩乐
  [0, 4], // q2_luck -> 好运 / 吃喝玩乐
  [1, 5], // q2_wish -> 学业 / 未来可期
  [2, 3], // q2_fresh -> 健康作息 / 爱情友情
];

function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

function mixSeed(base: number, picks: [number, number, number], salt: number): number {
  let h = base ^ (salt * 0x9e3779b9);
  h = Math.imul(h ^ (picks[0] + 11), 0x85ebca6b);
  h = Math.imul(h ^ (picks[1] + 29), 0xc2b2ae35);
  h = Math.imul(h ^ (picks[2] + 47), 0x27d4eb2f);
  h ^= h >>> 15;
  return h >>> 0;
}

/**
 * 根据答题情况与用户昵称联合推导：
 * 1) 唯一且确定的新年攻城狮装扮组合（body/mane 严格锁定 classic_gold）
 * 2) 专属新年三段式祝福组合
 * 3) 气运签与性格关键词
 */
export function resolveQuizAndNickname(
  picks: [number, number, number],
  rawNickname: string,
): QuizResolutionResult {
  const cleanNickname = rawNickname.trim() || '新年攻城狮';
  const c1 = QUIZ_QUESTIONS[0].choices[picks[0]] ?? QUIZ_QUESTIONS[0].choices[0];
  const c2 = QUIZ_QUESTIONS[1].choices[picks[1]] ?? QUIZ_QUESTIONS[1].choices[0];
  const c3 = QUIZ_QUESTIONS[2].choices[picks[2]] ?? QUIZ_QUESTIONS[2].choices[0];

  const nickHash = fnv1a32(cleanNickname);
  const comboHash = mixSeed(nickHash, picks, 1);
  const wishHash = mixSeed(nickHash, picks, 7);

  const outfitPool = Q1_OUTFIT_POOLS[c1.id] ?? [c1.mapping.outfit, c1.mapping.outfit];
  const headwearPool = Q2_HEADWEAR_POOLS[c2.id] ?? [
    c2.mapping.headwear,
    c2.mapping.headwear,
  ];
  const stylePool = Q3_STYLE_POOLS[c3.id] ?? {
    handheld: [c3.mapping.handheld, c3.mapping.handheld] as [HandheldId, HandheldId],
    animation: [c3.mapping.animation, c3.mapping.animation] as [
      AnimationId,
      AnimationId,
    ],
    expression: [c3.mapping.expression, c3.mapping.expression] as [
      ExpressionId,
      ExpressionId,
    ],
  };

  const outfit = outfitPool[(nickHash >>> 1) % outfitPool.length];
  const headwear = headwearPool[(nickHash >>> 4) % headwearPool.length];
  const handheld = stylePool.handheld[(comboHash >>> 2) % stylePool.handheld.length];
  const animation = stylePool.animation[(comboHash >>> 5) % stylePool.animation.length];
  const expression = stylePool.expression[(comboHash >>> 9) % stylePool.expression.length];
  const auraEffect = AURA_OPTIONS[(comboHash >>> 7) % AURA_OPTIONS.length].id;

  const themePool = Q2_BLESSING_THEME_POOLS[picks[1]] ?? Q2_BLESSING_THEME_POOLS[0];
  const themeMix = (nickHash ^ Math.imul(picks[2] + 3, 2654435761)) >>> 0;
  const theme = themePool[themeMix & 1];
  const themeWishes = BLESSING_WISH_THEMES[theme]?.wishes ?? BLESSING_WISH_THEMES[0].wishes;
  const wish = ((themeMix >>> 4) + (wishHash >>> 11)) % themeWishes.length;
  const time = ((comboHash >>> 13) + picks[0] * 3) % BLESSING_TIMES.length;
  const target = ((wishHash >>> 17) + picks[1] * 2 + picks[2]) % BLESSING_TARGETS.length;

  const fortuneTag = FORTUNE_TAGS[(comboHash >>> 19) % FORTUNE_TAGS.length];

  return {
    config: {
      outfit,
      headwear,
      handheld,
      animation,
      expression,
      color_variant: 'classic_gold',
      aura_effect: auraEffect,
    },
    traits: [c1.traitKeyword, c2.traitKeyword, c3.traitKeyword],
    fortuneTag,
    nickname: cleanNickname,
    blessingPick: {
      time,
      target,
      theme,
      wish,
    },
  };
}
