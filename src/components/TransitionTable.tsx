import { ActiveTransitionRef, AutomatonSpec, EPSILON } from '../engine/types';

interface TransitionTableProps {
  spec: AutomatonSpec;
  activeStates?: string[];
  activeTransitions?: ActiveTransitionRef[];
}

export function TransitionTable({
  spec,
  activeStates = [],
  activeTransitions = [],
}: TransitionTableProps) {
  const hasEpsilonTransitions =
    spec.hasEpsilon || spec.transitions.some((t) => t.symbol === EPSILON);

  const columns = hasEpsilonTransitions
    ? [...spec.alphabet, EPSILON]
    : [...spec.alphabet];

  const activeStateSet = new Set(activeStates);

  return (
    <div className="rounded-xl border border-cyan-500/25 bg-[#0b1530]/90 overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-cyan-500/20 bg-[#071024] text-slate-200">
              <th className="px-4 py-3 font-semibold">Present State</th>
              {columns.map((sym) => (
                <th key={sym} className="px-4 py-3 font-semibold">
                  Input{' '}
                  <code className="font-mono text-cyan-300">
                    {sym === EPSILON ? 'ε' : sym}
                  </code>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {spec.states.map((state) => {
              const isRowActive = activeStateSet.has(state.id);
              const prefix = [
                state.isInitial ? '→' : '',
                state.isAccepting ? '*' : '',
              ]
                .filter(Boolean)
                .join(' ');

              return (
                <tr
                  key={state.id}
                  className={
                    isRowActive
                      ? spec.type === 'NFA'
                        ? 'bg-violet-500/15'
                        : 'bg-cyan-500/15'
                      : 'hover:bg-white/[0.03]'
                  }
                >
                  <td className="px-4 py-3 font-mono font-medium text-white whitespace-nowrap tabular-nums">
                    <span className="inline-flex items-center gap-2">
                      {prefix && (
                        <span
                          className="w-7 text-xs font-bold text-cyan-300"
                          title={`${state.isInitial ? 'Initial state' : ''}${state.isInitial && state.isAccepting ? ' & ' : ''}${state.isAccepting ? 'Accepting state' : ''}`}
                        >
                          {prefix}
                        </span>
                      )}
                      <span>{state.label}</span>
                    </span>
                  </td>
                  {columns.map((sym) => {
                    const targets = spec.transitions
                      .filter((t) => t.from === state.id && t.symbol === sym)
                      .map((t) => t.to);

                    const isCellActive = activeTransitions.some(
                      (at) => at.from === state.id && at.symbol === sym
                    );

                    const cellText =
                      spec.type === 'DFA'
                        ? targets[0] ?? '—'
                        : targets.length === 0
                          ? '∅'
                          : `{${targets.join(', ')}}`;

                    return (
                      <td
                        key={sym}
                        className={`px-4 py-3 font-mono tabular-nums ${
                          isCellActive
                            ? spec.type === 'NFA'
                              ? 'bg-violet-500/25 font-semibold text-violet-200'
                              : 'bg-cyan-500/25 font-semibold text-cyan-200'
                            : targets.length === 0
                              ? 'text-slate-500'
                              : 'text-slate-200'
                        }`}
                      >
                        {cellText}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-cyan-500/20 bg-[#071024] px-4 py-2.5 text-xs text-slate-300">
        <span>
          <strong className="font-mono text-cyan-300">→</strong> Initial state (
          <code className="font-mono text-white">{spec.initialState}</code>)
        </span>
        <span aria-hidden="true" className="text-slate-600">·</span>
        <span>
          <strong className="font-mono text-cyan-300">*</strong> Accepting state(s) (
          <code className="font-mono text-white">{spec.acceptingStates.join(', ')}</code>)
        </span>
        {spec.type === 'NFA' && (
          <>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span>
              <code className="font-mono text-slate-400">∅</code> empty set
            </span>
          </>
        )}
      </div>
    </div>
  );
}
