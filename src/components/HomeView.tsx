import { ArrowRight, Cpu, GitBranch } from 'lucide-react';
import { useState } from 'react';
import { RobotMascot, RobotMood } from './RobotMascot';

interface HomeViewProps {
  onSelectSection: (section: 'dfa' | 'nfa') => void;
}

export function HomeView({ onSelectSection }: HomeViewProps) {
  const [mood, setMood] = useState<RobotMood>('idle');

  return (
    <section className="relative flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center py-6 sm:py-10">
      <div className="mx-auto w-full max-w-3xl text-center space-y-6">
        {/* Title & Subtitle */}
        <div className="space-y-2.5">
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white">
            AUTOMATA LAB
          </h1>
          <p className="font-mono text-xs sm:text-sm tracking-[0.24em] text-cyan-300/90">
            THEORY OF COMPUTATION
          </p>
        </div>

        {/* Animated Robotics Mascot */}
        <div className="py-2">
          <RobotMascot mood={mood} />
        </div>

        {/* Strictly Two Main Options: DFA and NFA */}
        <div
          className="mx-auto grid max-w-2xl grid-cols-1 sm:grid-cols-2 gap-5 pt-2"
          onMouseLeave={() => setMood('idle')}
        >
          {/* 1. DFA */}
          <button
            type="button"
            onClick={() => onSelectSection('dfa')}
            onMouseEnter={() => setMood('dfa')}
            onFocus={() => setMood('dfa')}
            className="group relative flex flex-col items-center justify-between rounded-2xl border border-blue-500/35 bg-[#0b1530]/85 p-7 text-center shadow-[0_0_24px_rgba(37,99,235,0.14)] hover:-translate-y-1 hover:border-blue-400/80 hover:shadow-[0_0_32px_rgba(59,130,246,0.34)] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-400/30 bg-blue-500/15 text-blue-300 group-hover:scale-105 transition-transform">
              <Cpu className="h-6 w-6" />
            </div>
            <div className="mt-4 space-y-1">
              <div className="font-display text-2xl font-bold tracking-wide text-white">
                DFA
              </div>
              <p className="text-xs text-slate-300">
                Deterministic Finite Automata
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 group-hover:text-blue-200">
              <span>Enter Lab</span>
              <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* 2. NFA */}
          <button
            type="button"
            onClick={() => onSelectSection('nfa')}
            onMouseEnter={() => setMood('nfa')}
            onFocus={() => setMood('nfa')}
            className="group relative flex flex-col items-center justify-between rounded-2xl border border-violet-500/35 bg-[#0b1530]/85 p-7 text-center shadow-[0_0_24px_rgba(124,58,237,0.14)] hover:-translate-y-1 hover:border-violet-400/80 hover:shadow-[0_0_32px_rgba(139,92,246,0.36)] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-violet-400/30 bg-violet-500/15 text-violet-300 group-hover:scale-105 transition-transform">
              <GitBranch className="h-6 w-6" />
            </div>
            <div className="mt-4 space-y-1">
              <div className="font-display text-2xl font-bold tracking-wide text-white">
                NFA
              </div>
              <p className="text-xs text-slate-300">
                Non-Deterministic Finite Automata
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-300 group-hover:text-violet-200">
              <span>Enter Lab</span>
              <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}
