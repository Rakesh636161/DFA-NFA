import { ArrowLeft, Layers, Sparkles } from 'lucide-react';
import { useState } from 'react';
import { solveAutomatonLocally } from '../engine/localSolver';
import { AutomatonSpec, AutomatonType, EPSILON, SolveOutcome } from '../engine/types';
import { InteractiveSimulator } from './InteractiveSimulator';
import { ProgressiveConstructionPanel } from './ProgressiveConstructionPanel';
import { QuestionInputPanel } from './QuestionInputPanel';
import { StateDiagram } from './StateDiagram';
import { TransitionTable } from './TransitionTable';

interface ConstructionLabViewProps {
  mode: AutomatonType;
  onBackHome: () => void;
}

export function ConstructionLabView({ mode, onBackHome }: ConstructionLabViewProps) {
  const isNfa = mode === 'NFA';

  const [prompt, setPrompt] = useState(
    isNfa
      ? 'Construct an NFA over Σ = {0,1} that accepts strings ending with 00 or 11.'
      : 'Construct a DFA over Σ = {0,1} that accepts all strings ending with 01.'
  );
  const [loading, setLoading] = useState(false);
  const [outcome, setOutcome] = useState<SolveOutcome | null>(null);

  const solveProblem = (payload: { prompt: string }) => {
    setLoading(true);
    try {
      const data = solveAutomatonLocally(payload.prompt, mode);
      setOutcome(data);
    } finally {
      setLoading(false);
    }
  };

  const solvedSpec: AutomatonSpec | null =
    outcome?.status === 'solved' ? outcome.automaton : null;

  const initialNode = solvedSpec?.states.find((s) => s.id === solvedSpec.initialState);
  const finalNodes = solvedSpec?.states.filter((s) => s.isAccepting) ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      {/* Lab Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200 cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Home</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
            {isNfa ? 'NFA CONSTRUCTION LAB' : 'DFA CONSTRUCTION LAB'}
          </h1>
        </div>
      </div>

      {/* Question Input + Solve */}
      <QuestionInputPanel
        label={isNfa ? 'NFA Problem Input' : 'DFA Problem Input'}
        placeholder={
          isNfa
            ? 'Construct an NFA over Σ = {0,1} that accepts strings ending with 00 or 11.'
            : 'Construct a DFA where |w| mod 3 ≥ |w| mod 2.'
        }
        accent={isNfa ? 'violet' : 'blue'}
        prompt={prompt}
        onPromptChange={setPrompt}
        loading={loading}
        onSubmit={solveProblem}
        clarification={
          outcome?.status === 'clarification'
            ? {
                message: outcome.message,
                questions: outcome.questions,
                suggestions: outcome.suggestions,
              }
            : null
        }
        errorMessage={outcome?.status === 'error' ? outcome.message : null}
        errorCategory={outcome?.status === 'error' ? outcome.errorCategory : undefined}
        onSelectSuggestion={(s) => {
          setPrompt(s);
          solveProblem({ prompt: s });
        }}
      />

      {/* Complete 11-Section Mathematical Solution */}
      {solvedSpec && (
        <div className="space-y-6 pt-2">
          {/* 1. Understanding Your Question */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-cyan-300">
              1. Understanding Your Question
            </h2>
            <p className="text-sm leading-relaxed text-slate-200">
              {solvedSpec.problemInterpretation?.plainEnglish || solvedSpec.understanding}
            </p>
            {solvedSpec.problemInterpretation && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1 text-xs sm:text-sm">
                <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                  <div className="text-xs text-slate-400">Automaton Type</div>
                  <div className="mt-0.5 font-semibold text-white">
                    {solvedSpec.problemInterpretation.automatonType}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                  <div className="text-xs text-slate-400">Input Alphabet (Σ)</div>
                  <div className="mt-0.5 font-mono font-semibold text-cyan-200">
                    {`{${solvedSpec.problemInterpretation.alphabet.join(', ')}}`}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                  <div className="text-xs text-slate-400">Problem Category</div>
                  <div className="mt-0.5 font-semibold text-violet-200">
                    {solvedSpec.problemInterpretation.category}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5 sm:col-span-2 lg:col-span-2">
                  <div className="text-xs text-slate-400">Mathematical Operations</div>
                  <div className="mt-0.5 font-mono text-slate-200">
                    {solvedSpec.problemInterpretation.operations.join('  •  ')}
                  </div>
                </div>
                <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                  <div className="text-xs text-slate-400">Construction Method</div>
                  <div className="mt-0.5 font-semibold text-cyan-100">
                    {solvedSpec.problemInterpretation.constructionMethod}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* 2. Mathematical interpretation */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-cyan-300">
              2. Mathematical Interpretation
            </h2>
            <p className="text-sm leading-relaxed text-slate-200">
              {solvedSpec.mathInterpretation || solvedSpec.requiredCondition}
            </p>
            <div className="rounded-lg border border-slate-800 bg-[#071024] px-4 py-3 text-xs sm:text-sm font-mono text-cyan-200">
              Formal Condition: {solvedSpec.requiredCondition}
            </div>

            {/* Dynamic Remainder Evaluation Truth Table (for modular length problems) */}
            {solvedSpec.remainderDerivation && (
              <div className="space-y-2.5 pt-1">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-violet-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>
                    Remainder Truth Table — LCM({solvedSpec.remainderDerivation.moduli.join(', ')}) ={' '}
                    {solvedSpec.remainderDerivation.lcm}
                  </span>
                </div>
                <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#071024]">
                  <table className="w-full border-collapse text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-slate-800 bg-[#0b1530] text-slate-300">
                        {solvedSpec.remainderDerivation.headers.map((hdr) => (
                          <th key={hdr} className="px-3.5 py-2.5 font-semibold whitespace-nowrap">
                            {hdr}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                      {solvedSpec.remainderDerivation.rows.map((row) => (
                        <tr
                          key={row.stateId}
                          className={row.accepted ? 'bg-emerald-500/8' : 'bg-transparent'}
                        >
                          {row.cells.map((cell, idx) => {
                            const isResult = idx === row.cells.length - 1;
                            return (
                              <td
                                key={idx}
                                className={`px-3.5 py-2 whitespace-nowrap ${
                                  isResult
                                    ? row.accepted
                                      ? 'font-bold text-emerald-300'
                                      : 'font-semibold text-rose-300'
                                    : idx === 0
                                      ? 'font-semibold text-white'
                                      : 'text-slate-300'
                                }`}
                              >
                                {cell}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Product & Minimization Analysis (when combined languages are solved) */}
            {solvedSpec.productDerivation && (
              <div className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-4 space-y-1.5 text-xs sm:text-sm text-slate-200">
                <div className="flex items-center gap-2 font-semibold text-violet-200">
                  <Layers className="h-4 w-4 text-violet-300" />
                  <span>
                    {solvedSpec.productDerivation.wasMinimized
                      ? 'Product Construction & Minimization Analysis'
                      : 'Combined Automata Algebra Analysis'}
                  </span>
                </div>
                <p>
                  Components combined ({solvedSpec.productDerivation.operator}):{' '}
                  <code className="font-mono text-cyan-200">
                    {solvedSpec.productDerivation.components.join(' , ')}
                  </code>
                </p>
                <p className="text-slate-300">
                  {solvedSpec.productDerivation.minimizationNote}
                </p>
              </div>
            )}
          </section>

          {/* 3. Given alphabet */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-cyan-300">
              3. Given Alphabet
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <div className="text-xs text-slate-400">Automaton Model</div>
                <div className="mt-1 font-semibold text-white">
                  {solvedSpec.type === 'DFA'
                    ? 'Deterministic Finite Automaton (DFA)'
                    : solvedSpec.hasEpsilon
                      ? 'Non-Deterministic Finite Automaton with ε-transitions'
                      : 'Non-Deterministic Finite Automaton (NFA)'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Input Alphabet (Σ)</div>
                <div className="mt-1 font-mono font-semibold text-cyan-200">
                  {`Σ = {${solvedSpec.alphabet.join(', ')}}`}
                </div>
              </div>
            </div>
          </section>

          {/* 4. State construction */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-cyan-300">
              4. State Construction
            </h2>
            {solvedSpec.constructionRationale && (
              <p className="text-sm text-cyan-100/90 rounded-lg border border-cyan-500/25 bg-[#071024] px-4 py-2.5">
                {solvedSpec.constructionRationale}
              </p>
            )}
            <div className="divide-y divide-slate-800">
              {solvedSpec.states.map((s) => (
                <div
                  key={s.id}
                  className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 py-2.5 text-sm"
                >
                  <div className="w-36 shrink-0 font-mono font-semibold text-white">
                    {s.label}
                    {(s.isInitial || s.isAccepting) && (
                      <span className="ml-1.5 text-xs font-sans font-normal text-cyan-300">
                        (
                        {[s.isInitial ? 'Start' : '', s.isAccepting ? 'Final' : '']
                          .filter(Boolean)
                          .join(', ')}
                        )
                      </span>
                    )}
                  </div>
                  <div className="text-slate-300">{s.meaning}</div>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-800 pt-4 space-y-2">
              <h3 className="text-xs font-semibold tracking-wider text-slate-400">
                TRANSITION EXPLANATIONS
              </h3>
              <div className="divide-y divide-slate-800/70">
                {solvedSpec.transitions.map((t, idx) => (
                  <div
                    key={`${t.from}-${t.symbol}-${t.to}-${idx}`}
                    className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 py-2 text-sm"
                  >
                    <code className="w-36 shrink-0 font-mono text-xs sm:text-sm font-semibold text-violet-300">
                      δ({t.from}, {t.symbol === EPSILON ? 'ε' : t.symbol}) → {t.to}
                    </code>
                    <span className="text-slate-300">{t.reason}</span>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* 5. Initial state & 6. Final states */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-2">
              <h2 className="font-display text-base font-bold text-cyan-300">
                5. Initial State
              </h2>
              <div className="font-mono text-lg font-bold text-white">
                {solvedSpec.initialState}
              </div>
              <p className="text-sm text-slate-300">
                {initialNode?.meaning || `Computation begins at ${solvedSpec.initialState}.`}
              </p>
            </section>

            <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-2">
              <h2 className="font-display text-base font-bold text-cyan-300">
                6. Final States
              </h2>
              <div className="font-mono text-lg font-bold text-emerald-300">
                {solvedSpec.acceptingStates.length > 0
                  ? `F = {${solvedSpec.acceptingStates.join(', ')}}`
                  : 'F = ∅'}
              </div>
              <p className="text-sm text-slate-300">
                {finalNodes.length > 0
                  ? solvedSpec.acceptingCondition
                  : 'No accepting states exist for this condition.'}
              </p>
            </section>
          </div>

          {/* 7. Transition table */}
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold text-cyan-300 px-1">
              7. Transition Table
            </h2>
            <TransitionTable spec={solvedSpec} />
          </section>

          {/* 8. Complete State diagram */}
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold text-cyan-300 px-1">
              8. State Diagram
            </h2>
            <StateDiagram spec={solvedSpec} />
          </section>

          {/* 9. Progressive construction simulation */}
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold text-cyan-300 px-1">
              9. Progressive Construction Simulation
            </h2>
            <ProgressiveConstructionPanel spec={solvedSpec} />
          </section>

          {/* 10. String simulation */}
          <section className="space-y-3">
            <h2 className="font-display text-base font-bold text-cyan-300 px-1">
              10. String Simulation
            </h2>
            <InteractiveSimulator spec={solvedSpec} />
          </section>

          {/* 11. Final conclusion */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-2">
            <h2 className="font-display text-base font-bold text-cyan-300">
              11. Final Conclusion
            </h2>
            <p className="text-sm leading-relaxed text-slate-200">
              {solvedSpec.conclusion}
            </p>
          </section>
        </div>
      )}
    </div>
  );
}
