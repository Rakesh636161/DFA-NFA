export type RobotMood =
  | 'idle'
  | 'dfa'
  | 'nfa'
  | 'nfa-to-dfa'
  | 'dfa-minimization';

interface RobotMascotProps {
  mood?: RobotMood;
}

export function RobotMascot({ mood = 'idle' }: RobotMascotProps) {
  const accentColor =
    mood === 'nfa' || mood === 'nfa-to-dfa'
      ? '#a78bfa'
      : mood === 'dfa-minimization'
        ? '#22d3ee'
        : '#38bdf8';

  const secondaryGlow =
    mood === 'nfa' || mood === 'nfa-to-dfa'
      ? 'rgba(139, 92, 246, 0.45)'
      : mood === 'dfa-minimization'
        ? 'rgba(6, 182, 212, 0.45)'
        : 'rgba(59, 130, 246, 0.45)';

  const headRotate =
    mood === 'dfa' || mood === 'dfa-minimization'
      ? -4
      : mood === 'nfa' || mood === 'nfa-to-dfa'
        ? 4
        : 0;

  return (
    <div
      className="relative mx-auto flex items-center justify-center select-none"
      aria-hidden="true"
    >
      {/* Ambient Aura Behind Robot */}
      <div
        style={{ background: `radial-gradient(circle, ${secondaryGlow} 0%, transparent 70%)` }}
        className="robot-aura absolute h-56 w-56 sm:h-64 sm:w-64 rounded-full blur-xl pointer-events-none"
      />

      {/* Levitating Robot Body */}
      <div className="robot-float relative z-10">
        <svg
          width="210"
          height="220"
          viewBox="0 0 210 220"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="w-44 h-46 sm:w-52 sm:h-54 drop-shadow-[0_12px_28px_rgba(6,182,212,0.22)]"
        >
          <defs>
            <linearGradient id="chassisGrad" x1="35" y1="30" x2="175" y2="195" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="55%" stopColor="#0f172a" />
              <stop offset="100%" stopColor="#091124" />
            </linearGradient>
            <linearGradient id="visorGrad" x1="56" y1="54" x2="154" y2="104" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#040b1a" />
              <stop offset="100%" stopColor="#0c1a38" />
            </linearGradient>
            <linearGradient id="trimGrad" x1="0" y1="0" x2="210" y2="220" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#22d3ee" />
            </linearGradient>
          </defs>

          {/* Hover Thruster Ring Shadow */}
          <ellipse
            cx="105"
            cy="206"
            rx="38"
            ry="7"
            fill={accentColor}
            fillOpacity="0.24"
            className="robot-shadow"
          />

          {/* Left Floating Arm */}
          <g className="robot-arm-left">
            <rect
              x="22"
              y="126"
              width="20"
              height="38"
              rx="10"
              fill="url(#chassisGrad)"
              stroke={accentColor}
              strokeWidth="1.6"
              strokeOpacity="0.7"
            />
            <circle cx="32" cy="145" r="3.5" fill={accentColor} fillOpacity="0.8" />
          </g>

          {/* Right Floating Arm */}
          <g className="robot-arm-right">
            <rect
              x="168"
              y="126"
              width="20"
              height="38"
              rx="10"
              fill="url(#chassisGrad)"
              stroke={accentColor}
              strokeWidth="1.6"
              strokeOpacity="0.7"
            />
            <circle cx="178" cy="145" r="3.5" fill={accentColor} fillOpacity="0.8" />
          </g>

          {/* Torso Chassis */}
          <rect
            x="56"
            y="116"
            width="98"
            height="68"
            rx="24"
            fill="url(#chassisGrad)"
            stroke="url(#trimGrad)"
            strokeWidth="2"
          />
          <rect
            x="68"
            y="128"
            width="74"
            height="44"
            rx="14"
            fill="#071024"
            stroke="rgba(148, 163, 184, 0.18)"
            strokeWidth="1"
          />

          {/* Chest Automata Core Rings */}
          <circle
            cx="105"
            cy="150"
            r="13"
            stroke={accentColor}
            strokeWidth="2"
            strokeOpacity="0.85"
            fill="#040b1a"
          />
          <circle cx="105" cy="150" r="6" fill={accentColor} />
          <circle cx="81" cy="150" r="2.5" fill="#64748b" />
          <circle cx="129" cy="150" r="2.5" fill="#64748b" />
          <line x1="84" y1="150" x2="91" y2="150" stroke={accentColor} strokeWidth="1.3" strokeOpacity="0.6" />
          <line x1="119" y1="150" x2="126" y2="150" stroke={accentColor} strokeWidth="1.3" strokeOpacity="0.6" />

          {/* Lower Thruster Base */}
          <path
            d="M78 184H132L123 196H87L78 184Z"
            fill="#0f172a"
            stroke={accentColor}
            strokeWidth="1.4"
            strokeOpacity="0.65"
          />

          {/* Articulated Head Group */}
          <g
            style={{
              transform: `rotate(${headRotate}deg)`,
              transformOrigin: '105px 108px',
              transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
            }}
          >
            {/* Antenna Stem */}
            <line x1="105" y1="22" x2="105" y2="40" stroke="url(#trimGrad)" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx="105" cy="17" r="6" fill={accentColor} className="circuit-trace" />

            {/* Side Ear Pods */}
            <rect x="38" y="64" width="12" height="30" rx="6" fill="#0f172a" stroke={accentColor} strokeWidth="1.5" />
            <rect x="160" y="64" width="12" height="30" rx="6" fill="#0f172a" stroke={accentColor} strokeWidth="1.5" />

            {/* Main Helmet Head */}
            <rect
              x="47"
              y="38"
              width="116"
              height="76"
              rx="28"
              fill="url(#chassisGrad)"
              stroke="url(#trimGrad)"
              strokeWidth="2.2"
            />

            {/* Dark Glass Visor */}
            <rect
              x="59"
              y="50"
              width="92"
              height="50"
              rx="18"
              fill="url(#visorGrad)"
              stroke={accentColor}
              strokeWidth="1.2"
              strokeOpacity="0.45"
            />

            {/* Blinking Expressive Eyes */}
            <g className="robot-blink">
              {mood === 'nfa' ? (
                <>
                  <path
                    d="M74 74 Q83 64 92 74"
                    stroke={accentColor}
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                  <path
                    d="M118 74 Q127 64 136 74"
                    stroke={accentColor}
                    strokeWidth="4"
                    strokeLinecap="round"
                    fill="none"
                  />
                </>
              ) : (
                <>
                  <rect x="74" y="64" width="17" height="18" rx="8.5" fill={accentColor} />
                  <rect x="119" y="64" width="17" height="18" rx="8.5" fill={accentColor} />
                  <circle cx="79.5" cy="69.5" r="2.6" fill="#ffffff" fillOpacity="0.9" />
                  <circle cx="124.5" cy="69.5" r="2.6" fill="#ffffff" fillOpacity="0.9" />
                </>
              )}
            </g>

            {/* Friendly Robotic Smile */}
            <path
              d="M92 88 Q105 95 118 88"
              stroke={accentColor}
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
              opacity="0.9"
            />
          </g>
        </svg>
      </div>
    </div>
  );
}
