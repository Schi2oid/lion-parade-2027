import { create } from 'zustand';
import { CroppedPhotoData } from '../components/PhotoCropper';
import { AvatarConfig, OwnerAvatarRecord, PlazaAvatar } from '../types/avatar';
import {
  clearLionIdCookie,
  readLionIdCookie,
  writeLionIdCookie,
} from '../utils/lionCookie';
import { validateText } from '../utils/sensitiveFilter';
import { clientIdHeaders } from '../utils/clientId';

const LEGACY_STORAGE_KEY = 'parade_plaza_avatars_v2';

const SEED_AVATARS: PlazaAvatar[] = [
  {
    id: 'seed-1',
    blessing: '新的一年，祝亲爱的家人万事胜意，所求皆如愿，所行皆坦途！',
    config: {
      headwear: 'little_duck',
      outfit: 'red_cape',
      handheld: 'lantern',
      animation: 'Walk_Happy',
      expression: 'happy_squint',
      color_variant: 'classic_gold',
      aura_effect: 'golden_ring',
    },
    created_at: '2026-12-08T09:10:00Z',
  },
  {
    id: 'seed-2',
    blessing: '告别早八的 2026，祝卷了一整年的自己熬夜少一点，头发多一点！',
    config: {
      headwear: 'headphones',
      outfit: 'street_bomber',
      handheld: 'coffee',
      animation: 'Skate_Cruise',
      expression: 'cool_shades',
      color_variant: 'classic_gold',
      aura_effect: 'cyber_pulse',
    },
    created_at: '2026-12-08T09:20:00Z',
  },
  {
    id: 'seed-3',
    blessing: '叮！2027 已到账，祝晚会现场的所有朋友锦鲤附体，今晚抽奖必中特等奖！',
    config: {
      headwear: 'grad_cap',
      outfit: 'bowtie',
      handheld: 'sparkler',
      animation: 'Broom_Fly',
      expression: 'starry_eyed',
      color_variant: 'classic_gold',
      aura_effect: 'firework_sparks',
    },
    created_at: '2026-12-08T09:30:00Z',
  },
  {
    id: 'seed-4',
    blessing: '趁着晚会的热闹劲儿，祝屏幕前闪闪发光的你快乐像奶茶一样，永远全糖加满！',
    config: {
      headwear: 'sprout',
      outfit: 'cloud_poncho',
      handheld: 'coffee',
      animation: 'Cloud_Surf',
      expression: 'bliss_smile',
      color_variant: 'classic_gold',
      aura_effect: 'snow_halo',
    },
    created_at: '2026-12-08T09:40:00Z',
  },
  {
    id: 'seed-5',
    blessing: '跨年倒数 3、2、1，祝社团里一起折腾的伙伴们和好朋友一起，把大学过成青春电影！',
    config: {
      headwear: 'tiger_hat',
      outfit: 'red_scarf',
      handheld: 'sparkler',
      animation: 'Dance_Groove',
      expression: 'wink_playful',
      color_variant: 'classic_gold',
      aura_effect: 'firework_sparks',
    },
    created_at: '2026-12-08T09:50:00Z',
  },
  {
    id: 'seed-6',
    blessing: '期末冲刺开始前，祝一起刷夜赶 DDL 的战友们代码零 Bug，大作业一次跑通！',
    config: {
      headwear: 'hardhat',
      outfit: 'backpack',
      handheld: 'keyboard',
      animation: 'Walk_Swagger',
      expression: 'surprised_o',
      color_variant: 'classic_gold',
      aura_effect: 'code_matrix',
    },
    created_at: '2026-12-08T10:00:00Z',
  },
  {
    id: 'seed-7',
    blessing: '烟花炸响的那一刻，祝心里偷偷惦记的那个人勇敢去闯，在最好的年纪闪闪发光！',
    config: {
      headwear: 'little_duck',
      outfit: 'red_scarf',
      handheld: 'lantern',
      animation: 'Walk_Happy',
      expression: 'bliss_smile',
      color_variant: 'classic_gold',
      aura_effect: 'snow_halo',
    },
    created_at: '2026-12-08T10:15:00Z',
  },
  {
    id: 'seed-8',
    blessing: '考前最后一次狂欢，祝同一个宿舍的好室友们考完就放飞，寒假想去哪就去哪！',
    config: {
      headwear: 'headphones',
      outfit: 'hoodie',
      handheld: 'laptop',
      animation: 'Skate_Cruise',
      expression: 'cool_shades',
      color_variant: 'classic_gold',
      aura_effect: 'cyber_pulse',
    },
    created_at: '2026-12-08T10:25:00Z',
  },
  {
    id: 'seed-9',
    blessing: '大学时光的每一天里，祝同班的每一位同学和好朋友一起，把大学过成青春电影！',
    config: {
      headwear: 'tiger_hat',
      outfit: 'plaid_shirt',
      handheld: 'lantern',
      animation: 'Walk_Bounce',
      expression: 'happy_squint',
      color_variant: 'classic_gold',
      aura_effect: 'golden_ring',
    },
    created_at: '2026-12-08T10:35:00Z',
  },
  {
    id: 'seed-10',
    blessing: '钟声一响，好运开张，祝最爱的爸妈身体倍儿棒，体测长跑轻松跑完！',
    config: {
      headwear: 'hardhat',
      outfit: 'street_bomber',
      handheld: 'laptop',
      animation: 'Dance_Groove',
      expression: 'starry_eyed',
      color_variant: 'classic_gold',
      aura_effect: 'cyber_pulse',
    },
    created_at: '2026-12-08T10:45:00Z',
  },
  {
    id: 'seed-11',
    blessing: '复习周来临之前，祝同班的每一位同学复习全押中，考的都会，蒙的全对！',
    config: {
      headwear: 'sprout',
      outfit: 'cloud_poncho',
      handheld: 'sparkler',
      animation: 'Walk_Bounce',
      expression: 'wink_playful',
      color_variant: 'classic_gold',
      aura_effect: 'firework_sparks',
    },
    created_at: '2026-12-08T10:55:00Z',
  },
  {
    id: 'seed-12',
    blessing: '2027 新副本已开启，祝高中时的老同学灵感爆棚，比赛项目一路拿奖！',
    config: {
      headwear: 'grad_cap',
      outfit: 'backpack',
      handheld: 'keyboard',
      animation: 'Cloud_Surf',
      expression: 'surprised_o',
      color_variant: 'classic_gold',
      aura_effect: 'code_matrix',
    },
    created_at: '2026-12-08T11:05:00Z',
  },
  {
    id: 'seed-13',
    blessing: '辞旧迎新，冲鸭！祝认真生活的自己吃遍食堂每个窗口都不长肉！',
    config: {
      headwear: 'little_duck',
      outfit: 'plaid_shirt',
      handheld: 'coffee',
      animation: 'Idle',
      expression: 'happy_squint',
      color_variant: 'classic_gold',
      aura_effect: 'golden_ring',
    },
    created_at: '2026-12-08T11:15:00Z',
  },
  {
    id: 'seed-14',
    blessing: '在攻城狮游园会的今天，祝晚会现场的所有朋友锦鲤附体，今晚抽奖必中特等奖！',
    config: {
      headwear: 'tiger_hat',
      outfit: 'red_cape',
      handheld: 'lantern',
      animation: 'Broom_Fly',
      expression: 'starry_eyed',
      color_variant: 'classic_gold',
      aura_effect: 'cyber_pulse',
    },
    created_at: '2026-12-08T11:25:00Z',
  },
];

