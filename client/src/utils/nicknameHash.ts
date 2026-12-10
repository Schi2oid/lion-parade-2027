import { AURA_OPTIONS } from '../config/avatarOptions';
import { AuraEffectId, ColorVariantId } from '../types/avatar';

export interface NicknameHashEgg {
  hashHex: string;
  color_variant: ColorVariantId;
  aura_effect: AuraEffectId;
  luckyNumber: number;
  fortuneTag: string;
  eggLabel: string;
}

const FORTUNE_TAGS = [
  '鸿运满格',
  '星光护体',
  '万事顺意',
  '喜乐常伴',
  '福气加倍',
  '岁岁欢喜',
];

/**
 * 确定性 FNV-1a 32-bit 哈希：
 * 身体配色严格锁定 classic_gold，彩蛋映射为专属脚底光环与新年气运签
 */
export function computeNicknameHashEgg(nickname: string): NicknameHashEgg {
  const input = nickname.trim() || '2027-Lion';
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const unsigned = hash >>> 0;

  const auraIdx = ((unsigned >>> 5) + input.length) % AURA_OPTIONS.length;
  const tagIdx = (unsigned >>> 11) % FORTUNE_TAGS.length;
  const fortuneTag = FORTUNE_TAGS[tagIdx];

  return {
    hashHex: unsigned.toString(16).toUpperCase().padStart(8, '0'),
    color_variant: 'classic_gold',
    aura_effect: AURA_OPTIONS[auraIdx].id,
    luckyNumber: (unsigned % 99) + 1,
    fortuneTag,
    eggLabel: fortuneTag,
  };
}
