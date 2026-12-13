export type HeadwearId =
  | 'hardhat'
  | 'tiger_hat'
  | 'grad_cap'
  | 'headphones'
  | 'sprout'
  | 'little_duck'
  | 'beret'
  | 'lion_dance_hat'
  | 'ram_horns';

export type OutfitId =
  | 'plaid_shirt'
  | 'hoodie'
  | 'red_scarf'
  | 'bowtie'
  | 'backpack'
  | 'red_cape'
  | 'street_bomber'
  | 'cloud_poncho'
  | 'lamb_coat';

export type HandheldId =
  | 'laptop'
  | 'coffee'
  | 'lantern'
  | 'keyboard'
  | 'sparkler'
  | 'candy_jar'
  | 'folding_fan'
  | 'csapp_book';

export type AnimationId =
  | 'Idle'
  | 'Walk_Happy'
  | 'Walk_Swagger'
  | 'Walk_Bounce'
  | 'Skate_Cruise'
  | 'Broom_Fly'
  | 'Cloud_Surf'
  | 'Dance_Groove';

export type ExpressionId =
  | 'happy_squint'
  | 'starry_eyed'
  | 'cool_shades'
  | 'wink_playful'
  | 'bliss_smile'
  | 'surprised_o';

export type ColorVariantId =
  | 'classic_gold'
  | 'cyber_mint'
  | 'sakura_peach'
  | 'lucky_crimson'
  | 'midnight_star'
  | 'taro_cream';

export type AuraEffectId =
  | 'golden_ring'
  | 'code_matrix'
  | 'firework_sparks'
  | 'cyber_pulse'
  | 'snow_halo';

export interface AvatarConfig {
  headwear: HeadwearId;
  outfit: OutfitId;
  handheld: HandheldId;
  animation: AnimationId;
  expression?: ExpressionId;
  color_variant: ColorVariantId;
  aura_effect: AuraEffectId;
}

/**
 * 公共广场数据结构（严格红线：绝对不包含 nickname 以及 photo_path / photo_url / photo_status 等任何用户昵称或照片字段）
 */
export interface PlazaAvatar {
  id: string;
  blessing: string;
  config: AvatarConfig;
  created_at: string;
}

export interface OwnerAvatarRecord {
  id: string;
  nickname: string;
  blessing: string;
  config: AvatarConfig;
  hasPhoto: boolean;
  photoRatio: string | null;
  created_at: string;
  updated_at: string | null;
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

/** 后台角色：super 为高级管理员，可修改自己被驳回的记录 */
export type AdminRole = 'admin' | 'super';

export interface AdminAvatarRecord {
  id: string;
  nickname: string;
  blessing: string;
  config: AvatarConfig;
  hasPhoto: boolean;
  photoUrl: string | null;
  photoRatio: string | null;
  reviewStatus: ReviewStatus;
  reviewedAt: string | null;
  reviewNote: string;
  reviewRole?: AdminRole | null;
  createdAt: string;
}

export interface AdminSummary {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
  withPhoto: number;
}
