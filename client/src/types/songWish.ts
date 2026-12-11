import { AdminRole, ReviewStatus } from './avatar';

export interface SongWishRecord {
  id: string;
  songName: string;
  artist: string;
  note: string;
  reviewStatus: ReviewStatus;
  reviewedAt: string | null;
  reviewNote: string;
  reviewRole?: AdminRole | null;
  createdAt: string;
}

export interface SongWishSummary {
  total: number;
  pending: number;
  approved: number;
  rejected: number;
}
