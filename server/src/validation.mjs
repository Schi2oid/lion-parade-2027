const HEADWEAR_IDS = new Set([
  'hardhat',
  'tiger_hat',
  'grad_cap',
  'headphones',
  'sprout',
  'little_duck',
  'beret',
  'lion_dance_hat',
  'ram_horns',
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
  'lamb_coat',
]);

const HANDHELD_IDS = new Set([
  'laptop',
  'coffee',
  'lantern',
  'keyboard',
  'sparkler',
  'candy_jar',
  'folding_fan',
  'csapp_book',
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

const CLIENT_ID_RE = /^[a-zA-Z0-9_-]{8,64}$/;
const STUDENT_ID_RE = /^[a-zA-Z0-9-]{5,20}$/;
const PHONE_RE = /^1[3-9]\d{9}$/;
const PERSON_NAME_RE = /^[\u3400-\u9fffA-Za-z·.\-\s]{2,20}$/;
const SCHOOL_RE = /^[\u3400-\u9fffA-Za-z0-9·.\-\s()（）]{2,30}$/;
const QUIZ_SOLVED_ID_RE = /^[a-zA-Z0-9_-]{1,32}$/;

/** 浏览器本地匿名标识，用于把许愿、猜歌进度、抽奖报名关联到同一位用户 */
export function validateClientId(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { ok: true, value: null };
  if (!CLIENT_ID_RE.test(value)) {
    return { ok: false, message: '客户端标识格式不正确' };
  }
  return { ok: true, value };
}

export function validatePersonName(raw) {
  const base = validateText(raw, '姓名', 20);
  if (!base.ok) return base;
  if (!PERSON_NAME_RE.test(base.value)) {
    return { ok: false, message: '姓名仅支持中文、英文、空格与间隔号，长度为 2–20 个字符' };
  }
  return base;
}

export function validateStudentId(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { ok: false, message: '请先填写学号' };
  if (!STUDENT_ID_RE.test(value)) {
    return { ok: false, message: '学号应为 5–20 位字母或数字' };
  }
  return { ok: true, value };
}

export function validatePhone(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return { ok: false, message: '请先填写手机号' };
  if (!PHONE_RE.test(value)) {
    return { ok: false, message: '请输入正确的 11 位中国大陆手机号' };
  }
  return { ok: true, value };
}

/** 学院：下拉选项或「其他」自填，允许中英文、数字与括号，长度 2–30 */
export function validateSchool(raw) {
  const base = validateText(raw, '学院', 30);
  if (!base.ok) return base;
  if (!SCHOOL_RE.test(base.value)) {
    return {
      ok: false,
      message: '学院名称仅支持中文、英文、数字与括号，长度为 2–30 个字符',
    };
  }
  return base;
}

/** 过滤并去重猜歌答案 ID，最多保留 64 个（线上题库当前 27 题，留出扩展余量） */
export function normalizeQuizSolvedIds(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const result = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const id = item.trim();
    if (!id || !QUIZ_SOLVED_ID_RE.test(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
    if (result.length >= 64) break;
  }
  return result;
}
