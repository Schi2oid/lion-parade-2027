import {
  AnimationId,
  AuraEffectId,
  ColorVariantId,
  ExpressionId,
  HandheldId,
  HeadwearId,
  OutfitId,
} from '../types/avatar';

export interface SlotOption<T extends string> {
  id: T;
  label: string;
  tag: string;
  accent: string;
  glbPath?: string;
}

export interface ColorPaletteOption extends SlotOption<ColorVariantId> {
  primary: string;
  mane: string;
  maneDeep: string;
  belly: string;
  innerEar: string;
  blush: string;
  featureDark: string;
  ecgGreen: string;
}

/**
 * 严格锁定攻城狮经典 IP 标准色板（身体与鬃毛颜色永不改动）
 */
export const CLASSIC_LION_PALETTE: ColorPaletteOption = {
  id: 'classic_gold',
  label: '经典暖金狮',
  tag: '官方 IP 标准配色',
  accent: '#FFD61A',
  primary: '#FFD61A',
  mane: '#F48C2A',
  maneDeep: '#E67A1E',
  belly: '#11161F',
  innerEar: '#F9C398',
  blush: '#FF8C69',
  featureDark: '#18181B',
  ecgGreen: '#47FF73',
};

export const COLOR_VARIANT_OPTIONS: ColorPaletteOption[] = [
  CLASSIC_LION_PALETTE,
];

export const EXPRESSION_OPTIONS: SlotOption<ExpressionId>[] = [
  {
    id: 'happy_squint',
    label: '经典眯眯笑',
    tag: '经典招牌笑脸',
    accent: '#fbbf24',
  },
  {
    id: 'starry_eyed',
    label: '星芒期待眼',
    tag: '眼底闪烁新年星光',
    accent: '#fde047',
  },
  {
    id: 'cool_shades',
    label: '炫彩墨镜',
    tag: '全能气场拉满登场',
    accent: '#38bdf8',
  },
  {
    id: 'wink_playful',
    label: '俏皮wink',
    tag: '歪头吐舌萌度爆表',
    accent: '#fb7185',
  },
  {
    id: 'bliss_smile',
    label: '柔月弯眼',
    tag: '软萌治愈新年微笑',
    accent: '#f472b6',
  },
  {
    id: 'surprised_o',
    label: '惊喜哇塞',
    tag: '开出隐藏大奖的表情',
    accent: '#34d399',
  },
];

export const HEADWEAR_OPTIONS: SlotOption<HeadwearId>[] = [
  {
    id: 'little_duck',
    label: '呆萌二进雉',
    tag: '头顶灵感二进雉',
    accent: '#facc15',
    glbPath: '/assets/models/headwear/little_duck.glb',
  },
  {
    id: 'tiger_hat',
    label: '福运虎头棉帽',
    tag: '绒球金纹满年味',
    accent: '#ef4444',
    glbPath: '/assets/models/headwear/tiger_hat.glb',
  },
  {
    id: 'grad_cap',
    label: '金穗学士礼帽',
    tag: '步步生花顺意签',
    accent: '#3b82f6',
    glbPath: '/assets/models/headwear/grad_cap.glb',
  },
  {
    id: 'sprout',
    label: '元气青苗嫩芽',
    tag: '万物向新萌动芽',
    accent: '#22c55e',
    glbPath: '/assets/models/headwear/sprout.glb',
  },
  {
    id: 'headphones',
    label: '炫彩头戴耳机',
    tag: '听见跨年好声音',
    accent: '#06b6d4',
    glbPath: '/assets/models/headwear/headphones.glb',
  },
  {
    id: 'beret',
    label: '软绒贝雷帽',
    tag: '文艺复古斜戴绒帽',
    accent: '#e11d48',
  },
  {
    id: 'lion_dance_hat',
    label: '舞狮头套',
    tag: '醒狮闹春福运满堂',
    accent: '#dc2626',
  },
  {
    id: 'ram_horns',
    label: '羊年尖尖角',
    tag: '丁未羊年萌趣双角',
    accent: '#fef3c7',
  },
];

