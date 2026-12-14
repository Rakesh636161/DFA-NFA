const PARTICLES = [
  { left: '8%', top: '18%', size: 4, delay: '0s', color: 'bg-cyan-400' },
  { left: '16%', top: '68%', size: 3, delay: '1.2s', color: 'bg-blue-400' },
  { left: '24%', top: '34%', size: 5, delay: '2.1s', color: 'bg-violet-400' },
  { left: '38%', top: '82%', size: 3, delay: '0.7s', color: 'bg-cyan-300' },
  { left: '62%', top: '16%', size: 4, delay: '1.8s', color: 'bg-blue-400' },
  { left: '74%', top: '74%', size: 5, delay: '0.4s', color: 'bg-violet-400' },
  { left: '85%', top: '28%', size: 3, delay: '2.7s', color: 'bg-cyan-400' },
  { left: '91%', top: '58%', size: 4, delay: '1.5s', color: 'bg-blue-300' },
];

export function CircuitBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Ambient radial lighting */}
      <div className="absolute -top-40 left-1/4 h-[520px] w-[520px] rounded-full bg-blue-600/15 blur-[130px]" />
      <div className="absolute top-1/3 right-1/6 h-[460px] w-[460px] rounded-full bg-violet-600/15 blur-[130px]" />
      <div className="absolute -bottom-32 left-1/3 h-[420px] w-[420px] rounded-full bg-cyan-500/10 blur-[120px]" />

      {/* Subtle architectural circuit SVG lines */}
      <svg
        className="absolute inset-0 h-full w-full opacity-25"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <pattern
            id="lab-circuit-grid"
            width="120"
            height="120"
            patternUnits="userSpaceOnUse"
          >
            <path
              d="M 0 60 H 42 L 54 48 H 96 M 60 0 V 36 L 72 48 V 120"
              fill="none"
              stroke="rgba(56, 189, 248, 0.22)"
              strokeWidth="1"
            />
            <circle cx="96" cy="48" r="2.2" fill="rgba(56, 189, 248, 0.45)" />
            <circle cx="42" cy="60" r="1.8" fill="rgba(139, 92, 246, 0.45)" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#lab-circuit-grid)" className="circuit-trace" />
      </svg>

      {/* Floating ambient particles */}
      {PARTICLES.map((p, idx) => (
        <span
          key={idx}
          style={{
            left: p.left,
            top: p.top,
            width: `${p.size}px`,
            height: `${p.size}px`,
            animationDelay: p.delay,
          }}
          className={`lab-particle absolute rounded-full ${p.color} blur-[0.5px]`}
        />
      ))}
    </div>
  );
}
