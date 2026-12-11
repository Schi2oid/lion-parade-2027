import { AvatarConfig } from './avatar';

export interface LotteryEntry {
  id: string;
  name: string;
  studentId: string;
  phone: string;
  hasSharePhoto: boolean;
  createdAt: string;
  updatedAt: string | null;
}

export interface LotteryWishItem {
  id: string;
  songName: string;
  artist: string;
  createdAt: string;
}

export interface LotteryOwnerTasks {
  hasAvatar: boolean;
  nickname: string;
  blessing: string;
  config: AvatarConfig | null;
  hasAvatarPhoto: boolean;
  quizSolvedCount: number;
  wishes: LotteryWishItem[];
}

export interface LotteryMineResponse {
  ok: boolean;
  error?: string;
  exists: boolean;
  entry: LotteryEntry | null;
  tasks: LotteryOwnerTasks | null;
}

export interface AdminLotteryWish {
  id: string;
  songName: string;
  artist: string;
  note: string;
  createdAt: string;
}

export interface AdminLotteryAvatar {
  id: string;
  nickname: string;
  blessing: string;
  config: AvatarConfig;
  hasPhoto: boolean;
  photoUrl: string | null;
  createdAt: string;
}

export interface AdminLotteryRecord {
  id: string;
  name: string;
  studentId: string;
  phone: string;
  hasSharePhoto: boolean;
  sharePhotoUrl: string | null;
  createdAt: string;
  updatedAt: string | null;
  quizSolvedCount: number;
  quizUpdatedAt: string | null;
  avatar: AdminLotteryAvatar | null;
  wishes: AdminLotteryWish[];
}

export interface AdminLotterySummary {
  total: number;
  withSharePhoto: number;
  avatarCompleted: number;
  blessingCompleted: number;
  quizParticipants: number;
  quizCorrectSum: number;
  avgQuizCorrect: number;
  wishParticipants: number;
  wishTotal: number;
  fullyCompleted: number;
}
