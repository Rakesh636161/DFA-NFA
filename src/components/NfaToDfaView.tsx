import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  GitCompare,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  parseAutomatonInput,
  parseStructuredAutomatonDraft,
  StructuredAutomatonDraft,
} from '../engine/automatonInputParser';
import {
  NfaToDfaConversionResult,
  runSubsetConstructionWithSteps,
} from '../engine/nfaToDfaEngine';
import { EPSILON, ErrorCategory } from '../engine/types';
import { AutomatonInputStudio, InputPreset } from './AutomatonInputStudio';
import { InteractiveSimulator } from './InteractiveSimulator';
import { StateDiagram } from './StateDiagram';
import { TransitionTable } from './TransitionTable';

interface NfaToDfaViewProps {
  onBackHome: () => void;
}

const NFA_CONVERSION_PRESETS: InputPreset[] = [
  {
    id: 'nfa-ends-01',
    badge: 'NFA',
    label: 'Ends with 01 (Nondeterministic)',
    text: `Q = {q0, q1, q2}
Σ = {0, 1}
q0 = q0
F = {q2}
δ(q0, 0) = {q0, q1}
δ(q0, 1) = {q0}
δ(q1, 1) = {q2}`,
  },
  {
    id: 'enfa-union',
    badge: 'ε-NFA',
    label: 'ε-NFA (00 or 11)',
    text: 'Construct an NFA over Σ = {0,1} that accepts strings ending with 00 or 11.',
  },
  {
    id: 'nfa-multi-accept',
    badge: 'ε-NFA',
    label: 'Multiple Accepting + ε',
    text: `| State | 0 | 1 | ε |
| -> q0 | {q0} | ∅ | {q1, q3} |
| *q1 | {q2} | ∅ | ∅ |
| *q2 | ∅ | {q2} | ∅ |
| q3 | ∅ | {q4} | ∅ |
| *q4 | {q4} | {q4} | ∅ |`,
  },
  {
    id: 'nfa-dead-set',
    badge: '∅-State',
    label: 'NFA Requiring Empty-Set (∅) State',
    text: `Q = {q0, q1, q2}
Σ = {a, b}
q0 = q0
F = {q2}
δ(q0, a) = {q0, q1}
δ(q1, b) = {q2}`,
  },
];

function formatSubset(subset: string[]): string {
  return subset.length === 0 ? '∅' : `{${subset.join(', ')}}`;
}

