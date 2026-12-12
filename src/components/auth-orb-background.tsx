export function AuthOrbBackground() {
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 overflow-hidden bg-background"
    >
      <div className="auth-orb-bg absolute inset-0" />
      <div className="auth-orb-fade absolute inset-0" />

      <div className="auth-orb absolute top-1/2 left-1/2 w-[125vmin] max-w-[1400px]">
        <svg
          viewBox="0 0 1200 800"
          fill="none"
          className="h-auto w-full drop-shadow-[0_40px_120px_rgba(37,99,235,0.22)] dark:drop-shadow-[0_40px_120px_rgba(37,99,235,0.35)]"
        >
          <defs>
            <radialGradient id="orb-glow" cx="0" cy="0" r="1" gradientTransform="translate(600 410) rotate(90) scale(430 620)" gradientUnits="userSpaceOnUse">
              <stop stopColor="var(--auth-orb-glow)" stopOpacity="0.30" />
              <stop offset="0.55" stopColor="var(--auth-orb-glow-2)" stopOpacity="0.18" />
              <stop offset="1" stopColor="var(--auth-orb-glow-3)" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="orb-ring" x1="250" y1="520" x2="930" y2="280" gradientUnits="userSpaceOnUse">
              <stop stopColor="var(--auth-orb-ring-1)" stopOpacity="0.75" />
              <stop offset="0.42" stopColor="#FFFFFF" stopOpacity="0.7" />
              <stop offset="0.72" stopColor="var(--auth-orb-ring-2)" stopOpacity="0.55" />
              <stop offset="1" stopColor="var(--auth-orb-ring-3)" stopOpacity="0.35" />
            </linearGradient>
            <linearGradient id="orb-ring-soft" x1="280" y1="270" x2="920" y2="560" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" stopOpacity="0.16" />
              <stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.32" />
              <stop offset="1" stopColor="var(--auth-orb-ring-1)" stopOpacity="0.08" />
            </linearGradient>
            <radialGradient id="orb-core" cx="0" cy="0" r="1" gradientTransform="translate(600 410) rotate(90) scale(210 90)" gradientUnits="userSpaceOnUse">
              <stop stopColor="var(--auth-orb-core-1)" stopOpacity="0.95" />
              <stop offset="0.7" stopColor="var(--auth-orb-core-2)" stopOpacity="0.9" />
              <stop offset="1" stopColor="var(--auth-orb-glow-3)" stopOpacity="0.4" />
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

      <div className="auth-star absolute top-[12%] left-[28%] size-1.5 rounded-full bg-[var(--auth-star)] blur-[1px]" />
      <div className="auth-star absolute top-[16%] right-[20%] size-1 rounded-full bg-[var(--auth-star)] blur-[1px] [animation-delay:-3s]" />
      <div className="auth-star absolute bottom-[20%] left-[18%] size-1 rounded-full bg-[var(--auth-star)] blur-[1px] [animation-delay:-6s]" />
      <div className="auth-star absolute right-[32%] bottom-[14%] size-2 rounded-full bg-[var(--auth-star)] blur-[1px] [animation-delay:-9s]" />
    </div>
  );
}