export const OUTFIT_OPTIONS: SlotOption<OutfitId>[] = [
  {
    id: 'red_cape',
    label: '星焰流光披风',
    tag: '双层厚丝绒 · 鎏金波浪摆',
    accent: '#dc2626',
    glbPath: '/assets/models/outfit/red_cape.glb',
  },
  {
    id: 'street_bomber',
    label: '街头棒球夹克',
    tag: '街头撞色条纹 · 刺绣胸章',
    accent: '#10b981',
  },
  {
    id: 'cloud_poncho',
    label: '云朵毛绒斗篷',
    tag: '花边云朵下摆 · 软萌绒球',
    accent: '#c4b5fd',
  },
  {
    id: 'plaid_shirt',
    label: '学院斗篷风衣',
    tag: '厚垂坠格纹 · 防风肩披肩',
    accent: '#2563eb',
    glbPath: '/assets/models/outfit/plaid_shirt.glb',
  },
  {
    id: 'bowtie',
    label: '星夜魔法礼斗',
    tag: '暗夜丝绒燕尾 · 星芒领结',
    accent: '#f59e0b',
    glbPath: '/assets/models/outfit/bowtie.glb',
  },
  {
    id: 'backpack',
    label: '星际飞行翼包',
    tag: '全息能量双翼 · 太空推进',
    accent: '#14b8a6',
    glbPath: '/assets/models/outfit/backpack.glb',
  },
  {
    id: 'lamb_coat',
    label: '软糯羊羔外套',
    tag: '奶白羊羔绒 · 焦糖麂皮滚边',
    accent: '#f5e6d3',
  },
  {
    id: 'red_scarf',
    label: '暗纹国风大氅',
    tag: '暗纹锦缎大氅 · 雪绒毛领',
    accent: '#ef4444',
    glbPath: '/assets/models/outfit/red_scarf.glb',
  },
];

export const HANDHELD_OPTIONS: SlotOption<HandheldId>[] = [
  {
    id: 'lantern',
    label: '福字鎏金小灯笼',
    tag: '暖光灯火照前程',
    accent: '#f97316',
    glbPath: '/assets/models/handheld/lantern.glb',
  },
  {
    id: 'sparkler',
    label: '星芒仙女棒',
    tag: '星花闪烁贺新岁',
    accent: '#fbbf24',
    glbPath: '/assets/models/handheld/sparkler.glb',
  },
  {
    id: 'laptop',
    label: '星光笔记本',
    tag: '自带高光跨年屏',
    accent: '#38bdf8',
    glbPath: '/assets/models/handheld/laptop.glb',
  },
  {
    id: 'coffee',
    label: '暖冬热拿铁',
    tag: '慢享新年好时光',
    accent: '#a16207',
    glbPath: '/assets/models/handheld/coffee.glb',
  },
  {
    id: 'keyboard',
    label: '炫彩机械键盘',
    tag: '立体多彩机械键',
    accent: '#a855f7',
    glbPath: '/assets/models/handheld/keyboard.glb',
  },
  {
    id: 'candy_jar',
    label: '琉璃糖罐',
    tag: '满罐七彩甜运星糖',
    accent: '#f472b6',
  },
  {
    id: 'folding_fan',
    label: '星尘折扇',
    tag: '鎏金星河国风折扇',
    accent: '#818cf8',
  },
  {
    id: 'csapp_book',
    label: '神秘黑色教材',
    tag: '硬核神书 · 深入理解计算机系统',
    accent: '#eab308',
  },
];

export const ANIMATION_OPTIONS: SlotOption<AnimationId>[] = [
  {
    id: 'Skate_Cruise',
    label: '炫彩滑板巡游',
    tag: '脚踏流光滑板 · 压弯滑行',
    accent: '#22d3ee',
  },
  {
    id: 'Broom_Fly',
    label: '魔法扫帚飞驰',
    tag: '骑乘飞天扫帚 · 星尘拖尾',
    accent: '#a855f7',
  },
  {
    id: 'Cloud_Surf',
    label: '筋斗祥云御风',
    tag: '脚踩蓬松祥云 · 凌空漫步',
    accent: '#fde047',
  },
  {
    id: 'Dance_Groove',
    label: '跨年蹦迪摇摆',
    tag: '高举双爪律动 · 派对热舞',
    accent: '#f43f5e',
  },
  {
    id: 'Walk_Happy',
    label: '轻快小碎步',
    tag: '轻盈赴约游园',
    accent: '#f59e0b',
  },
  {
    id: 'Walk_Bounce',
    label: '元气蹦跳',
    tag: '快乐弹性起飞',
    accent: '#10b981',
  },
  {
    id: 'Walk_Swagger',
    label: '自信主角步',
    tag: '自带高光登场',
    accent: '#ef4444',
  },
  {
    id: 'Idle',
    label: '乖巧呼吸站',
    tag: '从容静候新岁',
    accent: '#6366f1',
  },
];

