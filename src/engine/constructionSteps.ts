import { ActiveTransitionRef, AutomatonSpec, ConstructionStep } from './types';

function transitionKey(t: { from: string; symbol: string; to: string }): string {
  return `${t.from}|${t.symbol}|${t.to}`;
}

export function generateConstructionSequence(spec: AutomatonSpec): ConstructionStep[] {
  const steps: ConstructionStep[] = [];
  const stateMap = new Map(spec.states.map((s) => [s.id, s]));

  // Step 1: Initial state only (with mathematical rationale if present)
  const visibleStateSet = new Set<string>([spec.initialState]);
  const visibleTransitions: ActiveTransitionRef[] = [];
  const addedTransKeys = new Set<string>();

  const initNode = stateMap.get(spec.initialState);
  const rationalePrefix = spec.constructionRationale
    ? `${spec.constructionRationale} `
    : '';

  steps.push({
    stepNumber: 1,
    visibleStates: [spec.initialState],
    visibleTransitions: [],
    newlyAddedStates: [spec.initialState],
    newlyAddedTransitions: [],
    explanation: `Step 1: ${rationalePrefix}Create initial state ${spec.initialState}${initNode?.isAccepting ? ' (accepting state)' : ''}. ${initNode?.meaning ?? ''}`,
  });

  // BFS discovery pass: reveal each reachable state along its first incoming transition
  const bfsQueue: string[] = [spec.initialState];
  while (bfsQueue.length > 0) {
    const curr = bfsQueue.shift()!;
    const outgoing = spec.transitions.filter((t) => t.from === curr);
    for (const t of outgoing) {
      if (!visibleStateSet.has(t.to)) {
        visibleStateSet.add(t.to);
        bfsQueue.push(t.to);

        const ref: ActiveTransitionRef = {
          from: t.from,
          symbol: t.symbol,
          to: t.to,
          isEpsilon: t.symbol === 'ε',
        };
        addedTransKeys.add(transitionKey(ref));
        visibleTransitions.push(ref);

        const targetNode = stateMap.get(t.to);
        steps.push({
          stepNumber: steps.length + 1,
          visibleStates: Array.from(visibleStateSet),
          visibleTransitions: [...visibleTransitions],
          newlyAddedStates: [t.to],
          newlyAddedTransitions: [ref],
          explanation: `Step ${steps.length + 1}: Reveal state ${t.to}${targetNode?.isAccepting ? ' (accepting state)' : ''} and transition δ(${t.from}, ${t.symbol}) → ${t.to}. ${targetNode?.meaning ?? t.reason}`,
        });
      }
    }
  }

  // Fallback for any disconnected states
  for (const s of spec.states) {
    if (!visibleStateSet.has(s.id)) {
      visibleStateSet.add(s.id);
      steps.push({
        stepNumber: steps.length + 1,
        visibleStates: Array.from(visibleStateSet),
        visibleTransitions: [...visibleTransitions],
        newlyAddedStates: [s.id],
        newlyAddedTransitions: [],
        explanation: `Step ${steps.length + 1}: Add state ${s.id}. ${s.meaning}`,
      });
    }
  }

  // Remaining transitions pass (self-loops, back-edges, wrap-around edges, alternate branches)
  const stateOrder = new Map(spec.states.map((s, idx) => [s.id, idx]));
  const remainingTransitions = spec.transitions
    .filter((t) => !addedTransKeys.has(transitionKey(t)))
    .sort((a, b) => {
      const oa = stateOrder.get(a.from) ?? 999;
      const ob = stateOrder.get(b.from) ?? 999;
      if (oa !== ob) return oa - ob;
      return a.symbol.localeCompare(b.symbol);
    });

  for (const t of remainingTransitions) {
    const ref: ActiveTransitionRef = {
      from: t.from,
      symbol: t.symbol,
      to: t.to,
      isEpsilon: t.symbol === 'ε',
    };
    addedTransKeys.add(transitionKey(ref));
    visibleTransitions.push(ref);

    const isSelfLoop = t.from === t.to;
    steps.push({
      stepNumber: steps.length + 1,
      visibleStates: Array.from(visibleStateSet),
      visibleTransitions: [...visibleTransitions],
      newlyAddedStates: [],
      newlyAddedTransitions: [ref],
      explanation: `Step ${steps.length + 1}: Add ${isSelfLoop ? 'self-loop ' : ''}transition δ(${t.from}, ${t.symbol}) → ${t.to}. ${t.reason}`,
    });
  }

  return steps;
}
