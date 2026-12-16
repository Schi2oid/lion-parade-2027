import { AvatarConfig } from '../types/avatar';

export type BackdropTheme =
  | 'custom_image'
  | 'festive_red'
  | 'imperial_night'
  | 'chroma_green';
export type BackdropViewMode = 'fit' | 'native';

export interface BackdropUserItem {
  id: string;
  nickname: string;
  blessing: string;
  avatarUrl: string | null;
  photoFilename?: string | null;
  reviewStatus?: string | null;
  config: AvatarConfig;
}

export interface BackdropSettings {
  theme: BackdropTheme;
  playing: boolean;
  speed: number;
  laneCount: 2 | 3 | 4;
  unitScale: number;
  spacing: number;
  showFireworks: boolean;
  fireworkIntensity: number;
  fireworkFrequency: number;
  showLanterns: boolean;
  showConfetti: boolean;
  drumPulse: boolean;
  lengthSpeedBoost: boolean;
  stageSafeBottom: boolean;
  showHeaderTitle: boolean;
  headerTitle: string;
  approvedOnly: boolean;
  viewMode: BackdropViewMode;
}

export const STAGE_WIDTH = 5144;
export const STAGE_HEIGHT = 1344;
export const STAGE_ASPECT = STAGE_WIDTH / STAGE_HEIGHT;

export const DEFAULT_BACKDROP_SETTINGS: BackdropSettings = {
  theme: 'custom_image',
  playing: true,
  speed: 1.0,
  laneCount: 3,
  unitScale: 1.0,
  spacing: 1.0,
  showFireworks: true,
  fireworkIntensity: 1.25,
  fireworkFrequency: 1.0,
  showLanterns: false,
  showConfetti: true,
  drumPulse: true,
  lengthSpeedBoost: true,
  stageSafeBottom: false,
  showHeaderTitle: false,
  headerTitle: '2027 信息科学技术学院新年晚会 · 醒狮贺岁',
  approvedOnly: false,
  viewMode: 'fit',
};

export interface BackdropStats {
  sculptLoaded: boolean;
  activeCount: number;
  totalUsers: number;
  filteredUsers: number;
  fps: number;
  units: Array<{
    id: string;
    userId: string;
    nickname: string;
    lane: number;
    x: number;
    speed: number;
    cardWorldW: number;
  }>;
}