export const AURA_OPTIONS: SlotOption<AuraEffectId>[] = [
  {
    id: 'golden_ring',
    label: '鎏金祥云环',
    tag: '瑞金星光环绕',
    accent: '#fbbf24',
  },
  {
    id: 'firework_sparks',
    label: '新春星火阵',
    tag: '红金火花升腾',
    accent: '#f97316',
  },
  {
    id: 'snow_halo',
    label: '初雪晶簇光',
    tag: '冬夜冰晶柔光',
    accent: '#e2e8f0',
  },
  {
    id: 'cyber_pulse',
    label: '极光双漪纹',
    tag: '星夜双环律动',
    accent: '#38bdf8',
  },
  {
    id: 'code_matrix',
    label: '翠影灵光阵',
    tag: '生机绿意脉冲',
    accent: '#47ff73',
  },
];

export interface QuizChoice<T = Record<string, string>> {
  id: string;
  emoji: string;
  title: string;
  desc: string;
  traitKeyword: string;
  mapping: T;
}

export interface QuizQuestion<T = Record<string, string>> {
  id: 'q1' | 'q2' | 'q3';
  stepTitle: string;
  question: string;
  choices: QuizChoice<T>[];
}

/**
 * 新版纯粹新年氛围问答：完全隐藏服饰/道具/坐骑/表情名称，突出跨年仪式感与开盒惊喜
 */
export const QUIZ_QUESTIONS: [
  QuizQuestion<{ outfit: OutfitId }>,
  QuizQuestion<{ headwear: HeadwearId }>,
  QuizQuestion<{
    handheld: HandheldId;
    animation: AnimationId;
    expression: ExpressionId;
  }>,
] = [
  {
    id: 'q1',
    stepTitle: '第一幕 · 跨年这一刻',
    question: '零点钟声敲响时，你最想身处哪种新年氛围里？',
    choices: [
      {
        id: 'q1_fire',
        emoji: '🔥',
        title: '灯火沸腾的跨年现场',
        desc: '和全场一起大声倒数，把热爱点燃在新年第一秒',
        traitKeyword: '热烈的光',
        mapping: { outfit: 'red_cape' },
      },
      {
        id: 'q1_street',
        emoji: '🎆',
        title: '流光溢彩的街头潮夜',
        desc: '街灯与烟火交织，和合拍的朋友自由奔赴热夜',
        traitKeyword: '自由灵魂',
        mapping: { outfit: 'street_bomber' },
      },
      {
        id: 'q1_snow',
        emoji: '❄️',
        title: '暖灯微雪的冬夜漫步',
        desc: '裹紧暖意听远处钟声，享受温柔软萌的冬日浪漫',
        traitKeyword: '温柔年味',
        mapping: { outfit: 'cloud_poncho' },
      },
      {
        id: 'q1_cyber',
        emoji: '🌌',
        title: '星光流动的极光之夜',
        desc: '仰望璀璨夜空与城市灯海，许下独一无二的星愿',
        traitKeyword: '星海逐梦',
        mapping: { outfit: 'backpack' },
      },
    ],
  },
  {
    id: 'q2',
    stepTitle: '第二幕 · 新岁第一愿',
    question: '如果 2027 送你一张开年好运签，你最想抽中哪一句？',
    choices: [
      {
        id: 'q2_spark',
        emoji: '✨',
        title: '奇思妙想，灵感不停',
        desc: '每天都有可爱的新点子冒出来，世界永远有趣',
        traitKeyword: '灵感爆棚',
        mapping: { headwear: 'little_duck' },
      },
      {
        id: 'q2_luck',
        emoji: '🧧',
        title: '鸿运当头，福气满格',
        desc: '好运一路相随，惊喜和喜事接二连三来敲门',
        traitKeyword: '福运满满',
        mapping: { headwear: 'tiger_hat' },
      },
      {
        id: 'q2_wish',
        emoji: '🌟',
        title: '所愿皆成，步步生花',
        desc: '悄悄许下的每一个目标，今年都稳稳闪亮实现',
        traitKeyword: '万事顺意',
        mapping: { headwear: 'grad_cap' },
      },
      {
        id: 'q2_fresh',
        emoji: '🌱',
        title: '万物向新，元气出发',
        desc: '轻装告别旧年疲惫，以最新鲜的状态拥抱 2027',
        traitKeyword: '焕新向阳',
        mapping: { headwear: 'sprout' },
      },
    ],
  },
  {
    id: 'q3',
    stepTitle: '第三幕 · 迎新好心情',
    question: '推开 2027 的大门，你此刻最像哪一种迎新节奏？',
    choices: [
      {
        id: 'q3_lantern',
        emoji: '🏮',
        title: '自在追风，酷飒奔赴',
        desc: '乘着晚风一路向前，把新年的每一公里都逛出彩',
        traitKeyword: '追风少年',
        mapping: {
          handheld: 'lantern',
          animation: 'Skate_Cruise',
          expression: 'cool_shades',
        },
      },
      {
        id: 'q3_firework',
        emoji: '🎇',
        title: '满心欢喜，奇幻漫游',
        desc: '仿佛拥有魔法般的幸运加成，想去更高处看烟火',
        traitKeyword: '奇幻星途',
        mapping: {
          handheld: 'sparkler',
          animation: 'Broom_Fly',
          expression: 'starry_eyed',
        },
      },
      {
        id: 'q3_star',
        emoji: '🌠',
        title: '踏云而行，自在逍遥',
        desc: '卸下所有烦恼，悠然飘在软绵绵的好运云朵上',
        traitKeyword: '好运腾云',
        mapping: {
          handheld: 'coffee',
          animation: 'Cloud_Surf',
          expression: 'bliss_smile',
        },
      },
      {
        id: 'q3_party',
        emoji: '🎉',
        title: '欢呼热舞，快乐炸场',
        desc: '音乐响起就忍不住摇摆，和大家一起把新年嗨起来',
        traitKeyword: '派对焦点',
        mapping: {
          handheld: 'keyboard',
          animation: 'Dance_Groove',
          expression: 'wink_playful',
        },
      },
    ],
  },
];

