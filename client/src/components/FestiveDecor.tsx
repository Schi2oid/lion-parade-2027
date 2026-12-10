export function HangingLantern({
  className = '',
  label = '福',
  delayClass = '',
}: {
  className?: string;
  label?: string;
  delayClass?: string;
}) {
  const gradId = `lanternGlass-${label}`;
  const goldId = `lanternGold-${label}`;

  return (
    <div
      className={`pointer-events-none select-none origin-top animate-lantern-sway ${delayClass} ${className}`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 96 156"
        className="h-full w-full drop-shadow-[0_14px_28px_rgba(245,158,11,0.38)]"
      >
        <defs>
          <radialGradient id={gradId} cx="42%" cy="34%" r="68%">
            <stop offset="0%" stopColor="#ff9a62" />
            <stop offset="35%" stopColor="#e11d48" />
            <stop offset="78%" stopColor="#9f1239" />
            <stop offset="100%" stopColor="#4c0519" />
          </radialGradient>
          <linearGradient id={goldId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#b45309" />
            <stop offset="35%" stopColor="#fde68a" />
            <stop offset="65%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#92400e" />
          </linearGradient>
        </defs>

        {/* 纤细金线挂绳 */}
        <line
          x1="48"
          y1="0"
          x2="48"
          y2="24"
          stroke="#fde68a"
          strokeOpacity="0.85"
          strokeWidth="1.6"
        />
        <circle cx="48" cy="24" r="2.6" fill="#fde68a" />

        {/* 双层雕花顶盖 */}
        <rect x="33" y="25" width="30" height="4" rx="2" fill={`url(#${goldId})`} />
        <rect x="29" y="29" width="38" height="5" rx="2.5" fill={`url(#${goldId})`} />

        {/* 琉璃宫灯主体 */}
        <ellipse
          cx="48"
          cy="66"
          rx="32"
          ry="34"
          fill={`url(#${gradId})`}
          stroke="#fde68a"
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />

        {/* 外层薄纱质感纵向灯骨 */}
        <ellipse
          cx="48"
          cy="66"
          rx="21"
          ry="34"
          fill="none"
          stroke="#fef3c7"
          strokeOpacity="0.22"
          strokeWidth="1"
        />
        <ellipse
          cx="48"
          cy="66"
          rx="10"
          ry="34"
          fill="none"
          stroke="#fef3c7"
          strokeOpacity="0.16"
          strokeWidth="0.9"
        />

        {/* 宫灯腰部回纹金环 */}
        <path
          d="M 19 52 Q 48 56 77 52"
          fill="none"
          stroke="#fde68a"
          strokeOpacity="0.35"
          strokeWidth="0.9"
        />
        <path
          d="M 19 80 Q 48 84 77 80"
          fill="none"
          stroke="#fde68a"
          strokeOpacity="0.35"
          strokeWidth="0.9"
        />

        {/* 中心鎏金团花框 */}
        <circle
          cx="48"
          cy="66"
          r="14.5"
          fill="#4c0519"
          fillOpacity="0.62"
          stroke="#fde68a"
          strokeOpacity="0.85"
          strokeWidth="1.1"
        />
        <circle
          cx="48"
          cy="66"
          r="11.5"
          fill="none"
          stroke="#f59e0b"
          strokeOpacity="0.45"
          strokeWidth="0.7"
        />
        <text
          x="48"
          y="71"
          textAnchor="middle"
          fill="#fef3c7"
          fontSize={label.length > 2 ? '8.8' : '14.5'}
          fontWeight="700"
          letterSpacing="0.5"
        >
          {label}
        </text>

        {/* 双层底托 */}
        <rect x="30" y="98" width="36" height="5" rx="2.5" fill={`url(#${goldId})`} />
        <rect x="35" y="103" width="26" height="4" rx="2" fill={`url(#${goldId})`} />

        {/* 吉祥结与金穗垂坠流苏 */}
        <path
          d="M 48 107 L 53 113 L 48 119 L 43 113 Z"
          fill="#e11d48"
          stroke="#fde68a"
          strokeWidth="1"
        />
        <line x1="42" y1="119" x2="39" y2="146" stroke="#f59e0b" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="45" y1="119" x2="44" y2="151" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="48" y1="119" x2="48" y2="154" stroke="#fef3c7" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="51" y1="119" x2="52" y2="151" stroke="#fde68a" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="54" y1="119" x2="57" y2="146" stroke="#f59e0b" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </div>
  );
}

export function FestiveBackdrop() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* 极淡祥云窗格底纹 */}
      <div className="bg-festive-pattern absolute inset-0 opacity-65" />

      {/* 淡雅祥云曲线剪影 */}
      <svg
        viewBox="0 0 1440 900"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 h-full w-full opacity-[0.06]"
      >
        <path
          d="M-80 220 Q 220 120 520 210 T 1120 180 T 1520 220"
          fill="none"
          stroke="#fde68a"
          strokeWidth="1.5"
        />
        <path
          d="M-60 720 Q 320 620 680 710 T 1480 680"
          fill="none"
          stroke="#fde68a"
          strokeWidth="1.2"
        />
      </svg>

      {/* 顶部灯笼暖金晕光 */}
      <div className="animate-halo-breathe absolute -top-32 left-1/2 h-96 w-[48rem] -translate-x-1/2 rounded-full bg-amber-500/12 blur-3xl" />
      {/* 多层次暖朱红氛围景深光斑 */}
      <div className="absolute -left-28 top-1/4 h-80 w-80 rounded-full bg-rose-700/18 blur-3xl" />
      <div className="absolute -right-24 bottom-1/4 h-96 w-96 rounded-full bg-amber-500/10 blur-3xl" />
    </div>
  );
}

export function CornerOrnaments() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]" aria-hidden="true">
      <span className="absolute left-2.5 top-2.5 h-3.5 w-3.5 rounded-tl border-l-2 border-t-2 border-amber-300/60" />
      <span className="absolute right-2.5 top-2.5 h-3.5 w-3.5 rounded-tr border-r-2 border-t-2 border-amber-300/60" />
      <span className="absolute bottom-2.5 left-2.5 h-3.5 w-3.5 rounded-bl border-b-2 border-l-2 border-amber-300/60" />
      <span className="absolute bottom-2.5 right-2.5 h-3.5 w-3.5 rounded-br border-b-2 border-r-2 border-amber-300/60" />
    </div>
  );
}
