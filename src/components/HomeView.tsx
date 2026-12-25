import { ArrowRight, Cpu, GitBranch, GitCompare, Minimize2 } from 'lucide-react';
import { useState } from 'react';
import { NavSection } from './Navbar';
import { RobotMascot, RobotMood } from './RobotMascot';

interface HomeViewProps {
  onSelectSection: (section: Exclude<NavSection, 'home'>) => void;
}

export function HomeView({ onSelectSection }: HomeViewProps) {
  const [mood, setMood] = useState<RobotMood>('idle');

  return (
    <section className="relative flex min-h-[calc(100vh-8rem)] flex-col items-center justify-center py-6 sm:py-10">
      <div className="mx-auto w-full max-w-4xl text-center space-y-6">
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

        {/* Four Main Lab Objectives: DFA, NFA, NFA TO DFA CONVERSION, DFA MINIMIZATION */}
        <div
          className="mx-auto grid max-w-3xl grid-cols-1 sm:grid-cols-2 gap-5 pt-2"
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

          {/* 3. NFA TO DFA CONVERSION */}
          <button
            type="button"
            onClick={() => onSelectSection('nfa-to-dfa')}
            onMouseEnter={() => setMood('nfa-to-dfa')}
            onFocus={() => setMood('nfa-to-dfa')}
            className="group relative flex flex-col items-center justify-between rounded-2xl border border-indigo-500/35 bg-[#0b1530]/85 p-7 text-center shadow-[0_0_24px_rgba(99,102,241,0.14)] hover:-translate-y-1 hover:border-indigo-400/80 hover:shadow-[0_0_32px_rgba(129,140,248,0.36)] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-indigo-400/30 bg-indigo-500/15 text-indigo-300 group-hover:scale-105 transition-transform">
              <GitCompare className="h-6 w-6" />
            </div>
            <div className="mt-4 space-y-1">
              <div className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white">
                NFA TO DFA CONVERSION
              </div>
              <p className="text-xs text-slate-300">
                Subset Construction &amp; ε-Closure Lab
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-300 group-hover:text-indigo-200">
              <span>Enter Lab</span>
              <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* 4. DFA MINIMIZATION */}
          <button
            type="button"
            onClick={() => onSelectSection('dfa-minimization')}
            onMouseEnter={() => setMood('dfa-minimization')}
            onFocus={() => setMood('dfa-minimization')}
            className="group relative flex flex-col items-center justify-between rounded-2xl border border-cyan-500/35 bg-[#0b1530]/85 p-7 text-center shadow-[0_0_24px_rgba(6,182,212,0.14)] hover:-translate-y-1 hover:border-cyan-400/80 hover:shadow-[0_0_32px_rgba(34,211,238,0.34)] transition-all duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300 group-hover:scale-105 transition-transform">
              <Minimize2 className="h-6 w-6" />
            </div>
            <div className="mt-4 space-y-1">
              <div className="font-display text-xl sm:text-2xl font-bold tracking-wide text-white">
                DFA MINIMIZATION
              </div>
              <p className="text-xs text-slate-300">
                Table Filling &amp; State Elimination
              </p>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 group-hover:text-cyan-200">
              <span>Enter Lab</span>
              <ArrowRight className="h-3.5 w-3.5 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}
