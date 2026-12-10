const HEADWEAR_IDS = new Set([
  'hardhat',
  'tiger_hat',
  'grad_cap',
  'headphones',
  'sprout',
  'little_duck',
]);

const OUTFIT_IDS = new Set([
  'plaid_shirt',
  'hoodie',
  'red_scarf',
  'bowtie',
  'backpack',
  'red_cape',
  'street_bomber',
  'cloud_poncho',
]);

const HANDHELD_IDS = new Set([
  'laptop',
  'coffee',
  'lantern',
  'keyboard',
  'sparkler',
]);

const ANIMATION_IDS = new Set([
  'Idle',
  'Walk_Happy',
  'Walk_Swagger',
  'Walk_Bounce',
  'Skate_Cruise',
  'Broom_Fly',
  'Cloud_Surf',
  'Dance_Groove',
]);

const EXPRESSION_IDS = new Set([
  'happy_squint',
  'starry_eyed',
  'cool_shades',
  'wink_playful',
  'bliss_smile',
  'surprised_o',
]);

const AURA_IDS = new Set([
  'golden_ring',
  'code_matrix',
  'firework_sparks',
  'cyber_pulse',
  'snow_halo',
]);

const SENSITIVE_WORDS = [
  '傻逼',
  '妈的',
  '草泥马',
  '去死',
  '滚蛋',
  '智障',
  '垃圾学院',
  '删库跑路',
  '法轮',
  '色情',
  '赌博',
  '代考',
  '作弊',
  '加微领红包',
  '兼职刷单',
  'fuck',
  'shit',
  'bitch',
  'asshole',
];

function buildTrie(words) {
  const root = { children: new Map(), isEnd: false };
  for (const raw of words) {
    const word = raw.trim().toLowerCase();
    if (!word) continue;
    let node = root;
    for (const ch of word) {
      let next = node.children.get(ch);
      if (!next) {
        next = { children: new Map(), isEnd: false };
        node.children.set(ch, next);
      }
      node = next;
    }
    node.isEnd = true;
  }
  return root;
}

const SENSITIVE_TRIE = buildTrie(SENSITIVE_WORDS);

export function findSensitiveWord(text) {
  const normalized = text.toLowerCase().replace(/[\s\-_*.,，。!！?？]/g, '');
  for (let i = 0; i < normalized.length; i += 1) {
    let node = SENSITIVE_TRIE;
    let j = i;
    while (j < normalized.length && node) {
      const ch = normalized[j];
      node = node.children.get(ch);
      if (!node) break;
      if (node.isEnd) {
        return normalized.slice(i, j + 1);
      }
      j += 1;
    }
  }
  return null;
}

export function validateText(text, fieldLabel, maxLength) {
  if (typeof text !== 'string') {
    return { ok: false, message: `请先填写${fieldLabel}` };
  }
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: false, message: `请先填写${fieldLabel}` };
  }
  if (Array.from(trimmed).length > maxLength) {
    return {
      ok: false,
      message: `${fieldLabel}不能超过 ${maxLength} 个字符`,
    };
  }
  const hit = findSensitiveWord(trimmed);
  if (hit) {
    return {
      ok: false,
      matchedWord: hit,
      message: `${fieldLabel}包含不适宜展示的词汇（${hit}），请换一句暖心表达吧`,
    };
  }
  return { ok: true, value: trimmed };
}

export function validateAvatarConfig(raw) {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, message: '攻城狮形象配置格式不正确' };
  }
  const headwear = String(raw.headwear || '');
  const outfit = String(raw.outfit || '');
  const handheld = String(raw.handheld || '');
  const animation = String(raw.animation || '');
  const expression = raw.expression ? String(raw.expression) : 'happy_squint';
  const auraEffect = String(raw.aura_effect || '');

  if (!HEADWEAR_IDS.has(headwear)) return { ok: false, message: '无效的头饰配置' };
  if (!OUTFIT_IDS.has(outfit)) return { ok: false, message: '无效的战袍配置' };
  if (!HANDHELD_IDS.has(handheld)) return { ok: false, message: '无效的手持配置' };
  if (!ANIMATION_IDS.has(animation)) return { ok: false, message: '无效的坐骑/动作配置' };
  if (!EXPRESSION_IDS.has(expression)) return { ok: false, message: '无效的表情配置' };
  if (!AURA_IDS.has(auraEffect)) return { ok: false, message: '无效的光环配置' };

  return {
    ok: true,
    config: {
      headwear,
      outfit,
      handheld,
      animation,
      expression,
      color_variant: 'classic_gold',
      aura_effect: auraEffect,
    },
  };
}

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function validatePhotoBuffer(buffer, declaredMime = '') {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    return { ok: false, message: '上传图片为空' };
  }
  if (buffer.length > MAX_PHOTO_BYTES) {
    return { ok: false, message: '图片大小不能超过 5MB' };
  }

  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;
  const isPng =
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;

  if (isJpeg) {
    if (declaredMime && declaredMime !== 'image/jpeg' && declaredMime !== 'image/jpg') {
      return { ok: false, message: '图片类型与文件内容不匹配' };
    }
    return { ok: true, ext: '.jpg', mime: 'image/jpeg' };
  }
  if (isPng) {
    if (declaredMime && declaredMime !== 'image/png') {
      return { ok: false, message: '图片类型与文件内容不匹配' };
    }
    return { ok: true, ext: '.png', mime: 'image/png' };
  }

  return { ok: false, message: '仅支持 JPG / PNG 格式的图片' };
}
