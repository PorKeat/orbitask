export function AuthOrbBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden bg-[#08050f]"
    >
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_10%,rgba(124,58,237,0.28),transparent_55%),radial-gradient(ellipse_at_85%_0%,rgba(217,70,239,0.16),transparent_45%),radial-gradient(ellipse_at_50%_100%,rgba(76,29,149,0.22),transparent_55%)]" />
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgba(8,5,15,0)_0%,rgba(8,5,15,0.25)_60%,rgba(8,5,15,0.75)_100%)]" />

      <div className="auth-orb absolute top-1/2 left-1/2 w-[125vmin] max-w-[1400px]">
        <svg
          viewBox="0 0 1200 800"
          fill="none"
          className="h-auto w-full drop-shadow-[0_40px_120px_rgba(124,58,237,0.35)]"
        >
          <defs>
            <radialGradient id="orb-glow" cx="0" cy="0" r="1" gradientTransform="translate(600 410) rotate(90) scale(430 620)" gradientUnits="userSpaceOnUse">
              <stop stopColor="#7C3AED" stopOpacity="0.32" />
              <stop offset="0.55" stopColor="#4C1D95" stopOpacity="0.16" />
              <stop offset="1" stopColor="#08050F" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="orb-ring" x1="250" y1="520" x2="930" y2="280" gradientUnits="userSpaceOnUse">
              <stop stopColor="#A78BFA" stopOpacity="0.75" />
              <stop offset="0.42" stopColor="#FFFFFF" stopOpacity="0.7" />
              <stop offset="0.72" stopColor="#C4B5FD" stopOpacity="0.55" />
              <stop offset="1" stopColor="#E879F9" stopOpacity="0.35" />
            </linearGradient>
            <linearGradient id="orb-ring-soft" x1="280" y1="270" x2="920" y2="560" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" stopOpacity="0.16" />
              <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.32" />
              <stop offset="1" stopColor="#C4B5FD" stopOpacity="0.08" />
            </linearGradient>
            <radialGradient id="orb-core" cx="0" cy="0" r="1" gradientTransform="translate(600 410) rotate(90) scale(210 90)" gradientUnits="userSpaceOnUse">
              <stop stopColor="#171021" stopOpacity="0.95" />
              <stop offset="0.7" stopColor="#0D0818" stopOpacity="0.9" />
              <stop offset="1" stopColor="#08050F" stopOpacity="0.4" />
            </radialGradient>
            <filter id="orb-blur" x="-20%" y="-40%" width="140%" height="180%">
              <feGaussianBlur stdDeviation="22" />
            </filter>
          </defs>

          <ellipse cx="600" cy="420" rx="520" ry="250" fill="url(#orb-glow)" filter="url(#orb-blur)" />
          <ellipse cx="600" cy="420" rx="430" ry="174" fill="url(#orb-core)" />
          <ellipse cx="600" cy="420" rx="430" ry="174" stroke="url(#orb-ring-soft)" strokeWidth="3" />
          <ellipse cx="600" cy="410" rx="372" ry="148" transform="rotate(-7 600 410)" stroke="url(#orb-ring)" strokeWidth="9" opacity="0.9" />
          <ellipse cx="600" cy="408" rx="338" ry="132" transform="rotate(-7 600 408)" stroke="#FFFFFF" strokeOpacity="0.2" strokeWidth="2" />
          <ellipse cx="600" cy="420" rx="290" ry="108" transform="rotate(3 600 420)" stroke="url(#orb-ring-soft)" strokeWidth="2.5" />
          <ellipse cx="600" cy="414" rx="220" ry="80" transform="rotate(-4 600 414)" stroke="#FFFFFF" strokeOpacity="0.14" strokeWidth="1.5" />
          <ellipse cx="600" cy="400" rx="390" ry="158" transform="rotate(11 600 400)" stroke="url(#orb-ring-soft)" strokeWidth="2" opacity="0.45" />
        </svg>
      </div>

      <div className="auth-star absolute top-[12%] left-[28%] size-1.5 rounded-full bg-white/70 blur-[1px]" />
      <div className="auth-star absolute top-[16%] right-[20%] size-1 rounded-full bg-white/60 blur-[1px] [animation-delay:-3s]" />
      <div className="auth-star absolute bottom-[20%] left-[18%] size-1 rounded-full bg-white/40 blur-[1px] [animation-delay:-6s]" />
      <div className="auth-star absolute right-[32%] bottom-[14%] size-2 rounded-full bg-white/60 blur-[1px] [animation-delay:-9s]" />
    </div>
  );
}
