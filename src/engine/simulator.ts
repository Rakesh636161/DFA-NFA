import {
  ActiveTransitionRef,
  AutomatonSpec,
  EPSILON,
  SimulationResult,
  SimulationStep,
} from './types';

function formatStateSet(states: string[]): string {
  if (states.length === 0) return '∅';
  if (states.length === 1) return states[0];
  return `{${states.join(', ')}}`;
}

function sortStatesBySpecOrder(spec: AutomatonSpec, stateIds: Iterable<string>): string[] {
  const order = new Map(spec.states.map((s, idx) => [s.id, idx]));
  return Array.from(new Set(stateIds)).sort(
    (a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999)
  );
}

export function computeEpsilonClosure(
  spec: AutomatonSpec,
  seedStates: string[]
): { closure: string[]; epsilonEdges: ActiveTransitionRef[] } {
  const visited = new Set<string>(seedStates);
  const queue = [...seedStates];
  const epsilonEdges: ActiveTransitionRef[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const t of spec.transitions) {
      if (t.from === curr && t.symbol === EPSILON) {
        epsilonEdges.push({ from: t.from, symbol: EPSILON, to: t.to, isEpsilon: true });
        if (!visited.has(t.to)) {
          visited.add(t.to);
          queue.push(t.to);
        }
      }
    }
  }

  return {
    closure: sortStatesBySpecOrder(spec, visited),
    epsilonEdges,
  };
}

export function simulateAutomaton(
  spec: AutomatonSpec,
  rawInput: string
): SimulationResult {
  const normalizedInput = rawInput.trim() === EPSILON ? '' : rawInput.trim();
  const symbols = Array.from(normalizedInput);
  const alphabetSet = new Set(spec.alphabet);

  for (let i = 0; i < symbols.length; i++) {
    if (!alphabetSet.has(symbols[i])) {
      return {
        validInput: false,
        errorMessage: `Symbol '${symbols[i]}' at position ${i + 1} is not in the alphabet Σ = {${spec.alphabet.join(', ')}}.`,
        input: normalizedInput,
        steps: [],
        accepted: false,
        finalStates: [],
        traceSummary: '',
      };
    }
  }

  const acceptingSet = new Set(spec.acceptingStates);
  const steps: SimulationStep[] = [];

  if (spec.type === 'DFA') {
    let currentState = spec.initialState;
    steps.push({
      stepIndex: 0,
      symbolConsumed: null,
      processedInput: '',
      remainingInput: normalizedInput,
      activeStates: [currentState],
      activeTransitions: [],
      note:
        normalizedInput.length === 0
          ? `Start at initial state ${currentState}. Input is the empty string ε.`
          : `Start at initial state ${currentState}. Ready to read '${symbols[0]}'.`,
    });

    for (let i = 0; i < symbols.length; i++) {
      const sym = symbols[i];
      const transition = spec.transitions.find(
        (t) => t.from === currentState && t.symbol === sym
      );

      if (!transition) {
        return {
          validInput: false,
          errorMessage: `No DFA transition defined for δ(${currentState}, ${sym}).`,
          input: normalizedInput,
          steps,
          accepted: false,
          finalStates: [currentState],
          traceSummary: steps.map((s) => s.activeStates[0]).join(' → '),
        };
      }

      const nextState = transition.to;
      steps.push({
        stepIndex: i + 1,
        symbolConsumed: sym,
        processedInput: symbols.slice(0, i + 1).join(''),
        remainingInput: symbols.slice(i + 1).join(''),
        activeStates: [nextState],
        activeTransitions: [{ from: currentState, symbol: sym, to: nextState }],
        note: `δ(${currentState}, ${sym}) = ${nextState}. ${transition.reason}`,
      });
      currentState = nextState;
    }

    const accepted = acceptingSet.has(currentState);
    const traceSummary = steps.map((s) => s.activeStates[0]).join(' → ');

    return {
      validInput: true,
      input: normalizedInput,
      steps,
      accepted,
      finalStates: [currentState],
      traceSummary,
    };
  }

  // NFA Simulation with exact ε-closure
  const initialClosure = computeEpsilonClosure(spec, [spec.initialState]);
  let currentSet = initialClosure.closure;

  steps.push({
    stepIndex: 0,
    symbolConsumed: null,
    processedInput: '',
    remainingInput: normalizedInput,
    activeStates: currentSet,
    beforeClosureStates: [spec.initialState],
    activeTransitions: initialClosure.epsilonEdges,
    note:
      initialClosure.epsilonEdges.length > 0
        ? `Start at ${spec.initialState} and apply ε-closure: ε-CLOSURE({${spec.initialState}}) = ${formatStateSet(currentSet)}.`
        : `Start at initial state set ${formatStateSet(currentSet)}.`,
  });

  for (let i = 0; i < symbols.length; i++) {
    const sym = symbols[i];
    const symbolEdges: ActiveTransitionRef[] = [];
    const directTargets = new Set<string>();

    for (const state of currentSet) {
      for (const t of spec.transitions) {
        if (t.from === state && t.symbol === sym) {
          directTargets.add(t.to);
          symbolEdges.push({ from: t.from, symbol: sym, to: t.to });
        }
      }
    }

    const directList = sortStatesBySpecOrder(spec, directTargets);
    const afterClosure = computeEpsilonClosure(spec, directList);
    const nextSet = afterClosure.closure;

    const allEdges = [...symbolEdges, ...afterClosure.epsilonEdges];
    let note = '';
    if (nextSet.length === 0) {
      note = `From ${formatStateSet(currentSet)} on '${sym}', no outgoing transitions exist. Active set becomes ∅ (dead branch).`;
    } else if (afterClosure.epsilonEdges.length > 0) {
      note = `On '${sym}', move from ${formatStateSet(currentSet)} to ${formatStateSet(directList)}, then take ε-closure to reach ${formatStateSet(nextSet)}.`;
    } else {
      note = `On '${sym}', δ(${formatStateSet(currentSet)}, ${sym}) reaches ${formatStateSet(nextSet)}.`;
    }

    steps.push({
      stepIndex: i + 1,
      symbolConsumed: sym,
      processedInput: symbols.slice(0, i + 1).join(''),
      remainingInput: symbols.slice(i + 1).join(''),
      activeStates: nextSet,
      beforeClosureStates: directList,
      activeTransitions: allEdges,
      note,
    });

    currentSet = nextSet;
  }

  const accepted = currentSet.some((s) => acceptingSet.has(s));
  const traceSummary = steps.map((s) => formatStateSet(s.activeStates)).join(' → ');

  return {
    validInput: true,
    input: normalizedInput,
    steps,
    accepted,
    finalStates: currentSet,
    traceSummary,
  };
}
