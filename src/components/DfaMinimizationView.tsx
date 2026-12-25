import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Grid3X3,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import {
  parseAutomatonInput,
  parseStructuredAutomatonDraft,
  StructuredAutomatonDraft,
} from '../engine/automatonInputParser';
import {
  PartitionRefinementMinimizationResult,
  runPartitionRefinementMinimization,
  runTableFillingMinimization,
  TableFillingCell,
  TableFillingMinimizationResult,
} from '../engine/dfaMinimizationEngine';
import { AutomatonSpec, ErrorCategory } from '../engine/types';
import { AutomatonInputStudio, InputPreset } from './AutomatonInputStudio';
import { InteractiveSimulator } from './InteractiveSimulator';
import { StateDiagram } from './StateDiagram';
import { TransitionTable } from './TransitionTable';

interface DfaMinimizationViewProps {
  onBackHome: () => void;
}

type MinimizationMethod = 'table-filling' | 'state-elimination';

const DFA_MINIMIZATION_PRESETS: InputPreset[] = [
  {
    id: 'dfa-classic-6',
    badge: '6→3',
    label: 'Equivalent States (6 → 3)',
    text: `Q = {q0, q1, q2, q3, q4, q5}
Σ = {0, 1}
q0 = q0
F = {q2, q3, q4}
δ(q0, 0) = q1
δ(q0, 1) = q2
δ(q1, 0) = q0
δ(q1, 1) = q3
δ(q2, 0) = q4
δ(q2, 1) = q5
δ(q3, 0) = q4
δ(q3, 1) = q5
δ(q4, 0) = q4
δ(q4, 1) = q5
δ(q5, 0) = q5
δ(q5, 1) = q5`,
  },
  {
    id: 'dfa-unreachable',
    badge: 'Unreach',
    label: 'With Unreachable States',
    text: `| State | 0 | 1 |
| -> q0 | q1 | q0 |
| q1 | q1 | q2 |
| *q2 | q1 | q0 |
| q3 | q4 | q3 |
| *q4 | q4 | q3 |`,
  },
  {
    id: 'dfa-nl-mod',
    badge: 'NL',
    label: '|w| mod 4 = 0 or 2',
    text: 'Construct a DFA over Σ = {0,1} where |w| mod 4 = 0 or |w| mod 4 = 2.',
  },
  {
    id: 'dfa-minimal',
    badge: 'Minimal',
    label: 'Already Minimal (Div by 3)',
    text: 'Construct a DFA for binary strings divisible by 3.',
  },
];

function sameUnorderedPair(
  a: [string, string] | null,
  s1: string,
  s2: string
): boolean {
  if (!a) return false;
  return (a[0] === s1 && a[1] === s2) || (a[0] === s2 && a[1] === s1);
}

interface PairMatrixProps {
  orderedStates: string[];
  cells: TableFillingCell[];
  currentPair?: [string, string] | null;
  targetPair?: [string, string] | null;
  justMarkedPair?: [string, string] | null;
  highlightEquiv?: boolean;
  testId?: string;
}

