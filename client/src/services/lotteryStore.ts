import { create } from 'zustand';

interface LotteryModalState {
  open: boolean;
  openModal: () => void;
  closeModal: () => void;
}

export const useLotteryModalStore = create<LotteryModalState>((set) => ({
  open: false,
  openModal: () => set({ open: true }),
  closeModal: () => set({ open: false }),
}));
