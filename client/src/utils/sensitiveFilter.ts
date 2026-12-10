/**
 * 轻量级本地 DFA（Trie 树）敏感词过滤器
 * 前后端共用词库规范：提交祝福语与昵称前先做本地拦截，后续阶段二由后端再次强制校验
 */

interface TrieNode {
  children: Map<string, TrieNode>;
  isEnd: boolean;
}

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

function buildTrie(words: string[]): TrieNode {
  const root: TrieNode = { children: new Map(), isEnd: false };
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

export function findSensitiveWord(text: string): string | null {
  const normalized = text.toLowerCase().replace(/[\s\-_*.,，。!！?？]/g, '');
  for (let i = 0; i < normalized.length; i += 1) {
    let node: TrieNode | undefined = SENSITIVE_TRIE;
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

export interface TextValidationResult {
  ok: boolean;
  matchedWord?: string;
  message?: string;
}

export function validateText(
  text: string,
  fieldLabel: '昵称' | '新年祝福',
  maxLength: number,
): TextValidationResult {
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
  return { ok: true };
}