export function NfaToDfaView({ onBackHome }: NfaToDfaViewProps) {
  const [prompt, setPrompt] = useState(NFA_CONVERSION_PRESETS[0].text);
  const [loading, setLoading] = useState(false);
  const [conversion, setConversion] = useState<NfaToDfaConversionResult | null>(null);
  const [clarification, setClarification] = useState<{
    message: string;
    questions: string[];
    suggestions: string[];
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCategory, setErrorCategory] = useState<ErrorCategory | undefined>(undefined);
  const [parseNotes, setParseNotes] = useState<string[]>([]);

  // Interactive step simulation state (always starts at Step 1)
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const runConversionFromSpec = (
    specResult: ReturnType<typeof parseAutomatonInput>
  ) => {
    setClarification(null);
    setErrorMsg(null);
    setErrorCategory(undefined);

    if (specResult.status === 'clarification') {
      setConversion(null);
      setClarification({
        message: specResult.message,
        questions: specResult.questions,
        suggestions: specResult.suggestions,
      });
      return;
    }

    if (specResult.status === 'error') {
      setConversion(null);
      setErrorMsg(specResult.message);
      setErrorCategory(specResult.errorCategory);
      return;
    }

    try {
      const result = runSubsetConstructionWithSteps(specResult.automaton);
      setConversion(result);
      setParseNotes(specResult.notes);
      setStepIdx(0);
      setIsPlaying(false);
    } catch (err) {
      setConversion(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to run subset construction on this NFA.'
      );
      setErrorCategory('math_input');
    }
  };

  const handleSubmitText = (text: string) => {
    setLoading(true);
    try {
      const parsed = parseAutomatonInput(text, 'NFA');
      runConversionFromSpec(parsed);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitStructured = (draft: StructuredAutomatonDraft) => {
    setLoading(true);
    try {
      const parsed = parseStructuredAutomatonDraft(draft, 'NFA');
      runConversionFromSpec(parsed);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!conversion || !isPlaying) return;
    if (stepIdx >= conversion.steps.length - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(prev + 1, conversion.steps.length - 1));
    }, 1050);
    return () => window.clearTimeout(timer);
  }, [conversion, isPlaying, stepIdx]);

  const currentStep = conversion
    ? conversion.steps[Math.min(stepIdx, conversion.steps.length - 1)]
    : null;
  const isAtFinalStep = Boolean(conversion && stepIdx === conversion.steps.length - 1);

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
            NFA TO DFA CONVERSION
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Rabin-Scott Subset Construction: enter an NFA transition table or formal 5-tuple directly.
          </p>
        </div>
      </div>

      {/* Input Studio: Transition Table & 5-Tuple */}
      <AutomatonInputStudio
        mode="NFA"
        title="NFA Input — Transition Table or 5-Tuple Definition"
        subtitle="Provide an existing NFA or ε-NFA; reachable DFA subset states ({q0}, {q0, q1}, ...) and complete calculations are generated automatically."
        submitLabel="Convert NFA to DFA"
        accent="violet"
        prompt={prompt}
        onPromptChange={setPrompt}
        presets={NFA_CONVERSION_PRESETS}
        loading={loading}
        onSubmitText={handleSubmitText}
        onSubmitStructured={handleSubmitStructured}
        clarification={clarification}
        errorMessage={errorMsg}
        errorCategory={errorCategory}
        onSelectSuggestion={(s) => {
          setPrompt(s);
          handleSubmitText(s);
        }}
      />

      {/* Complete 11-Section Notebook-Style Solution (Displayed Directly) */}
      {conversion && currentStep && (
        <div className="space-y-6 pt-2">
          {/* 1. Given NFA */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-cyan-300">
                1. Given NFA
              </h2>
              <span className="rounded-full border border-violet-400/40 bg-violet-500/15 px-3 py-0.5 font-mono text-xs font-semibold text-violet-200">
                {conversion.hasEpsilon ? 'ε-NFA (With ε-Transitions)' : 'NFA (Without ε-Transitions)'}
              </span>
            </div>

            {parseNotes.length > 0 && (
              <p className="text-xs text-slate-300 rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2">
                {parseNotes.join(' ')}
              </p>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Original NFA Transition Table
                </h3>
                <TransitionTable spec={conversion.originalNfa} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Original NFA State Diagram
                </h3>
                <StateDiagram spec={conversion.originalNfa} />
              </div>
            </div>
          </section>

          {/* 2. Identify States and Alphabet */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-cyan-300">
              2. Identify States and Alphabet
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              From the given NFA M = (Q, Σ, δ, q₀, F), we identify all five formal components before applying subset construction.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm">
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">States (Q)</div>
                <div className="mt-0.5 font-mono font-semibold text-white">
                  {`{${conversion.originalNfa.states.map((s) => s.id).join(', ')}}`}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Input Alphabet (Σ)</div>
                <div className="mt-0.5 font-mono font-semibold text-cyan-200">
                  {`{${conversion.originalNfa.alphabet.join(', ')}}`}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Initial State (q₀)</div>
                <div className="mt-0.5 font-mono font-semibold text-cyan-300">
                  {conversion.originalNfa.initialState}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Final States (F)</div>
                <div className="mt-0.5 font-mono font-semibold text-emerald-300">
                  {conversion.originalNfa.acceptingStates.length > 0
                    ? `{${conversion.originalNfa.acceptingStates.join(', ')}}`
                    : '∅'}
                </div>
              </div>
            </div>
          </section>

          {/* 3. Calculate Epsilon Closures */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-violet-300" />
              <h2 className="font-display text-base font-bold text-cyan-300">
                3. Calculate Epsilon Closures (ε-Closure)
              </h2>
            </div>
            <p className="text-sm text-slate-200">
              {conversion.hasEpsilon
                ? 'For each state q ∈ Q, ε-closure({q}) is the set of all NFA states reachable from q by taking zero or more ε-transitions.'
                : 'This NFA contains no ε-transitions, so the ε-closure of every state is simply the singleton set containing that state.'}
            </p>
            <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#071024]">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0b1530] text-slate-300">
                    <th className="px-4 py-2.5 font-semibold">State q</th>
                    <th className="px-4 py-2.5 font-semibold">ε-closure({'{q}'})</th>
                    <th className="px-4 py-2.5 font-semibold">Explanation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {conversion.epsilonClosures.map((ec) => (
                    <tr key={ec.stateId}>
                      <td className="px-4 py-2 font-mono font-semibold text-white whitespace-nowrap">
                        {ec.stateId}
                      </td>
                      <td className="px-4 py-2 font-mono text-violet-200 whitespace-nowrap">
                        {formatSubset(ec.closure)}
                      </td>
                      <td className="px-4 py-2 text-slate-300">{ec.explanation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 4. Find the Initial DFA State */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-3">
            <h2 className="font-display text-base font-bold text-cyan-300">
              4. Find the Initial DFA State
            </h2>
            <div className="rounded-lg border border-cyan-500/30 bg-[#071024] px-4 py-3 font-mono text-sm font-bold text-cyan-200">
              {conversion.initialCalculationText}
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">
              The subset construction starts at the {conversion.hasEpsilon ? 'ε-closure of ' : ''}initial NFA state{' '}
              <code className="font-mono text-white">{conversion.originalNfa.initialState}</code>, forming the initial DFA subset state{' '}
              <strong className="font-mono text-cyan-300">{conversion.initialDfaStateId}</strong>.
            </p>
          </section>

          {/* 5. Calculate Each Transition Individually */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-cyan-300">
              5. Calculate Each Transition Individually
            </h2>
            <p className="text-sm text-slate-200">
              For each discovered DFA subset state S and every symbol a ∈ Σ, compute δ'(S, a) ={' '}
              {conversion.hasEpsilon ? 'ε-closure(move(S, a))' : '⋃_{q ∈ S} δ(q, a)'} until no unprocessed combinations remain.
            </p>
            <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#071024]">
              {conversion.transitionCalculations.map((calc) => (
                <div key={calc.stepNumber} className="px-4 py-3 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <code className="font-mono text-xs sm:text-sm font-semibold text-cyan-200">
                      {calc.formulaText}
                    </code>
                    {calc.isNewState ? (
                      <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-300">
                        New State {calc.targetDfaId}
                      </span>
                    ) : (
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-300">
                        Existing {calc.targetDfaId}
                      </span>
                    )}
                  </div>
                  <p className="text-xs sm:text-sm text-slate-300">{calc.explanation}</p>
                </div>
              ))}
            </div>
          </section>

          {/* 6. New Combinations Generated & 7. All Intermediate DFA States */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-cyan-300">
              6. Generated DFA Combinations &amp; 7. All Reachable DFA States
            </h2>
            <p className="text-sm text-slate-200">
              Each distinct reachable subset of NFA states forms a DFA state directly labeled by its subset (for example <code className="font-mono text-cyan-200">{conversion.initialDfaStateId}</code>){conversion.hasDeadState ? ', including the empty-set dead state (∅)' : ''}.
            </p>
            <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#071024]">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0b1530] text-slate-300">
                    <th className="px-4 py-2.5 font-semibold">DFA Subset State</th>
                    <th className="px-4 py-2.5 font-semibold">Role</th>
                    <th className="px-4 py-2.5 font-semibold">How Generated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {conversion.stateMappings.map((row) => (
                    <tr key={row.dfaStateId}>
                      <td className="px-4 py-2.5 font-mono font-bold text-cyan-300 whitespace-nowrap">
                        {row.dfaStateId}
                      </td>
                      <td className="px-4 py-2.5 text-xs whitespace-nowrap">
                        {[
                          row.isInitial ? 'Initial' : '',
                          row.isAccepting ? 'Accepting' : '',
                          row.isDeadState ? 'Dead (∅)' : '',
                        ]
                          .filter(Boolean)
                          .join(', ') || 'Intermediate'}
                      </td>
                      <td className="px-4 py-2.5 text-slate-300">{row.discoveryReason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* 8. Complete Converted DFA Transition Table */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-cyan-300">
              8. Complete DFA Transition Table
            </h2>
            <p className="text-sm text-slate-200">
              Complete deterministic transition table using the exact combined NFA subset states shown in the DFA state diagram.
            </p>
            <TransitionTable spec={conversion.convertedDfa} />
          </section>

          {/* 9. Identify Final States & Final DFA Diagram */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-cyan-300">
              9. Identify Final States &amp; Final DFA Diagram
            </h2>
            <p className="text-sm text-slate-200">
              A DFA subset state S is accepting if and only if S ∩ F_NFA ≠ ∅, where F_NFA ={' '}
              <code className="font-mono text-emerald-300">
                {formatSubset(conversion.originalNfa.acceptingStates)}
              </code>
              .
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {conversion.acceptingChecks.map((ac) => (
                <div
                  key={ac.dfaStateId}
                  className={`rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm ${
                    ac.isAccepting
                      ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-100'
                      : 'border-slate-800 bg-[#071024] text-slate-300'
                  }`}
                >
                  <div className="font-mono font-bold">
                    {ac.dfaStateId} → {ac.isAccepting ? 'Final (Accepting)' : 'Non-Final'}
                  </div>
                  <div className="text-xs opacity-90 mt-0.5">{ac.explanation}</div>
                </div>
              ))}
            </div>

            <div className="rounded-lg border border-emerald-500/30 bg-[#071024] px-4 py-2.5 font-mono text-sm font-bold text-emerald-300">
              Final DFA Accepting Set: F' ={' '}
              {conversion.convertedDfa.acceptingStates.length > 0
                ? `{${conversion.convertedDfa.acceptingStates.join(', ')}}`
                : '∅'}
            </div>

            <div className="space-y-2 pt-1">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Completed DFA State Diagram (Combined NFA Subset States)
              </h3>
              <StateDiagram spec={conversion.convertedDfa} />
            </div>
          </section>

          {/* 10. Interactive Step-by-Step Simulation & Side-by-Side Comparison */}
          <section
            data-testid="nfa-to-dfa-simulation-panel"
            className="rounded-xl border border-cyan-500/30 bg-[#0b1530]/90 p-5 sm:p-6 space-y-5 shadow-[0_0_24px_rgba(6,182,212,0.08)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-cyan-300">
                  10. Interactive Step-by-Step Subset Construction Simulation
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Click Next or Play to watch each combined DFA subset state visibly appear one by one from the NFA.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIdx((p) => Math.max(0, p - 1));
                  }}
                  disabled={stepIdx <= 0}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#071024] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Previous</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIdx((p) => Math.min(conversion.steps.length - 1, p + 1));
                  }}
                  disabled={stepIdx >= conversion.steps.length - 1}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (stepIdx >= conversion.steps.length - 1) {
                      setStepIdx(0);
                      setIsPlaying(true);
                    } else {
                      setIsPlaying((a) => !a);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {isPlaying ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Play</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setStepIdx(0);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#071024] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/60 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Active Step Banner */}
            <div
              data-testid="nfa-to-dfa-step-banner"
              className="rounded-xl border border-cyan-500/30 bg-[#071024] p-4 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Step {currentStep.stepNumber} / {conversion.steps.length} · {currentStep.title}
                </span>
                {currentStep.currentSymbol && (
                  <span className="rounded-md border border-violet-400/40 bg-violet-500/15 px-2.5 py-0.5 font-mono text-xs text-violet-200">
                    Input Symbol: {currentStep.currentSymbol}
                  </span>
                )}
              </div>
              <p className="text-sm text-slate-100 leading-relaxed">{currentStep.explanation}</p>

              {currentStep.phase === 'compute-transition' && currentStep.currentDfaStateId && (
                <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-[#0b1530] px-3.5 py-2.5 font-mono text-xs text-slate-200">
                  <span className="text-cyan-300 font-semibold">
                    {currentStep.currentDfaStateId} = {formatSubset(currentStep.currentSubset)}
                  </span>
                  <span className="text-slate-500">|</span>
                  <span>
                    move({formatSubset(currentStep.currentSubset)}, {currentStep.currentSymbol}) ={' '}
                    <strong className="text-violet-200">
                      {formatSubset(currentStep.moveResult ?? [])}
                    </strong>
                  </span>
                  {conversion.hasEpsilon && (
                    <>
                      <span className="text-slate-500">→</span>
                      <span>
                        {EPSILON}-closure ={' '}
                        <strong className="text-cyan-200">
                          {formatSubset(currentStep.closureResult ?? [])}
                        </strong>
                      </span>
                    </>
                  )}
                  <span className="text-slate-500">⇒</span>
                  <span
                    className={`rounded px-2 py-0.5 font-bold ${
                      currentStep.isNewDfaState
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-cyan-500/15 text-cyan-200 border border-cyan-500/30'
                    }`}
                  >
                    {currentStep.targetDfaStateId}
                    {currentStep.isNewDfaState ? ' (NEW)' : ' (Existing)'}
                  </span>
                </div>
              )}
            </div>

            {/* Dual Progressive Stage */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-violet-300">
                  Source NFA (Active Subset Highlighted)
                </h3>
                <StateDiagram
                  spec={conversion.originalNfa}
                  activeStates={currentStep.highlightedNfaStates}
                  activeTransitions={currentStep.highlightedNfaEdges}
                />
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                  Progressive DFA Construction ({currentStep.visibleDfaStates.length} /{' '}
                  {conversion.convertedDfa.states.length} States Constructed)
                </h3>
                {currentStep.visibleDfaStates.length === 0 ? (
                  <div className="lab-stage-grid flex min-h-[260px] items-center justify-center rounded-xl border border-dashed border-cyan-500/30 p-6 text-center text-xs sm:text-sm text-slate-300">
                    No DFA subset states constructed yet. Click <strong className="mx-1 text-cyan-300">Next</strong> to compute the initial subset{' '}
                    <code className="mx-1 font-mono text-white">{conversion.initialDfaStateId}</code>.
                  </div>
                ) : (
                  <StateDiagram
                    spec={conversion.convertedDfa}
                    visibleStates={currentStep.visibleDfaStates}
                    visibleTransitions={currentStep.visibleDfaTransitions}
                    newlyAddedStates={currentStep.newlyAddedDfaStates}
                    newlyAddedTransitions={currentStep.newlyAddedDfaTransitions}
                    activeStates={
                      currentStep.targetDfaStateId ? [currentStep.targetDfaStateId] : []
                    }
                  />
                )}
              </div>
            </div>

            {/* Progressive Subset Table */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Progressive Subset Construction Table
              </h3>
              <div className="overflow-x-auto rounded-xl border border-cyan-500/20 bg-[#071024]">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 bg-[#0b1530] text-slate-300">
                      <th className="px-4 py-2.5 font-semibold">DFA Subset State</th>
                      {conversion.convertedDfa.alphabet.map((sym) => (
                        <th key={sym} className="px-4 py-2.5 font-semibold font-mono text-cyan-300">
                          δ'(S, {sym})
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono tabular-nums">
                    {currentStep.subsetRowsSnapshot.length === 0 ? (
                      <tr>
                        <td
                          colSpan={1 + conversion.convertedDfa.alphabet.length}
                          className="px-4 py-4 text-center font-sans text-xs text-slate-400"
                        >
                          Step forward to create {conversion.initialDfaStateId} and watch the transition table fill row by row.
                        </td>
                      </tr>
                    ) : (
                      currentStep.subsetRowsSnapshot.map((row) => {
                        const isCurr = currentStep.currentDfaStateId === row.dfaStateId;
                        const isTarget =
                          currentStep.targetDfaStateId === row.dfaStateId &&
                          currentStep.isNewDfaState;
                        const prefix = [row.isInitial ? '→' : '', row.isAccepting ? '*' : '']
                          .filter(Boolean)
                          .join(' ');
                        return (
                          <tr
                            key={row.dfaStateId}
                            className={
                              isTarget
                                ? 'bg-emerald-500/15'
                                : isCurr
                                  ? 'bg-cyan-500/15'
                                  : 'bg-transparent'
                            }
                          >
                            <td className="px-4 py-2.5 font-semibold text-white whitespace-nowrap">
                              {prefix && (
                                <span className="mr-1.5 text-cyan-300">{prefix}</span>
                              )}
                              {row.dfaStateId}
                            </td>
                            {conversion.convertedDfa.alphabet.map((sym) => {
                              const dest = row.transitions[sym];
                              const isActiveCell =
                                isCurr && currentStep.currentSymbol === sym;
                              return (
                                <td
                                  key={sym}
                                  className={`px-4 py-2.5 whitespace-nowrap ${
                                    isActiveCell
                                      ? 'bg-cyan-500/25 font-bold text-cyan-200'
                                      : dest
                                        ? 'text-slate-200'
                                        : 'text-slate-500'
                                  }`}
                                >
                                  {dest ?? '…'}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {isAtFinalStep && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  Progressive simulation finished! All {conversion.convertedDfa.states.length} DFA states (
                  {conversion.stateMappings.map((r) => r.dfaStateId).join(', ')}) are complete.
                </span>
              </div>
            )}
          </section>

          {/* String Verification Simulator & Comparison */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-5">
            <div className="flex items-center gap-2 text-base font-bold text-cyan-300 font-display">
              <GitCompare className="h-4 w-4" />
              <h2>Original NFA vs Converted DFA Comparison &amp; String Verification</h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
              <div className="rounded-lg border border-violet-500/25 bg-[#071024] p-4 space-y-1.5">
                <div className="font-bold text-violet-300">Original NFA</div>
                <p className="text-slate-300">
                  States: <code className="font-mono text-white">{conversion.originalNfa.states.length}</code> ·{' '}
                  Transitions: <code className="font-mono text-white">{conversion.originalNfa.transitions.length}</code> ·{' '}
                  ε-transitions: <code className="font-mono text-white">{conversion.hasEpsilon ? 'Yes' : 'No'}</code>
                </p>
              </div>
              <div className="rounded-lg border border-cyan-500/25 bg-[#071024] p-4 space-y-1.5">
                <div className="font-bold text-cyan-300">Converted DFA</div>
                <p className="text-slate-300">
                  States: <code className="font-mono text-white">{conversion.convertedDfa.states.length}</code> ·{' '}
                  Transitions: <code className="font-mono text-white">{conversion.convertedDfa.transitions.length}</code> ·{' '}
                  Total Deterministic δ: <code className="font-mono text-emerald-300">Yes</code>
                </p>
              </div>
            </div>

            <InteractiveSimulator
              spec={conversion.convertedDfa}
              heading="TEST INPUT STRINGS ON CONVERTED DFA"
            />
          </section>

          {/* 11. Final Conclusion */}
          <section className="rounded-xl border border-emerald-500/30 bg-[#0b1530]/90 p-5 sm:p-6 space-y-2">
            <h2 className="font-display text-base font-bold text-emerald-300">
              11. Final Conclusion
            </h2>
            <p className="text-sm leading-relaxed text-slate-200">{conversion.mathExplanation}</p>
            <p className="text-sm leading-relaxed text-emerald-100">{conversion.conclusion}</p>
          </section>
        </div>
      )}
    </div>
  );
}
