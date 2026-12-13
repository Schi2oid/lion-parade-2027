import { create } from 'zustand';

interface LotteryModalState {
  open: boolean;
  initialMode: 'auto' | 'form';
  openModal: () => void;
  openFormModal: () => void;
  closeModal: () => void;
}

export const useLotteryModalStore = create<LotteryModalState>((set) => ({
  open: false,
  initialMode: 'auto',
  openModal: () => set({ open: true, initialMode: 'auto' }),
  openFormModal: () => set({ open: true, initialMode: 'form' }),
  closeModal: () => set({ open: false, initialMode: 'auto' }),
}));
