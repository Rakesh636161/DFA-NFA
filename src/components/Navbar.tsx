import { Menu, X } from 'lucide-react';
import { useState } from 'react';

export type NavSection =
  | 'home'
  | 'dfa'
  | 'nfa'
  | 'nfa-to-dfa'
  | 'dfa-minimization';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
}

const NAV_ITEMS: { id: NavSection; label: string }[] = [
  { id: 'home', label: 'HOME' },
  { id: 'dfa', label: 'DFA' },
  { id: 'nfa', label: 'NFA' },
  { id: 'nfa-to-dfa', label: 'NFA TO DFA' },
  { id: 'dfa-minimization', label: 'DFA MINIMIZATION' },
];

export function Navbar({ activeSection, onNavigate }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleClick = (section: NavSection) => {
    onNavigate(section);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-cyan-500/20 bg-[#060d20]/90 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={() => handleClick('home')}
          className="font-display text-base font-bold tracking-wider text-white whitespace-nowrap shrink-0 cursor-pointer hover:text-cyan-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded"
        >
          AUTOMATA LAB
        </button>

        {/* Zone 2: Lab navigation */}
        <nav
          aria-label="Main Navigation"
          className="hidden md:flex items-center gap-5 lg:gap-7 text-xs font-semibold tracking-widest"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleClick(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative py-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded ${
                  isActive
                    ? 'text-cyan-300'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[14px] h-0.5 bg-gradient-to-r from-blue-500 via-cyan-400 to-violet-500"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Back to Home quick action on subpages + mobile menu */}
        <div className="flex items-center gap-3 shrink-0">
          {activeSection !== 'home' ? (
            <button
              type="button"
              onClick={() => handleClick('home')}
              className="hidden md:inline-flex items-center px-3.5 py-1.5 text-xs font-semibold tracking-wider text-cyan-200 rounded-lg border border-cyan-500/35 bg-cyan-500/10 hover:bg-cyan-500/20 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              LAB HOME
            </button>
          ) : (
            <span className="hidden md:inline-block w-20" aria-hidden="true" />
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex md:hidden items-center justify-center h-10 w-10 rounded-lg border border-cyan-500/30 bg-[#0b142c] text-slate-200 hover:text-white cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Mobile Navigation"
          className="md:hidden border-t border-cyan-500/20 bg-[#070f24] px-4 py-3 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleClick(item.id)}
                className={`flex w-full items-center px-3 py-2.5 text-xs font-semibold tracking-widest rounded-lg cursor-pointer ${
                  isActive
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-300 hover:bg-white/5 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
