/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        festive: {
          night: '#0e0b16',
          crimson: '#b91c1c',
          cinnabar: '#7f1d1d',
          velvet: '#1d060c',
          lacquer: '#2b0912',
          gold: '#f59e0b',
          amber: '#fbbf24',
          champagne: '#fde68a',
          neon: '#39ff14',
        },
      },
      keyframes: {
        'box-shake': {
          '0%, 100%': { transform: 'translate(0, 0) rotate(0deg) scale(1)' },
          '20%': { transform: 'translate(-6px, -4px) rotate(-6deg) scale(1.04)' },
          '40%': { transform: 'translate(6px, -2px) rotate(6deg) scale(1.06)' },
          '60%': { transform: 'translate(-5px, 2px) rotate(-4deg) scale(1.08)' },
          '80%': { transform: 'translate(5px, -3px) rotate(4deg) scale(1.1)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(0.75) translateY(16px)' },
          '70%': { opacity: '1', transform: 'scale(1.04) translateY(-2px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'lantern-sway': {
          '0%, 100%': { transform: 'rotate(-3deg)' },
          '50%': { transform: 'rotate(3deg)' },
        },
        'float-slow': {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
        'callout-in': {
          '0%': { opacity: '0', transform: 'scale(0.84) translateY(10px)' },
          '100%': { opacity: '1', transform: 'scale(1) translateY(0)' },
        },
        'callout-out': {
          '0%': { opacity: '1', transform: 'scale(1) translateY(0)' },
          '100%': { opacity: '0', transform: 'scale(0.88) translateY(-8px)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.75)', opacity: '0.85' },
          '70%': { transform: 'scale(1.9)', opacity: '0' },
          '100%': { transform: 'scale(1.9)', opacity: '0' },
        },
        'sheen-sweep': {
          '0%': { transform: 'translateX(-140%) skewX(-20deg)' },
          '45%, 100%': { transform: 'translateX(260%) skewX(-20deg)' },
        },
        'halo-breathe': {
          '0%, 100%': { opacity: '0.55', transform: 'scale(0.98)' },
          '50%': { opacity: '0.92', transform: 'scale(1.03)' },
        },
        'progress-fill': {
          '0%': { transform: 'scaleX(0)' },
          '100%': { transform: 'scaleX(1)' },
        },
        'choice-pop': {
          '0%': { transform: 'scale(1)' },
          '38%': { transform: 'scale(1.035)' },
          '100%': { transform: 'scale(1.01)' },
        },
        'choice-ripple': {
          '0%': { transform: 'scale(0.6)', opacity: '0.9' },
          '100%': { transform: 'scale(2.15)', opacity: '0' },
        },
        'step-enter': {
          '0%': { opacity: '0', transform: 'translateY(12px) scale(0.985)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'gacha-rays-spin': {
          '0%': { transform: 'rotate(0deg) scale(0.85)', opacity: '0.55' },
          '50%': { transform: 'rotate(180deg) scale(1.12)', opacity: '0.95' },
          '100%': { transform: 'rotate(360deg) scale(1.25)', opacity: '1' },
        },
        'gacha-meteor': {
          '0%': { transform: 'translate(-120%, -120%) rotate(35deg) scaleX(0.4)', opacity: '0' },
          '30%': { opacity: '1' },
          '100%': { transform: 'translate(140%, 140%) rotate(35deg) scaleX(1.3)', opacity: '0' },
        },
        'gacha-ring-expand': {
          '0%': { transform: 'scale(0.35)', opacity: '0.95' },
          '100%': { transform: 'scale(2.6)', opacity: '0' },
        },
        'gacha-flash-in': {
          '0%': { opacity: '0' },
          '40%': { opacity: '0.55' },
          '100%': { opacity: '1' },
        },
        'gacha-flash-out': {
          '0%': { opacity: '1' },
          '100%': { opacity: '0' },
        },
        'gold-dust-float': {
          '0%, 100%': { transform: 'translateY(0px) scale(0.9)', opacity: '0.35' },
          '50%': { transform: 'translateY(-14px) scale(1.15)', opacity: '0.9' },
        },
      },
      animation: {
        'box-shake': 'box-shake 0.55s ease-in-out infinite',
        'pop-in': 'pop-in 0.45s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'lantern-sway': 'lantern-sway 4.5s ease-in-out infinite',
        'float-slow': 'float-slow 3.6s ease-in-out infinite',
        'callout-in': 'callout-in 0.44s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'callout-out': 'callout-out 0.32s ease-in forwards',
        'pulse-ring': 'pulse-ring 1.6s cubic-bezier(0.2, 0.8, 0.4, 1) infinite',
        'sheen-sweep': 'sheen-sweep 3.2s ease-in-out infinite',
        'halo-breathe': 'halo-breathe 5s ease-in-out infinite',
        'progress-fill': 'progress-fill 3.4s linear forwards',
        'choice-pop': 'choice-pop 0.34s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'choice-ripple': 'choice-ripple 0.52s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'step-enter': 'step-enter 0.36s cubic-bezier(0.16, 1, 0.3, 1) forwards',
        'gacha-rays-spin': 'gacha-rays-spin 1.45s linear forwards',
        'gacha-meteor': 'gacha-meteor 0.85s ease-out forwards',
        'gacha-ring-expand': 'gacha-ring-expand 1.05s cubic-bezier(0.16, 1, 0.3, 1) infinite',
        'gacha-flash-in': 'gacha-flash-in 0.58s cubic-bezier(0.32, 0, 0.67, 0) forwards',
        'gacha-flash-out': 'gacha-flash-out 0.78s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        'gold-dust-float': 'gold-dust-float 3.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
