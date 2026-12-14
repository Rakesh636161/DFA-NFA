import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { generateConstructionSequence } from '../engine/constructionSteps';
import { AutomatonSpec } from '../engine/types';
import { StateDiagram } from './StateDiagram';

interface ProgressiveConstructionPanelProps {
  spec: AutomatonSpec;
  title?: string;
}

export function ProgressiveConstructionPanel({
  spec,
  title = 'Progressive State-Construction Animation',
}: ProgressiveConstructionPanelProps) {
  const steps = useMemo(() => generateConstructionSequence(spec), [spec]);
  const [hasStarted, setHasStarted] = useState(false);
  const [stepIdx, setStepIdx] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);

  // Reset when automaton changes so complete diagram is NEVER shown upfront
  useEffect(() => {
    setHasStarted(false);
    setStepIdx(0);
    setAutoPlay(false);
  }, [spec.id]);

  useEffect(() => {
    if (!hasStarted || !autoPlay) return;
    if (stepIdx >= steps.length - 1) {
      setAutoPlay(false);
      return;
    }
    const timer = window.setTimeout(() => {
      setStepIdx((prev) => Math.min(prev + 1, steps.length - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [hasStarted, autoPlay, stepIdx, steps.length]);

  const current = steps[Math.min(stepIdx, steps.length - 1)];
  const isComplete = hasStarted && stepIdx === steps.length - 1;

  const handleStart = () => {
    setHasStarted(true);
    setStepIdx(0);
    setAutoPlay(false);
  };

  const handleRestart = () => {
    setHasStarted(true);
    setStepIdx(0);
    setAutoPlay(false);
  };

  return (
    <div
      data-testid="progressive-construction-panel"
      className="rounded-xl border border-cyan-500/30 bg-[#0b1530]/90 p-5 space-y-4 shadow-[0_0_24px_rgba(6,182,212,0.08)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h4 className="font-display text-base font-bold text-white">{title}</h4>
          <p className="text-xs text-slate-300 mt-0.5">
            Reveals the automaton state by state and transition by transition starting from{' '}
            <code className="font-mono text-cyan-300">{spec.initialState}</code>.
          </p>
        </div>

        {!hasStarted ? (
          <button
            type="button"
            onClick={handleStart}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2 text-sm font-semibold text-white hover:from-blue-500 hover:to-cyan-400 cursor-pointer transition-all whitespace-nowrap shrink-0 shadow-[0_0_16px_rgba(6,182,212,0.3)]"
          >
            <Play className="h-4 w-4" />
            <span>Start Construction</span>
          </button>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setAutoPlay(false);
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
                setAutoPlay(false);
                setStepIdx((p) => Math.min(steps.length - 1, p + 1));
              }}
              disabled={stepIdx >= steps.length - 1}
              className="inline-flex items-center gap-1 rounded-lg bg-cyan-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (stepIdx >= steps.length - 1) {
                  setStepIdx(0);
                  setAutoPlay(true);
                } else {
                  setAutoPlay((a) => !a);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-xs font-semibold text-violet-200 hover:bg-violet-500/25 cursor-pointer whitespace-nowrap shrink-0"
            >
              {autoPlay ? (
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
              onClick={handleRestart}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-[#071024] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-cyan-400/60 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Restart</span>
            </button>
          </div>
        )}
      </div>

      {!hasStarted ? (
        <div className="lab-stage-grid flex flex-col items-center justify-center rounded-xl border border-dashed border-cyan-500/30 px-6 py-14 text-center space-y-3">
          <p className="text-sm text-slate-300 max-w-md">
            Click <strong className="text-cyan-300">Start Construction</strong> to begin at initial
            state <code className="font-mono text-white">{spec.initialState}</code> and reveal
            each state and transition step by step.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Step Indicator & Explanation */}
          <div
            data-testid="construction-step-explanation"
            className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-cyan-500/25 bg-[#071024] px-4 py-3"
          >
            <div className="text-sm text-slate-100">{current.explanation}</div>
            <div className="font-mono text-xs font-semibold text-cyan-300 whitespace-nowrap shrink-0 tabular-nums">
              Step {current.stepNumber} / {steps.length}
            </div>
          </div>

          {isComplete && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>
                Complete {spec.type} constructed ({spec.states.length} states,{' '}
                {spec.transitions.length} transitions).
              </span>
            </div>
          )}

          {/* Progressive SVG Diagram (ONLY visibleStates & visibleTransitions rendered) */}
          <StateDiagram
            spec={spec}
            visibleStates={current.visibleStates}
            visibleTransitions={current.visibleTransitions}
            newlyAddedStates={current.newlyAddedStates}
            newlyAddedTransitions={current.newlyAddedTransitions}
          />
        </div>
      )}
    </div>
  );
}