/** 新年祝福“选词组句”：① 时间 + ② 人物 + ③ 祝福 */
export const BLESSING_MAX_LENGTH = 50;

export const BLESSING_TIMES: string[] = [
  '新年伊始，',
  '叮！2027 已到账，',
  '烟花绽放，鞭炮炸响，',
  '出发，',
  '跨年倒数 3、2、1，',
  '见证攻城狮漫步游园会的时光，',
  '遥寄春信，亲启华章，',
  '岁末晚宴，高朋满座，',
  '期末周如约而至，',
];

export const BLESSING_TARGETS: string[] = [
  '祝自己',
  '祝家人',
  '祝同学',
  '祝室友',
  '祝朋友',
  '祝心里的那个人',
];

export interface BlessingWishTheme {
  id: string;
  label: string;
  icon: string;
  wishes: string[];
}

export const BLESSING_WISH_THEMES: BlessingWishTheme[] = [
  {
    id: 'luck',
    label: '好运',
    icon: '🍀',
    wishes: [
      '选课手速拉满，想上的课全都如愿抢到！',
      '幸运锦鲤附体，今晚奖品尽数纳入囊中！',
      '万事胜意，所求皆如愿，所行皆坦途！',
      '的希望有希望！',
    ],
  },
  {
    id: 'study',
    label: '学业',
    icon: '📚',
    wishes: [
      '期末门门高分，挂科永远绕道走！',
      '复习全押中，考的都会，蒙的全对！',
      '绩点一路飙升，奖学金稳稳到手！',
      '四六级一次过，口语流利到飞起！',
      '代码零 Bug，大作业一次跑通！',
      '径行直遂，青云万里！',
      '低头赶路，敬事如仪～',
    ],
  },
  {
    id: 'health',
    label: '健康作息',
    icon: '💪',
    wishes: [
      '早八不迟到，起床不困难！',
      '熬夜少一点，头发多一点！',
      '体测长跑轻松跑完！',
      '身体倍儿棒，吃嘛嘛香！',
      '平安喜乐，万事胜意！',
    ],
  },
  {
    id: 'love',
    label: '爱情友情',
    icon: '💕',
    wishes: [
      '脱单成功，甜甜的恋爱从天而降！',
      '和好朋友一起，把大学过成青春电影！',
      '宿舍永远和睦，夜聊永远有话题！',
    ],
  },
  {
    id: 'fun',
    label: '吃喝玩乐',
    icon: '🎮',
    wishes: [
      '吃遍食堂每个窗口，沉浸享受永不长肉！',
      '百事可乐，全糖去冰！',
      '游戏一直连胜，抽卡必定出金！',
      '轻松考完期末周，寒假旅行go、go、go！',
    ],
  },
  {
    id: 'future',
    label: '未来可期',
    icon: '🚀',
    wishes: [
      '保研顺利，深造专攻！',
      '考研夺魁，扶摇直上！',
      '留学交换，学有所成！',
      '实习佳绩，学以致用！',
      '竞赛出彩，一路拿奖！',
      '论文登刊，学术长青！',
      '到新的爱与新的喧嚣中去！',
      '不卑不亢，不虚此行！',
      '少年意气，绝不凋落！',
      '永远拥有生活的天赋，拥有它的荣耀、勇气、耐心和光芒！',
    ],
  },
];

