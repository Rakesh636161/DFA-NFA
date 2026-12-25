import { useState } from 'react';
import { CircuitBackdrop } from './components/CircuitBackdrop';
import { ConstructionLabView } from './components/ConstructionLabView';
import { DfaMinimizationView } from './components/DfaMinimizationView';
import { HomeView } from './components/HomeView';
import { Navbar, NavSection } from './components/Navbar';
import { NfaToDfaView } from './components/NfaToDfaView';

export default function App() {
  const [section, setSection] = useState<NavSection>('home');

  return (
    <div className="relative min-h-screen flex flex-col bg-[#050a18] text-slate-100">
      <CircuitBackdrop />

      <Navbar activeSection={section} onNavigate={setSection} />

      <main className="relative z-10 flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 py-6 sm:py-8">
        {section === 'home' && <HomeView onSelectSection={setSection} />}

        {section === 'dfa' && (
          <ConstructionLabView
            key="dfa-lab"
            mode="DFA"
            onBackHome={() => setSection('home')}
          />
        )}

        {section === 'nfa' && (
          <ConstructionLabView
            key="nfa-lab"
            mode="NFA"
            onBackHome={() => setSection('home')}
          />
        )}

        {section === 'nfa-to-dfa' && (
          <NfaToDfaView
            key="nfa-to-dfa-lab"
            onBackHome={() => setSection('home')}
          />
        )}

        {section === 'dfa-minimization' && (
          <DfaMinimizationView
            key="dfa-minimization-lab"
            onBackHome={() => setSection('home')}
          />
        )}
      </main>
    </div>
  );
}