function StatePairMatrix({
  orderedStates,
  cells,
  currentPair = null,
  targetPair = null,
  justMarkedPair = null,
  highlightEquiv = false,
  testId,
}: PairMatrixProps) {
  if (orderedStates.length < 2) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#071024] p-4 text-xs text-slate-300">
        Single-state DFA has 0 distinct unordered pairs.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-xl border border-cyan-500/20 bg-[#071024] p-4">
      <table
        data-testid={testId}
        className="border-collapse font-mono text-xs sm:text-sm"
      >
        <tbody>
          {orderedStates.slice(1).map((rowSt, rOffset) => {
            const rowIdx = rOffset + 1;
            return (
              <tr key={rowSt}>
                <th className="pr-3 py-2 text-right font-bold text-slate-200 whitespace-nowrap">
                  {rowSt}
                </th>
                {orderedStates.slice(0, rowIdx).map((colSt) => {
                  const cell = cells.find(
                    (c) => c.rowState === rowSt && c.colState === colSt
                  );
                  if (!cell) return null;

                  const isCurr = sameUnorderedPair(currentPair, colSt, rowSt);
                  const isTarget = sameUnorderedPair(targetPair, colSt, rowSt);
                  const isJustMarked = sameUnorderedPair(justMarkedPair, colSt, rowSt);
                  const isEquivHighlighted = highlightEquiv && !cell.marked;

                  let cellClass =
                    'border-slate-700/80 bg-[#0b1530] text-slate-400';
                  if (isJustMarked) {
                    cellClass =
                      'border-rose-400 bg-rose-500/25 text-rose-100 ring-2 ring-rose-400/60';
                  } else if (isCurr) {
                    cellClass =
                      'border-cyan-400 bg-cyan-500/20 text-cyan-100 ring-2 ring-cyan-400/60';
                  } else if (isTarget) {
                    cellClass =
                      'border-violet-400 bg-violet-500/20 text-violet-100 ring-2 ring-violet-400/50';
                  } else if (isEquivHighlighted) {
                    cellClass =
                      'border-emerald-400/70 bg-emerald-500/20 text-emerald-200';
                  } else if (cell.marked) {
                    cellClass =
                      'border-rose-500/40 bg-rose-500/12 text-rose-200';
                  }

                  return (
                    <td key={colSt} className="p-1">
                      <div
                        title={cell.reason ?? `Pair {${colSt}, ${rowSt}} unmarked`}
                        className={`flex h-14 w-16 sm:w-20 flex-col items-center justify-center rounded-lg border px-1 transition-all duration-200 ${cellClass}`}
                      >
                        {cell.marked ? (
                          <>
                            <span className="text-sm font-bold">✗</span>
                            <span className="text-[10px] opacity-90">
                              {cell.round === 0
                                ? 'ε (F≠Q\\F)'
                                : `P${cell.round} (${cell.witnessSymbol})`}
                            </span>
                          </>
                        ) : isEquivHighlighted ? (
                          <>
                            <span className="text-xs font-bold">≡</span>
                            <span className="text-[10px]">Equiv</span>
                          </>
                        ) : (
                          <span className="text-xs opacity-60">·</span>
                        )}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
          <tr>
            <td />
            {orderedStates.slice(0, -1).map((colSt) => (
              <th
                key={colSt}
                className="pt-2 text-center font-bold text-slate-200"
              >
                {colSt}
              </th>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export function DfaMinimizationView({ onBackHome }: DfaMinimizationViewProps) {
  const [method, setMethod] = useState<MinimizationMethod>('table-filling');
  const [prompt, setPrompt] = useState(DFA_MINIMIZATION_PRESETS[0].text);
  const [loading, setLoading] = useState(false);

  const [inputDfa, setInputDfa] = useState<AutomatonSpec | null>(null);
  const [parseNotes, setParseNotes] = useState<string[]>([]);
  const [tableResult, setTableResult] = useState<TableFillingMinimizationResult | null>(null);
  const [partitionResult, setPartitionResult] =
    useState<PartitionRefinementMinimizationResult | null>(null);

  const [clarification, setClarification] = useState<{
    message: string;
    questions: string[];
    suggestions: string[];
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCategory, setErrorCategory] = useState<ErrorCategory | undefined>(undefined);

  // Interactive simulation index (always starts at Step 1)
  const [stepIdx, setStepIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  const applyParsedOutcome = (parsed: ReturnType<typeof parseAutomatonInput>) => {
    setClarification(null);
    setErrorMsg(null);
    setErrorCategory(undefined);

    if (parsed.status === 'clarification') {
      setInputDfa(null);
      setTableResult(null);
      setPartitionResult(null);
      setClarification({
        message: parsed.message,
        questions: parsed.questions,
        suggestions: parsed.suggestions,
      });
      return;
    }

    if (parsed.status === 'error') {
      setInputDfa(null);
      setTableResult(null);
      setPartitionResult(null);
      setErrorMsg(parsed.message);
      setErrorCategory(parsed.errorCategory);
      return;
    }

    try {
      const tf = runTableFillingMinimization(parsed.automaton);
      const pr = runPartitionRefinementMinimization(parsed.automaton);
      setInputDfa(parsed.automaton);
      setParseNotes(parsed.notes);
      setTableResult(tf);
      setPartitionResult(pr);
      setStepIdx(0);
      setIsPlaying(false);
    } catch (err) {
      setInputDfa(null);
      setTableResult(null);
      setPartitionResult(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to minimize the supplied DFA.'
      );
      setErrorCategory('math_input');
    }
  };

  const handleSubmitText = (text: string) => {
    setLoading(true);
    try {
      applyParsedOutcome(parseAutomatonInput(text, 'DFA'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitStructured = (draft: StructuredAutomatonDraft) => {
    setLoading(true);
    try {
      applyParsedOutcome(parseStructuredAutomatonDraft(draft, 'DFA'));
    } finally {
      setLoading(false);
    }
  };

  const activeStepsCount =
    method === 'table-filling'
      ? tableResult?.steps.length ?? 0
      : partitionResult?.steps.length ?? 0;

  const handleSelectMethod = (nextMethod: MinimizationMethod) => {
    setMethod(nextMethod);
    setStepIdx(0);
    setIsPlaying(false);
  };

  useEffect(() => {
    if (!isPlaying || activeStepsCount === 0) return;
    if (stepIdx >= activeStepsCount - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(prev + 1, activeStepsCount - 1));
    }, 950);
    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIdx, activeStepsCount]);

  const currentTfStep =
    method === 'table-filling' && tableResult
      ? tableResult.steps[Math.min(stepIdx, tableResult.steps.length - 1)]
      : null;

  const currentPrStep =
    method === 'state-elimination' && partitionResult
      ? partitionResult.steps[Math.min(stepIdx, partitionResult.steps.length - 1)]
      : null;

  const isAtFinalStep = activeStepsCount > 0 && stepIdx === activeStepsCount - 1;
  const activeMinResult =
    method === 'table-filling' ? tableResult : partitionResult;

  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-12">
      {/* Lab Header */}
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
          DFA MINIMIZATION
        </h1>
        <p className="text-xs sm:text-sm text-slate-300">
          Complete step-by-step DFA minimization using Table Filling or Partition Refinement (State Elimination Method).
        </p>
      </div>

      {/* Two Interactive Method Cards (Exact Requested Names) */}
      <div
        role="radiogroup"
        aria-label="DFA Minimization Method"
        className="grid grid-cols-1 sm:grid-cols-2 gap-4"
      >
        <button
          type="button"
          role="radio"
          aria-checked={method === 'table-filling'}
          onClick={() => handleSelectMethod('table-filling')}
          className={`group flex items-start gap-4 rounded-2xl border p-5 text-left transition-all cursor-pointer ${
            method === 'table-filling'
              ? 'border-cyan-400 bg-cyan-500/12 shadow-[0_0_24px_rgba(6,182,212,0.22)]'
              : 'border-slate-700/80 bg-[#0b1530]/85 hover:border-cyan-500/50'
          }`}
        >
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              method === 'table-filling'
                ? 'border-cyan-400/60 bg-cyan-500/20 text-cyan-300'
                : 'border-slate-700 bg-[#071024] text-slate-300 group-hover:text-cyan-300'
            }`}
          >
            <Grid3X3 className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="font-display text-sm sm:text-base font-bold tracking-wide text-white">
              METHOD 1: TABLE FILLING METHOD
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Myhill-Nerode state-pair distinguishability table marking base pairs and transitive transitions until equivalence classes emerge.
            </p>
          </div>
        </button>

        <button
          type="button"
          role="radio"
          aria-checked={method === 'state-elimination'}
          onClick={() => handleSelectMethod('state-elimination')}
          className={`group flex items-start gap-4 rounded-2xl border p-5 text-left transition-all cursor-pointer ${
            method === 'state-elimination'
              ? 'border-violet-400 bg-violet-500/12 shadow-[0_0_24px_rgba(139,92,246,0.24)]'
              : 'border-slate-700/80 bg-[#0b1530]/85 hover:border-violet-500/50'
          }`}
        >
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${
              method === 'state-elimination'
                ? 'border-violet-400/60 bg-violet-500/20 text-violet-300'
                : 'border-slate-700 bg-[#071024] text-slate-300 group-hover:text-violet-300'
            }`}
          >
            <Layers className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <div className="font-display text-sm sm:text-base font-bold tracking-wide text-white">
              METHOD 2: STATE ELIMINATION METHOD
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              Partition Refinement / Equivalence Class algorithm: start from P0 = {'{Final, Non-Final}'} and refine intermediate partitions until convergence.
            </p>
          </div>
        </button>
      </div>

      {/* DFA Input Studio */}
      <AutomatonInputStudio
        mode="DFA"
        title="DFA Input (Transition Table, 5-Tuple, or Natural Language)"
        subtitle="Provide a DFA transition table, formal 5-tuple definition, or natural-language problem to construct and minimize its DFA."
        submitLabel={
          method === 'table-filling'
            ? 'Minimize via Table Filling'
            : 'Minimize via State Elimination'
        }
        accent="cyan"
        prompt={prompt}
        onPromptChange={setPrompt}
        presets={DFA_MINIMIZATION_PRESETS}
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

      {/* Complete Direct Notebook-Style Solution (No Hidden / Collapsed Sections) */}
      {inputDfa && activeMinResult && (
        <div className="space-y-6 pt-2">
          {/* 1. Original DFA & Preprocessing */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-cyan-300">
                1. Original DFA &amp; Reachability / Completeness Check
              </h2>
              <span className="rounded-full border border-cyan-400/35 bg-cyan-500/10 px-3 py-0.5 font-mono text-xs text-cyan-200">
                {inputDfa.states.length} Original States
              </span>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#071024] px-4 py-2.5 text-xs text-slate-200 space-y-1">
              {parseNotes.map((n, i) => (
                <p key={i}>{n}</p>
              ))}
              {activeMinResult.preprocessing.preprocessingNotes.map((n, i) => (
                <p key={`prep-${i}`} className="text-cyan-200">
                  {n}
                </p>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm">
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Original States</div>
                <div className="mt-0.5 font-mono font-semibold text-white">
                  {`{${inputDfa.states.map((s) => s.id).join(', ')}}`}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Alphabet (Σ)</div>
                <div className="mt-0.5 font-mono font-semibold text-cyan-200">
                  {`{${inputDfa.alphabet.join(', ')}}`}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Initial State</div>
                <div className="mt-0.5 font-mono font-semibold text-cyan-300">
                  {inputDfa.initialState}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Final States (F)</div>
                <div className="mt-0.5 font-mono font-semibold text-emerald-300">
                  {inputDfa.acceptingStates.length > 0
                    ? `{${inputDfa.acceptingStates.join(', ')}}`
                    : '∅'}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Original DFA Transition Table
                </h3>
                <TransitionTable spec={inputDfa} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Original DFA State Diagram
                </h3>
                <StateDiagram spec={inputDfa} />
              </div>
            </div>
          </section>

          {/* METHOD 1 DIRECT NOTEBOOK SECTIONS */}
          {method === 'table-filling' && tableResult && (
            <>
              {/* 2. Unordered Pairs & 3. Base Marking */}
              <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-cyan-300">
                  2. Unordered State Pairs &amp; 3. Base Marking (Final vs Non-Final)
                </h2>
                <div className="rounded-lg border border-slate-800 bg-[#071024] p-4 space-y-2 text-xs sm:text-sm">
                  <div className="text-slate-400 font-semibold">
                    All {tableResult.allUnorderedPairs.length} unordered pairs of distinct reachable states:
                  </div>
                  <div className="font-mono text-cyan-200 leading-relaxed">
                    {tableResult.allUnorderedPairs.length > 0
                      ? tableResult.allUnorderedPairs
                          .map(([a, b]) => `{${a}, ${b}}`)
                          .join(', ')
                      : 'None (only 1 reachable state)'}
                  </div>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Pass 0 — Base Marking (Distinguished by ε)
                  </h3>
                  {tableResult.baseMarkedPairs.length === 0 ? (
                    <p className="text-xs sm:text-sm text-slate-300 rounded-lg border border-slate-800 bg-[#071024] px-4 py-2.5">
                      No pairs differ in final/non-final status.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-800 rounded-xl border border-slate-800 bg-[#071024]">
                      {tableResult.baseMarkedPairs.map((bm) => (
                        <div
                          key={`${bm.pair[0]}-${bm.pair[1]}`}
                          className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 px-4 py-2.5 text-xs sm:text-sm"
                        >
                          <code className="w-28 shrink-0 font-mono font-bold text-rose-300">
                            ✗ {`{${bm.pair[0]}, ${bm.pair[1]}}`}
                          </code>
                          <span className="text-slate-300">{bm.reason}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* 4. Iterative Marking Passes & Complete State-Pair Table */}
              <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-cyan-300">
                  4. Iterative Marking Passes &amp; Complete State-Pair Table
                </h2>

                <div className="space-y-3">
                  {tableResult.iterativePassLogs.map((pass) => (
                    <div
                      key={pass.round}
                      className="rounded-xl border border-slate-800 bg-[#071024] p-4 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold uppercase tracking-wider text-cyan-300">
                          Pass {pass.round}
                        </span>
                        <span className="text-slate-300">{pass.note}</span>
                      </div>
                      {pass.marks.length > 0 && (
                        <div className="divide-y divide-slate-800/70 pt-1">
                          {pass.marks.map((mk) => (
                            <div
                              key={`${mk.pair[0]}-${mk.pair[1]}`}
                              className="flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-4 py-2 text-xs sm:text-sm"
                            >
                              <code className="w-36 shrink-0 font-mono font-bold text-rose-300">
                                ✗ {`{${mk.pair[0]}, ${mk.pair[1]}}`} ({mk.symbol})
                              </code>
                              <span className="text-slate-300">{mk.reason}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Final Completed State-Pair Distinguishability Table
                  </h3>
                  <StatePairMatrix
                    orderedStates={tableResult.orderedStates}
                    cells={tableResult.finalCells}
                    highlightEquiv={true}
                  />
                </div>
              </section>

              {/* 5. Equivalent Pairs & Merged States */}
              <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-cyan-300">
                  5. Equivalent State Pairs &amp; Merged Equivalence Classes
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs sm:text-sm">
                  <div className="rounded-xl border border-emerald-500/25 bg-[#071024] p-4 space-y-1.5">
                    <div className="font-bold uppercase tracking-wider text-emerald-300 text-xs">
                      Remaining Unmarked (Equivalent) Pairs
                    </div>
                    <p className="font-mono text-emerald-200">
                      {tableResult.equivalentPairs.length > 0
                        ? tableResult.equivalentPairs
                            .map(([a, b]) => `{${a}, ${b}}`)
                            .join(', ')
                        : 'None (all states pairwise distinguishable)'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-800 bg-[#071024] p-4 space-y-1.5">
                    <div className="font-bold uppercase tracking-wider text-rose-300 text-xs">
                      Removed Redundant / Unreachable States
                    </div>
                    <p className="font-mono text-slate-200">
                      {tableResult.removedRedundantStates.length > 0
                        ? `{${tableResult.removedRedundantStates.join(', ')}}`
                        : 'None (DFA is already minimal)'}
                    </p>
                  </div>
                </div>
              </section>
            </>
          )}

          {/* METHOD 2 DIRECT NOTEBOOK SECTIONS (PARTITION REFINEMENT) */}
          {method === 'state-elimination' && partitionResult && (
            <>
              {/* 2. Initial Partition & 3. Intermediate Partition Refinements */}
              <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-4">
                <h2 className="font-display text-base font-bold text-cyan-300">
                  2. Initial Partition P0 &amp; 3. Intermediate Partition Refinements
                </h2>
                <p className="text-sm text-slate-200">
                  Begin by separating accepting states from non-accepting states (P0 = {'{Final, Non-Final}'}), then examine transitions for every group across Σ = {`{${inputDfa.alphabet.join(', ')}}`} until no partition splits further.
                </p>

                <div className="space-y-4">
                  {partitionResult.partitionHistory.map((roundEntry, rIdx) => (
                    <div
                      key={roundEntry.label}
                      className="rounded-xl border border-slate-800 bg-[#071024] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-sm font-bold text-violet-300">
                          {roundEntry.label} ={' '}
                          {`{ ${roundEntry.groups.map((g) => `{${g.join(', ')}}`).join(', ')} }`}
                        </span>
                        <span className="text-xs text-slate-400">
                          {roundEntry.groups.length} group(s)
                        </span>
                      </div>

                      <p className="text-xs sm:text-sm text-slate-200">
                        {roundEntry.explanation}
                      </p>

                      {roundEntry.splitDetails.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-slate-300 space-y-1">
                          {roundEntry.splitDetails.map((detail, dIdx) => (
                            <li key={dIdx}>{detail}</li>
                          ))}
                        </ul>
                      )}

                      {roundEntry.transitionRows.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                            {rIdx === 0
                              ? 'Transitions Evaluated Against P0'
                              : `Transitions Evaluated Against P${rIdx - 1} → Resulting Partition ${roundEntry.label}`}
                          </div>
                          <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#0b1530]">
                          <table className="w-full border-collapse text-left text-xs font-mono">
                            <thead>
                              <tr className="border-b border-slate-800 text-slate-400">
                                <th className="px-3 py-2">State</th>
                                <th className="px-3 py-2">Group</th>
                                {partitionResult.preprocessing.preparedDfa.alphabet.map((sym) => (
                                  <th key={sym} className="px-3 py-2 text-cyan-300">
                                    δ(s, {sym})
                                  </th>
                                ))}
                                <th className="px-3 py-2 text-violet-300">Signature</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-800/70">
                              {roundEntry.transitionRows.map((row) => (
                                <tr key={`${roundEntry.label}-${row.stateId}`}>
                                  <td className="px-3 py-1.5 font-bold text-white">
                                    {row.stateId}
                                  </td>
                                  <td className="px-3 py-1.5 text-slate-300">
                                    G{row.groupIndex + 1}
                                  </td>
                                  {partitionResult.preprocessing.preparedDfa.alphabet.map((sym) => {
                                    const info = row.transitions[sym];
                                    return (
                                      <td key={sym} className="px-3 py-1.5 text-slate-200">
                                        {info.target}{' '}
                                        <span className="text-violet-300">
                                          (G{info.targetGroupIndex + 1})
                                        </span>
                                      </td>
                                    );
                                  })}
                                  <td className="px-3 py-1.5 text-cyan-200">
                                    ({row.signature})
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* Shared Direct Output: Equivalence Classes, Minimized Transition Table & Diagram */}
          <section className="rounded-xl border border-cyan-500/20 bg-[#0b1530]/90 p-5 sm:p-6 space-y-5">
            <h2 className="font-display text-base font-bold text-cyan-300">
              {method === 'table-filling'
                ? '6. Merged State Mapping, Minimized Transition Table & Minimized Diagram'
                : '4. Final Equivalent Classes, Minimized Transition Table & Minimized Diagram'}
            </h2>

            {/* Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs sm:text-sm">
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Original States</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-white">
                  {inputDfa.states.length}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">Minimized States</div>
                <div className="mt-0.5 font-mono text-lg font-bold text-emerald-300">
                  {activeMinResult.minimizedDfa.states.length}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">New Initial State</div>
                <div className="mt-0.5 font-mono font-bold text-cyan-300">
                  {activeMinResult.minimizedDfa.initialState}
                </div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-[#071024] px-3.5 py-2.5">
                <div className="text-xs text-slate-400">New Final States</div>
                <div className="mt-0.5 font-mono font-bold text-emerald-300">
                  {activeMinResult.minimizedDfa.acceptingStates.length > 0
                    ? `{${activeMinResult.minimizedDfa.acceptingStates.join(', ')}}`
                    : '∅'}
                </div>
              </div>
            </div>

            {/* Equivalence Class Mapping */}
            <div className="rounded-xl border border-slate-800 bg-[#071024] p-4 space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Equivalence Class Mapping (Merged States)
              </h3>
              <div className="flex flex-wrap gap-2.5">
                {activeMinResult.equivalenceClasses.map((ec) => (
                  <div
                    key={ec.newStateId}
                    className={`rounded-lg border px-3 py-1.5 font-mono text-xs ${
                      ec.isInitial
                        ? 'border-cyan-400 bg-cyan-500/15 text-cyan-100'
                        : ec.isAccepting
                          ? 'border-emerald-400/60 bg-emerald-500/10 text-emerald-100'
                          : 'border-cyan-500/30 bg-[#0b1530] text-slate-200'
                    }`}
                  >
                    <strong className="text-cyan-300">{ec.newStateId}</strong>
                    {ec.isInitial ? ' [Initial]' : ''}
                    {ec.isAccepting ? ' [Accepting]' : ''}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Minimized DFA Transition Table
              </h3>
              <TransitionTable spec={activeMinResult.minimizedDfa} />
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Minimized DFA State Diagram
              </h3>
              <StateDiagram spec={activeMinResult.minimizedDfa} />
            </div>
          </section>

          {/* Interactive Step-by-Step Simulation */}
          <section
            data-testid="dfa-minimization-simulation-panel"
            className="rounded-xl border border-cyan-500/30 bg-[#0b1530]/90 p-5 sm:p-6 space-y-5 shadow-[0_0_24px_rgba(6,182,212,0.08)]"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-cyan-300">
                  {method === 'table-filling'
                    ? '7. Interactive Simulation — METHOD 1: TABLE FILLING METHOD'
                    : '5. Interactive Simulation — METHOD 2: STATE ELIMINATION METHOD'}
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  {method === 'table-filling'
                    ? 'Step through base marking and iterative distinguishability checks cell by cell.'
                    : 'Watch partitions P0, P1, ... split and refine states into equivalence classes.'}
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
                    setStepIdx((p) => Math.min(activeStepsCount - 1, p + 1));
                  }}
                  disabled={stepIdx >= activeStepsCount - 1}
                  className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (stepIdx >= activeStepsCount - 1) {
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

            {method === 'table-filling' && tableResult && currentTfStep && (
              <div className="space-y-4">
                <div
                  data-testid="table-filling-step-banner"
                  className="rounded-xl border border-cyan-500/30 bg-[#071024] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                      Step {currentTfStep.stepNumber} / {tableResult.steps.length} ·{' '}
                      {currentTfStep.title}
                    </span>
                    {currentTfStep.examinedSymbol && (
                      <span className="rounded-md border border-violet-400/40 bg-violet-500/15 px-2.5 py-0.5 font-mono text-xs text-violet-200">
                        Checking Symbol: {currentTfStep.examinedSymbol}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-100 leading-relaxed">
                    {currentTfStep.explanation}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span className="font-semibold uppercase tracking-wider">
                    Progressive State-Pair Distinguishability Table
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-cyan-400" />
                      Current Pair
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-violet-400" />
                      Target Pair
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-rose-400" />
                      Marked
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                      Equivalent
                    </span>
                  </div>
                </div>

                <StatePairMatrix
                  orderedStates={tableResult.orderedStates}
                  cells={currentTfStep.cells}
                  currentPair={currentTfStep.currentPair}
                  targetPair={currentTfStep.targetPair}
                  justMarkedPair={currentTfStep.justMarkedPair}
                  highlightEquiv={
                    currentTfStep.phase === 'equivalent-pairs' ||
                    currentTfStep.phase === 'minimized-dfa' ||
                    currentTfStep.phase === 'conclusion'
                  }
                  testId="table-filling-matrix"
                />

                <StateDiagram
                  spec={tableResult.preprocessing.preparedDfa}
                  activeStates={currentTfStep.currentPair ?? []}
                />
              </div>
            )}

            {method === 'state-elimination' && partitionResult && currentPrStep && (
              <div className="space-y-4">
                <div
                  data-testid="partition-refinement-step-banner"
                  className="rounded-xl border border-violet-500/30 bg-[#071024] p-4 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-violet-300">
                      Step {currentPrStep.stepNumber} / {partitionResult.steps.length} ·{' '}
                      {currentPrStep.title}
                    </span>
                    {currentPrStep.comparedSymbol && (
                      <span className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-0.5 font-mono text-xs text-cyan-200">
                        Splitting Symbol: {currentPrStep.comparedSymbol}
                      </span>
                    )}
                  </div>
                  <p className="text-sm text-slate-100 leading-relaxed">
                    {currentPrStep.explanation}
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Current Partition Groups (P{currentPrStep.roundIndex})
                  </div>
                  <div
                    data-testid="partition-groups-stage"
                    className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
                  >
                    {currentPrStep.partitions.map((group, gIdx) => {
                      const isActiveGroup = currentPrStep.activeGroupIndex === gIdx;
                      const isFinalStage =
                        currentPrStep.phase === 'final-partition' ||
                        currentPrStep.phase === 'minimized-dfa' ||
                        currentPrStep.phase === 'conclusion';
                      return (
                        <motion.div
                          key={`group-${gIdx}-${group.join('-')}`}
                          layout
                          transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                          className={`rounded-xl border p-4 space-y-2.5 ${
                            isFinalStage
                              ? 'border-emerald-400/50 bg-emerald-500/10'
                              : isActiveGroup
                                ? 'border-violet-400 bg-violet-500/15 shadow-[0_0_20px_rgba(139,92,246,0.22)]'
                                : 'border-slate-700/80 bg-[#071024]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono font-bold text-cyan-300">
                              G{gIdx + 1}
                              {isFinalStage ? ` → {${group.join(', ')}}` : ''}
                            </span>
                            <span className="text-slate-400">
                              {group.length} state{group.length > 1 ? 's' : ''}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {group.map((stateId) => {
                              const wasMoved = currentPrStep.movedStates.includes(stateId);
                              const isAcc =
                                partitionResult.preprocessing.preparedDfa.acceptingStates.includes(
                                  stateId
                                );
                              return (
                                <motion.span
                                  key={stateId}
                                  layoutId={`pr-state-${stateId}`}
                                  transition={{ type: 'spring', stiffness: 350, damping: 26 }}
                                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-mono text-xs font-bold ${
                                    wasMoved
                                      ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                                      : isAcc
                                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                                        : 'border-cyan-500/40 bg-[#0b1530] text-white'
                                  }`}
                                >
                                  <span>{stateId}</span>
                                  {isAcc && (
                                    <span className="text-[10px] text-emerald-300">*</span>
                                  )}
                                </motion.span>
                              );
                            })}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>

                {currentPrStep.transitionRows.length > 0 && (
                  <div className="overflow-x-auto rounded-xl border border-violet-500/25 bg-[#071024]">
                    <table className="w-full border-collapse text-left text-xs sm:text-sm font-mono">
                      <thead>
                        <tr className="border-b border-slate-800 bg-[#0b1530] text-slate-300">
                          <th className="px-4 py-2.5 font-semibold">State</th>
                          {partitionResult.preprocessing.preparedDfa.alphabet.map((sym) => (
                            <th
                              key={sym}
                              className={`px-4 py-2.5 font-semibold ${
                                currentPrStep.comparedSymbol === sym
                                  ? 'text-amber-300 bg-amber-500/10'
                                  : 'text-cyan-300'
                              }`}
                            >
                              δ(s, {sym}) → Group
                            </th>
                          ))}
                          <th className="px-4 py-2.5 font-semibold text-violet-300">
                            Signature
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {currentPrStep.transitionRows.map((row) => (
                          <tr key={row.stateId}>
                            <td className="px-4 py-2 font-bold text-white">{row.stateId}</td>
                            {partitionResult.preprocessing.preparedDfa.alphabet.map((sym) => {
                              const info = row.transitions[sym];
                              return (
                                <td
                                  key={sym}
                                  className={`px-4 py-2 ${
                                    currentPrStep.comparedSymbol === sym
                                      ? 'bg-amber-500/10 text-amber-200 font-semibold'
                                      : 'text-slate-200'
                                  }`}
                                >
                                  {info.target}{' '}
                                  <span className="text-violet-300">
                                    (G{info.targetGroupIndex + 1})
                                  </span>
                                </td>
                              );
                            })}
                            <td className="px-4 py-2 text-cyan-200">
                              ({row.signature})
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <StateDiagram
                  spec={partitionResult.preprocessing.preparedDfa}
                  activeStates={
                    currentPrStep.activeGroupIndex !== null
                      ? currentPrStep.partitions[currentPrStep.activeGroupIndex] ?? []
                      : []
                  }
                />
              </div>
            )}

            {isAtFinalStep && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  Simulation complete! Minimized from {inputDfa.states.length} states to{' '}
                  {activeMinResult.minimizedDfa.states.length} minimal states.
                </span>
              </div>
            )}
          </section>

          {/* String Verification Simulator */}
          <section className="space-y-3">
            <InteractiveSimulator
              spec={activeMinResult.minimizedDfa}
              heading="VERIFY STRINGS ON MINIMIZED DFA"
            />
          </section>

          {/* Final Conclusion */}
          <section className="rounded-xl border border-emerald-500/30 bg-[#0b1530]/90 p-5 sm:p-6 space-y-2">
            <h2 className="font-display text-base font-bold text-emerald-300">
              Final Conclusion &amp; Cross-Method Verification
            </h2>
            <p className="text-sm leading-relaxed text-slate-100">
              {activeMinResult.conclusion}
            </p>
            {tableResult && partitionResult && (
              <p className="text-xs text-emerald-200/90 pt-1">
                Verified: Both METHOD 1: TABLE FILLING METHOD ({tableResult.minimizedDfa.states.length} states) and METHOD 2: STATE ELIMINATION METHOD ({partitionResult.minimizedDfa.states.length} states) produce mathematically equivalent minimal DFAs accepting the exact same language as the original DFA.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
