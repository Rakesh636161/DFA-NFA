import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { simulateAutomaton } from '../engine/simulator';
import { AutomatonSpec, EPSILON, SimulationResult } from '../engine/types';
import { StateDiagram } from './StateDiagram';
import { TransitionTable } from './TransitionTable';

interface InteractiveSimulatorProps {
  spec: AutomatonSpec;
  heading?: string;
}

export function InteractiveSimulator({
  spec,
  heading = 'START STRING SIMULATION',
}: InteractiveSimulatorProps) {
  const defaultInput =
    spec.sampleStrings.find((s) => s.expected)?.input ??
    spec.alphabet.slice(0, 2).join('') ??
    '';

  const [inputText, setInputText] = useState(defaultInput);
  const [activeInput, setActiveInput] = useState(defaultInput);
  const [hasStarted, setHasStarted] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    const nextDefault =
      spec.sampleStrings.find((s) => s.expected)?.input ??
      spec.alphabet[0] ??
      '';
    setInputText(nextDefault);
    setActiveInput(nextDefault);
    setHasStarted(false);
    setStepIndex(0);
    setIsPlaying(false);
  }, [spec.id, spec.sampleStrings, spec.alphabet]);

  const simulation: SimulationResult = useMemo(
    () => simulateAutomaton(spec, activeInput),
    [spec, activeInput]
  );

  const totalSteps = simulation.steps.length;
  const clampedStep = Math.min(stepIndex, Math.max(0, totalSteps - 1));
  const currentStep = hasStarted ? simulation.steps[clampedStep] : undefined;
  const isAtFinalStep =
    hasStarted && simulation.validInput && clampedStep === totalSteps - 1;

  useEffect(() => {
    if (!hasStarted || !isPlaying || !simulation.validInput) return;
    if (clampedStep >= totalSteps - 1) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIndex((prev) => Math.min(prev + 1, totalSteps - 1));
    }, 700);
    return () => window.clearTimeout(timer);
  }, [hasStarted, isPlaying, clampedStep, totalSteps, simulation.validInput]);

  const handleStart = (override?: string) => {
    const next = override !== undefined ? override : inputText;
    if (override !== undefined) {
      setInputText(override);
    }
    setActiveInput(next);
    setHasStarted(true);
    setStepIndex(0);
    setIsPlaying(false);
  };

  const handleReset = () => {
    setIsPlaying(false);
    setStepIndex(0);
  };

  const verdict = isAtFinalStep
    ? simulation.accepted
      ? 'accepted'
      : 'rejected'
    : null;

  const symbols = Array.from(simulation.input);

  return (
    <div
      data-testid="string-simulator-panel"
      className="rounded-xl border border-blue-500/30 bg-[#0b1530]/90 p-5 space-y-5 shadow-[0_0_24px_rgba(37,99,235,0.08)]"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2 flex-1">
          <h4 className="font-display text-base font-bold tracking-wide text-white">
            {heading}
          </h4>
          <label
            htmlFor={`sim-input-${spec.id}`}
            className="block text-xs text-slate-300"
          >
            Enter input string over Σ = {`{${spec.alphabet.join(', ')}}`}
          </label>
          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <input
              id={`sim-input-${spec.id}`}
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleStart();
                }
              }}
              placeholder="e.g. 10101"
              className="w-full sm:max-w-xs rounded-lg border border-slate-700 bg-[#071024] px-3.5 py-2 font-mono text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20"
            />
            <button
              type="button"
              onClick={() => handleStart()}
              className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-500 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              Start
            </button>
            <button
              type="button"
              onClick={() => handleStart('')}
              className="inline-flex items-center justify-center rounded-lg border border-slate-700 bg-[#071024] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/60 cursor-pointer whitespace-nowrap shrink-0"
            >
              Test ε
            </button>
          </div>
        </div>

        {hasStarted && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepIndex((p) => Math.max(0, p - 1));
              }}
              disabled={!simulation.validInput || clampedStep <= 0}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#071024] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!simulation.validInput) return;
                if (clampedStep >= totalSteps - 1) {
                  setStepIndex(0);
                  setIsPlaying(true);
                } else {
                  setIsPlaying((p) => !p);
                }
              }}
              disabled={!simulation.validInput || totalSteps <= 1}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" />
                  <span>Auto Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setStepIndex((p) => Math.min(totalSteps - 1, p + 1));
              }}
              disabled={!simulation.validInput || clampedStep >= totalSteps - 1}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#071024] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/60 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleReset}
              disabled={!simulation.validInput}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#071024] px-3 py-2 text-xs font-medium text-slate-200 hover:border-cyan-400/60 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>

      {!hasStarted ? (
        <div className="rounded-lg border border-slate-800 bg-[#071024] px-4 py-4 text-xs text-slate-300">
          Enter an input string above and click <strong className="text-white">Start</strong> to
          step through the automaton state transitions from{' '}
          <code className="font-mono text-cyan-300">{spec.initialState}</code>.
        </div>
      ) : !simulation.validInput ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
        >
          {simulation.errorMessage}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Tape, Symbol Processed, Remaining Unprocessed Input, Active State */}
          <div className="rounded-lg border border-slate-800 bg-[#071024] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400">Tape:</span>
                {symbols.length === 0 ? (
                  <span className="rounded border border-slate-700 bg-[#0b1530] px-2.5 py-1 font-mono text-xs text-slate-200">
                    {EPSILON} (empty)
                  </span>
                ) : (
                  <div className="flex items-center gap-1">
                    {symbols.map((sym, idx) => {
                      const isConsumed = idx < clampedStep;
                      const isCurrent = idx === clampedStep - 1;
                      const isNext = idx === clampedStep;
                      return (
                        <span
                          key={`${idx}-${sym}`}
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums ${
                            isCurrent
                              ? spec.type === 'NFA'
                                ? 'border-violet-400 bg-violet-600 text-white'
                                : 'border-cyan-400 bg-cyan-500 text-slate-950'
                              : isConsumed
                                ? 'border-slate-800 bg-slate-900 text-slate-500'
                                : isNext
                                  ? 'border-blue-400/60 bg-blue-500/15 text-blue-200'
                                  : 'border-slate-700 bg-[#0b1530] text-slate-200'
                          }`}
                        >
                          {sym}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300 tabular-nums">
                <span>
                  Symbol Processed:{' '}
                  <strong className="font-mono text-cyan-300">
                    {currentStep?.symbolConsumed ?? 'Initial'}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>
                  Remaining Input:{' '}
                  <strong className="font-mono text-white">
                    {currentStep?.remainingInput || 'ε (none)'}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>
                  Active State(s):{' '}
                  <strong className="font-mono text-cyan-300">
                    {currentStep?.activeStates.length
                      ? spec.type === 'NFA'
                        ? `{${currentStep.activeStates.join(', ')}}`
                        : currentStep.activeStates[0]
                      : '∅'}
                  </strong>
                </span>
              </div>
            </div>

            <div className="text-xs text-slate-300">
              Active Transition:{' '}
              <strong className="font-mono text-violet-300">
                {currentStep && currentStep.activeTransitions.length > 0
                  ? currentStep.activeTransitions
                      .map((t) => `${t.from} --(${t.symbol})→ ${t.to}`)
                      .join(', ')
                  : 'None'}
              </strong>
            </div>

            {currentStep && (
              <p className="text-sm text-slate-200">{currentStep.note}</p>
            )}

            <div className="text-xs text-slate-400">
              Transition Path:{' '}
              <code className="font-mono text-slate-200">
                {simulation.steps
                  .slice(0, clampedStep + 1)
                  .map((s) =>
                    spec.type === 'NFA'
                      ? s.activeStates.length
                        ? `{${s.activeStates.join(', ')}}`
                        : '∅'
                      : s.activeStates[0]
                  )
                  .join(' → ')}
              </code>
            </div>

            {isAtFinalStep && (
              <div
                data-testid="simulation-verdict"
                className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 ${
                  simulation.accepted
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-rose-500/40 bg-rose-500/10 text-rose-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {simulation.accepted ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
                  ) : (
                    <XCircle className="h-5 w-5 text-rose-400 shrink-0" />
                  )}
                  <div>
                    <div className="text-sm font-bold tracking-wide">
                      {simulation.accepted ? 'ACCEPTED' : 'REJECTED'}
                    </div>
                    <div className="text-xs opacity-90">
                      Complete path:{' '}
                      <code className="font-mono">{simulation.traceSummary}</code>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Diagram highlighting ONLY active state(s) & active transition */}
          <StateDiagram
            spec={spec}
            activeStates={currentStep?.activeStates ?? []}
            activeTransitions={currentStep?.activeTransitions ?? []}
            verdict={verdict}
          />

          <TransitionTable
            spec={spec}
            activeStates={currentStep?.activeStates ?? []}
            activeTransitions={currentStep?.activeTransitions ?? []}
          />
        </div>
      )}
    </div>
  );
}