export interface BlessingPick {
  time: number;
  target: number;
  /** 主题下标 */
  theme: number;
  /** 主题内句子下标 */
  wish: number;
}

export function composeBlessing(pick: BlessingPick): string {
  const time = BLESSING_TIMES[pick.time] ?? BLESSING_TIMES[0];
  const target = BLESSING_TARGETS[pick.target] ?? BLESSING_TARGETS[0];
  const theme = BLESSING_WISH_THEMES[pick.theme] ?? BLESSING_WISH_THEMES[0];
  const wish = theme.wishes[pick.wish] ?? theme.wishes[0];
  return `${time}${target}${wish}`;
}

export function parseBlessingToPick(blessing: string): BlessingPick | null {
  const trimmed = blessing.trim();
  for (let t = 0; t < BLESSING_TIMES.length; t += 1) {
    const timeStr = BLESSING_TIMES[t];
    if (!trimmed.startsWith(timeStr)) continue;
    const afterTime = trimmed.slice(timeStr.length);
    for (let g = 0; g < BLESSING_TARGETS.length; g += 1) {
      const targetStr = BLESSING_TARGETS[g];
      if (!afterTime.startsWith(targetStr)) continue;
      const wishStr = afterTime.slice(targetStr.length);
      for (let th = 0; th < BLESSING_WISH_THEMES.length; th += 1) {
        const wishes = BLESSING_WISH_THEMES[th].wishes;
        const w = wishes.indexOf(wishStr);
        if (w !== -1) {
          return { time: t, target: g, theme: th, wish: w };
        }
      }
    }
  }
  return null;
}

function randomIndex(len: number): number {
  return Math.floor(Math.random() * len);
}

export function randomBlessingPick(): BlessingPick {
  const theme = randomIndex(BLESSING_WISH_THEMES.length);
  return {
    time: randomIndex(BLESSING_TIMES.length),
    target: randomIndex(BLESSING_TARGETS.length),
    theme,
    wish: randomIndex(BLESSING_WISH_THEMES[theme].wishes.length),
  };
}

/** 只随机某一段 */
export function randomizeBlessingSegment(
  pick: BlessingPick,
  segment: 'time' | 'target' | 'wish',
): BlessingPick {
  if (segment === 'time') {
    return { ...pick, time: randomIndex(BLESSING_TIMES.length) };
  }
  if (segment === 'target') {
    return { ...pick, target: randomIndex(BLESSING_TARGETS.length) };
  }
  const theme = randomIndex(BLESSING_WISH_THEMES.length);
  return {
    ...pick,
    theme,
    wish: randomIndex(BLESSING_WISH_THEMES[theme].wishes.length),
  };
}

export {
  generateRandomNickname,
  RANDOM_NICKNAME_COMBINATION_COUNT,
} from '../utils/randomNickname';

export const RANDOM_NICKNAMES: string[] = [
  '新春小狮子',
  '鸿运追风侠',
  '烟火许愿官',
  '福气满格狮',
  '跨年小锦鲤',
  '糖葫芦大王',
  '星光巡游员',
  '瑞雪好心情',
];

export function generateAnnualTitle(
  traits: string[],
  fortuneTag: string,
): string {
  const joined = traits.slice(0, 2).join(' · ');
  return `「${fortuneTag}」${joined} · 2027 攻城狮`;
}

export function getColorPalette(_id?: ColorVariantId): ColorPaletteOption {
  return CLASSIC_LION_PALETTE;
}

const LEGACY_OPTION_LABELS: Record<string, string> = {
  hardhat: '亮漆安全帽',
  hoodie: '机能赛博斗篷',
};

export function getOptionLabel<T extends string>(
  list: SlotOption<T>[],
  id: T,
): string {
  return list.find((item) => item.id === id)?.label ?? LEGACY_OPTION_LABELS[id] ?? id;
}