// 清理旧版本浏览器缓存，防止历史昵称残留
try {
  localStorage.removeItem(LEGACY_STORAGE_KEY);
} catch {
  // 忽略存储不可用
}

function sanitizePlazaAvatar(raw: PlazaAvatar): PlazaAvatar {
  return {
    id: String(raw.id),
    blessing: String(raw.blessing).slice(0, 50),
    config: {
      ...raw.config,
      expression: raw.config.expression ?? 'happy_squint',
      color_variant: 'classic_gold',
    },
    created_at: String(raw.created_at),
  };
}

function mergeWithSeeds(remote: PlazaAvatar[]): PlazaAvatar[] {
  const sanitized = remote.map(sanitizePlazaAvatar);
  if (sanitized.length >= 12) {
    return sanitized;
  }
  const seen = new Set(sanitized.map((a) => a.id));
  const padded = [...sanitized];
  for (const seed of SEED_AVATARS) {
    if (!seen.has(seed.id)) {
      padded.push(seed);
    }
  }
  return padded;
}

export interface SubmitAvatarInput {
  nickname: string;
  blessing: string;
  config: AvatarConfig;
  photo?: CroppedPhotoData | null;
}

export interface SubmitAvatarResult {
  ok: boolean;
  updated?: boolean;
  error?: string;
  avatar?: PlazaAvatar;
}

interface PlazaStoreState {
  avatars: PlazaAvatar[];
  lastCreatedId: string | null;
  myAvatar: OwnerAvatarRecord | null;
  isLoading: boolean;
  fetchPlazaAvatars: () => Promise<void>;
  fetchMyAvatar: () => Promise<OwnerAvatarRecord | null>;
  submitAvatar: (input: SubmitAvatarInput) => Promise<SubmitAvatarResult>;
  getPlazaSample: (limit?: number, seedOffset?: number) => PlazaAvatar[];
}

