import { Link, useLocation } from 'react-router-dom';
import { Home, Music, Sparkles, Ticket, Trees } from 'lucide-react';
import { useLotteryModalStore } from '../services/lotteryStore';

function LionEmblemMark() {
  return (
    <svg
      viewBox="0 0 36 36"
      className="h-7 w-7 shrink-0 drop-shadow-[0_4px_12px_rgba(251,191,36,0.35)] sm:h-8 sm:w-8"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sealBg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e11d48" />
          <stop offset="55%" stopColor="#9f1239" />
          <stop offset="100%" stopColor="#4c0519" />
        </linearGradient>
        <linearGradient id="sealGold" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#fef3c7" />
          <stop offset="50%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </linearGradient>
      </defs>
      <rect
        x="1.5"
        y="1.5"
        width="33"
        height="33"
        rx="10"
        fill="url(#sealBg)"
        stroke="url(#sealGold)"
        strokeWidth="1.2"
      />
      {/* 极简狮冠与福印轮廓 */}
      <circle cx="18" cy="18" r="9.5" fill="none" stroke="#fde68a" strokeOpacity="0.4" strokeWidth="0.9" />
      <path
        d="M12.5 14 L15 10.5 L18 13 L21 10.5 L23.5 14 L22.5 22.5 Q18 25.5 13.5 22.5 Z"
        fill="url(#sealGold)"
      />
      <circle cx="16" cy="17.5" r="1.1" fill="#4c0519" />
      <circle cx="20" cy="17.5" r="1.1" fill="#4c0519" />
      <path d="M16.5 20.5 Q18 22 19.5 20.5" fill="none" stroke="#4c0519" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

export function Navbar() {
  const { pathname } = useLocation();
  const openLotteryModal = useLotteryModalStore((state) => state.openModal);

  const navItems = [
    { to: '/', label: '首页', shortLabel: '首页', icon: Home },
    { to: '/workshop', label: '定制工坊', shortLabel: '工坊', icon: Sparkles },
    { to: '/guess-song', label: '新年猜歌', shortLabel: '猜歌', icon: Music },
    { to: '/plaza', label: '游园广场', shortLabel: '广场', icon: Trees },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-amber-200/12 bg-[#160308]/65 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-1.5 px-3 sm:gap-2 sm:px-6">
        <Link to="/" className="group flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <LionEmblemMark />
          <div className="flex items-center gap-2">
            <span className="whitespace-nowrap text-xs font-bold tracking-normal text-amber-50 transition group-hover:text-amber-200 sm:text-base sm:tracking-wider">
              攻城狮游园会
            </span>
            <span className="hidden shrink-0 whitespace-nowrap rounded-full border border-amber-300/30 bg-rose-950/65 px-2.5 py-0.5 text-[10px] font-semibold tracking-widest text-amber-200/90 md:inline-flex lg:hidden">
              2027 新年晚会预热
            </span>
            <span className="hidden shrink-0 whitespace-nowrap rounded-full border border-amber-300/30 bg-rose-950/65 px-2.5 py-0.5 text-[10px] font-semibold tracking-widest text-amber-200/90 lg:inline-flex">
              信息科学技术学院 · 2027 新年晚会预热
            </span>
          </div>
        </Link>

        <nav className="no-scrollbar flex min-w-0 items-center gap-1 overflow-x-auto sm:gap-1.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.to;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-1.5 py-1.5 text-xs font-semibold transition sm:px-3.5 sm:text-sm md:px-4 ${
                  active
                    ? 'border border-amber-300/60 bg-gradient-to-r from-amber-300/20 via-amber-400/20 to-rose-500/20 text-amber-100 shadow-[0_0_20px_rgba(251,191,36,0.2)]'
                    : 'border border-transparent text-amber-100/70 hover:border-amber-200/20 hover:bg-white/5 hover:text-amber-50'
                }`}
              >
                <Icon className={`hidden h-3.5 w-3.5 shrink-0 sm:block ${active ? 'text-amber-300' : ''}`} />
                <span className="sm:hidden">{item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={openLotteryModal}
          aria-label="参与新年抽奖"
          className="group relative inline-flex shrink-0 items-center gap-1.5 overflow-hidden rounded-full border border-amber-200/70 bg-gradient-to-r from-rose-600 via-red-500 to-amber-400 px-1.5 py-1.5 text-xs font-extrabold text-white shadow-[0_0_20px_rgba(251,191,36,0.28)] transition hover:brightness-110 sm:px-3.5 sm:text-sm"
        >
          <span
            aria-hidden="true"
            className="animate-sheen-sweep pointer-events-none absolute inset-y-0 left-0 w-12 bg-gradient-to-r from-transparent via-white/45 to-transparent"
          />
          <Ticket className="relative h-3.5 w-3.5 shrink-0 text-amber-100 sm:h-4 sm:w-4" />
          <span className="relative whitespace-nowrap sm:hidden">抽奖</span>
          <span className="relative hidden whitespace-nowrap sm:inline">参与抽奖</span>
        </button>
      </div>
    </header>
  );
}