export const usePlazaStore = create<PlazaStoreState>((set, get) => ({
  avatars: SEED_AVATARS,
  lastCreatedId: readLionIdCookie(),
  myAvatar: null,
  isLoading: false,

  fetchPlazaAvatars: async () => {
    set({ isLoading: true });
    try {
      const res = await fetch('/api/plaza', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { ok?: boolean; avatars?: PlazaAvatar[] };
      if (data?.ok && Array.isArray(data.avatars)) {
        set({ avatars: mergeWithSeeds(data.avatars) });
      }
    } catch {
      // 后端不可达时保留当前列表
    } finally {
      set({ isLoading: false });
    }
  },

  fetchMyAvatar: async () => {
    try {
      const res = await fetch('/api/avatars/mine', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!res.ok) return null;
      const data = (await res.json()) as {
        ok?: boolean;
        exists?: boolean;
        avatar?: OwnerAvatarRecord | null;
      };
      if (data?.ok && data.exists && data.avatar) {
        const sanitized: OwnerAvatarRecord = {
          ...data.avatar,
          id: String(data.avatar.id),
          nickname: String(data.avatar.nickname ?? ''),
          blessing: String(data.avatar.blessing ?? '').slice(0, 50),
          config: {
            ...data.avatar.config,
            expression: data.avatar.config.expression ?? 'happy_squint',
            color_variant: 'classic_gold',
          },
          hasPhoto: Boolean(data.avatar.hasPhoto),
          photoRatio: data.avatar.photoRatio ?? null,
          created_at: String(data.avatar.created_at),
          updated_at: data.avatar.updated_at ? String(data.avatar.updated_at) : null,
        };
        writeLionIdCookie(sanitized.id);
        set({
          lastCreatedId: sanitized.id,
          myAvatar: sanitized,
        });
        return sanitized;
      }
      if (data?.ok && !data.exists) {
        clearLionIdCookie();
        set({ lastCreatedId: null, myAvatar: null });
      }
      return null;
    } catch {
      return null;
    }
  },

  submitAvatar: async (input) => {
    const nickCheck = validateText(input.nickname, '昵称', 16);
    if (!nickCheck.ok) {
      return { ok: false, error: nickCheck.message };
    }
    const blessCheck = validateText(input.blessing, '新年祝福', 50);
    if (!blessCheck.ok) {
      return { ok: false, error: blessCheck.message };
    }

    const lockedConfig: AvatarConfig = {
      ...input.config,
      expression: input.config.expression ?? 'happy_squint',
      color_variant: 'classic_gold',
    };

    const formData = new FormData();
    formData.append('nickname', input.nickname.trim());
    formData.append('blessing', input.blessing.trim());
    formData.append('config_json', JSON.stringify(lockedConfig));
    if (input.photo?.blob) {
      const ext = input.photo.blob.type === 'image/png' ? 'png' : 'jpg';
      formData.append('photo', input.photo.blob, `photo.${ext}`);
      formData.append('photo_ratio', input.photo.ratio);
    }

    try {
      const res = await fetch('/api/avatars', {
        method: 'POST',
        credentials: 'include',
        headers: clientIdHeaders(),
        body: formData,
      });
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        updated?: boolean;
        error?: string;
        avatar?: PlazaAvatar;
      } | null;

      if (!res.ok || !data?.ok || !data.avatar) {
        return {
          ok: false,
          error: data?.error ?? '提交失败，请稍后重试',
        };
      }

      const created = sanitizePlazaAvatar(data.avatar);
      const isUpdated = Boolean(data.updated);
      writeLionIdCookie(created.id);

      const prevMine = get().myAvatar;
      const nextHasPhoto = input.photo
        ? true
        : isUpdated && prevMine?.id === created.id
          ? prevMine.hasPhoto
          : false;
      const nextPhotoRatio = input.photo
        ? input.photo.ratio
        : isUpdated && prevMine?.id === created.id
          ? prevMine.photoRatio
          : null;

      const currentRemoteOnly = get().avatars.filter(
        (a) => !a.id.startsWith('seed-') && a.id !== created.id,
      );
      set({
        avatars: mergeWithSeeds([created, ...currentRemoteOnly]),
        lastCreatedId: created.id,
        myAvatar: {
          id: created.id,
          nickname: input.nickname.trim(),
          blessing: created.blessing,
          config: created.config,
          hasPhoto: nextHasPhoto,
          photoRatio: nextPhotoRatio,
          created_at: created.created_at,
          updated_at: isUpdated ? new Date().toISOString() : null,
        },
      });
      return { ok: true, updated: isUpdated, avatar: created };
    } catch {
      return {
        ok: false,
        error: '无法连接服务器保存你的攻城狮，请确认后端服务已启动',
      };
    }
  },

  getPlazaSample: (limit = 18, seedOffset = 0) => {
    const safeLimit = Math.min(20, Math.max(1, limit));
    const { avatars, lastCreatedId } = get();
    if (avatars.length <= safeLimit) {
      return avatars;
    }

    const result: PlazaAvatar[] = [];
    const seen = new Set<string>();

    if (lastCreatedId) {
      const mine = avatars.find((a) => a.id === lastCreatedId);
      if (mine) {
        result.push(mine);
        seen.add(mine.id);
      }
    }

    const pool = avatars.filter((a) => !seen.has(a.id));
    const start = seedOffset % pool.length;
    for (let i = 0; i < pool.length && result.length < safeLimit; i += 1) {
      const item = pool[(start + i) % pool.length];
      result.push(item);
    }

    return result;
  },
}));
