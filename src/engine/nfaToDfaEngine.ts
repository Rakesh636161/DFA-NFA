import { generateVerifiedSamples } from './automataAlgebra';
import { validateAutomaton } from './automataValidator';
import {
  ActiveTransitionRef,
  AutomatonSpec,
  EPSILON,
  StateNode,
  Transition,
} from './types';

export type NfaToDfaStepPhase =
  | 'initial-state'
  | 'epsilon-closure'
  | 'create-initial-dfa'
  | 'compute-transition'
  | 'identify-accepting'
  | 'final-table'
  | 'final-diagram';

export interface SubsetTableRow {
  dfaStateId: string;
  nfaSubset: string[];
  isInitial: boolean;
  isAccepting: boolean;
  isDeadState: boolean;
  discoveryReason: string;
  transitions: Record<string, string>;
}

export interface TransitionCalculationDetail {
  stepNumber: number;
  fromDfaId: string;
  fromSubset: string[];
  symbol: string;
  moveResult: string[];
  closureResult: string[];
  targetDfaId: string;
  isNewState: boolean;
  isDeadTarget: boolean;
  formulaText: string;
  explanation: string;
}

export interface AcceptingCheckEntry {
  dfaStateId: string;
  nfaSubset: string[];
  intersection: string[];
  isAccepting: boolean;
  explanation: string;
}

export interface NfaToDfaStep {
  stepNumber: number;
  phase: NfaToDfaStepPhase;
  title: string;
  explanation: string;
  currentDfaStateId: string | null;
  currentSubset: string[];
  currentSymbol: string | null;
  moveResult: string[] | null;
  closureResult: string[] | null;
  targetDfaStateId: string | null;
  isNewDfaState: boolean;
  highlightedNfaStates: string[];
  highlightedNfaEdges: ActiveTransitionRef[];
  visibleDfaStates: string[];
  visibleDfaTransitions: ActiveTransitionRef[];
  newlyAddedDfaStates: string[];
  newlyAddedDfaTransitions: ActiveTransitionRef[];
  subsetRowsSnapshot: SubsetTableRow[];
}

export interface EpsilonClosureEntry {
  stateId: string;
  closure: string[];
  explanation: string;
}

export interface NfaToDfaConversionResult {
  originalNfa: AutomatonSpec;
  convertedDfa: AutomatonSpec;
  hasEpsilon: boolean;
  hasDeadState: boolean;
  epsilonClosures: EpsilonClosureEntry[];
  initialDfaStateId: string;
  initialSubset: string[];
  initialCalculationText: string;
  transitionCalculations: TransitionCalculationDetail[];
  stateMappings: SubsetTableRow[];
  acceptingChecks: AcceptingCheckEntry[];
  steps: NfaToDfaStep[];
  mathExplanation: string;
  conclusion: string;
}

function formatSet(items: string[]): string {
  return items.length === 0 ? '∅' : `{${items.join(', ')}}`;
}

function cloneRows(rows: SubsetTableRow[]): SubsetTableRow[] {
  return rows.map((r) => ({
    ...r,
    nfaSubset: [...r.nfaSubset],
    transitions: { ...r.transitions },
  }));
}

/**
 * Pure Rabin-Scott Subset Construction algorithm (without minimization)
 * using notebook-style state naming D1, D2, D3, ... and complete mathematical working.
 */
export function runSubsetConstructionWithSteps(
  nfa: AutomatonSpec,
  maxStates: number = 32
): NfaToDfaConversionResult {
  const alphabet = [...nfa.alphabet];
  const stateOrder = new Map(nfa.states.map((s, idx) => [s.id, idx]));
  const sortSubset = (ids: Iterable<string>): string[] =>
    Array.from(new Set(ids)).sort(
      (a, b) => (stateOrder.get(a) ?? 999) - (stateOrder.get(b) ?? 999)
    );

  const hasEpsilon =
    nfa.hasEpsilon || nfa.transitions.some((t) => t.symbol === EPSILON);
  const nfaAcceptingSet = new Set(nfa.acceptingStates);

  const computeClosure = (
    seeds: Iterable<string>
  ): { closure: string[]; edges: ActiveTransitionRef[] } => {
    const visited = new Set<string>();
    const queue: string[] = [];
    const edges: ActiveTransitionRef[] = [];

    for (const s of seeds) {
      if (!visited.has(s)) {
        visited.add(s);
        queue.push(s);
      }
    }

    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const tr of nfa.transitions) {
        if (tr.from === curr && tr.symbol === EPSILON) {
          edges.push({ from: tr.from, symbol: EPSILON, to: tr.to, isEpsilon: true });
          if (!visited.has(tr.to)) {
            visited.add(tr.to);
            queue.push(tr.to);
          }
        }
      }
    }

    return { closure: sortSubset(visited), edges };
  };

  const computeMove = (
    subset: string[],
    sym: string
  ): { targets: string[]; edges: ActiveTransitionRef[] } => {
    const targetSet = new Set<string>();
    const edges: ActiveTransitionRef[] = [];
    for (const s of subset) {
      for (const tr of nfa.transitions) {
        if (tr.from === s && tr.symbol === sym) {
          targetSet.add(tr.to);
          edges.push({ from: tr.from, symbol: sym, to: tr.to });
        }
      }
    }
    return { targets: sortSubset(targetSet), edges };
  };

  // Precompute ε-closure table for every NFA state
  const epsilonClosures: EpsilonClosureEntry[] = nfa.states.map((st) => {
    const { closure } = computeClosure([st.id]);
    const extra = closure.filter((id) => id !== st.id);
    return {
      stateId: st.id,
      closure,
      explanation:
        extra.length > 0
          ? `From ${st.id}, following ε-transitions reaches ${formatSet(closure)}.`
          : hasEpsilon
            ? `No outgoing ε-transitions from ${st.id}, so ε-closure({${st.id}}) = {${st.id}}.`
            : `No ε-transitions exist in this NFA, so ε-closure({${st.id}}) = {${st.id}}.`,
    };
  });

  const subsetKey = (subset: string[]) =>
    subset.length === 0 ? '∅' : subset.join(',');

  const subsetToId = new Map<string, string>();
  const rows: SubsetTableRow[] = [];
  const queue: { dfaId: string; subset: string[] }[] = [];

  // Teacher / textbook subset notation directly inside DFA states: {q0}, {q0, q1}, {q0, q1, q2}, ∅
  const allocDfaId = (subset: string[]): string => formatSet(subset);

  const steps: NfaToDfaStep[] = [];
  const visibleDfaStates: string[] = [];
  const visibleDfaTransitions: ActiveTransitionRef[] = [];
  const transitionCalculations: TransitionCalculationDetail[] = [];

  // Step 1: Identify NFA initial state
  steps.push({
    stepNumber: 1,
    phase: 'initial-state',
    title: 'Identify NFA Initial State',
    explanation: `Start with the NFA initial state ${nfa.initialState} over alphabet Σ = {${alphabet.join(', ')}}.`,
    currentDfaStateId: null,
    currentSubset: [nfa.initialState],
    currentSymbol: null,
    moveResult: null,
    closureResult: null,
    targetDfaStateId: null,
    isNewDfaState: false,
    highlightedNfaStates: [nfa.initialState],
    highlightedNfaEdges: [],
    visibleDfaStates: [],
    visibleDfaTransitions: [],
    newlyAddedDfaStates: [],
    newlyAddedDfaTransitions: [],
    subsetRowsSnapshot: [],
  });

  // Step 2: Calculate ε-closure of initial state
  const initClosure = computeClosure([nfa.initialState]);
  steps.push({
    stepNumber: 2,
    phase: 'epsilon-closure',
    title: 'Compute Initial ε-Closure',
    explanation: hasEpsilon
      ? `ε-closure({${nfa.initialState}}) = ${formatSet(initClosure.closure)}, collecting all states reachable via ε-transitions.`
      : `Since this NFA has no ε-transitions, ε-closure({${nfa.initialState}}) = ${formatSet(initClosure.closure)}.`,
    currentDfaStateId: null,
    currentSubset: initClosure.closure,
    currentSymbol: null,
    moveResult: null,
    closureResult: initClosure.closure,
    targetDfaStateId: null,
    isNewDfaState: false,
    highlightedNfaStates: initClosure.closure,
    highlightedNfaEdges: initClosure.edges,
    visibleDfaStates: [],
    visibleDfaTransitions: [],
    newlyAddedDfaStates: [],
    newlyAddedDfaTransitions: [],
    subsetRowsSnapshot: [],
  });

  // Step 3: Create the first DFA state from initial subset
  const initDfaId = allocDfaId(initClosure.closure);
  subsetToId.set(subsetKey(initClosure.closure), initDfaId);
  const initIsAccepting = initClosure.closure.some((id) => nfaAcceptingSet.has(id));
  const initialCalculationText = hasEpsilon
    ? `Initial DFA state = ε-closure({${nfa.initialState}}) = ${initDfaId}`
    : `Initial DFA state = ${initDfaId}`;

  rows.push({
    dfaStateId: initDfaId,
    nfaSubset: initClosure.closure,
    isInitial: true,
    isAccepting: initIsAccepting,
    isDeadState: initClosure.closure.length === 0,
    discoveryReason: hasEpsilon
      ? `Initial DFA state created from ε-closure({${nfa.initialState}}) = ${initDfaId}.`
      : `Initial DFA state created directly from NFA start state ${initDfaId}.`,
    transitions: {},
  });
  queue.push({ dfaId: initDfaId, subset: initClosure.closure });
  visibleDfaStates.push(initDfaId);

  steps.push({
    stepNumber: 3,
    phase: 'create-initial-dfa',
    title: `Create Initial DFA State ${initDfaId}`,
    explanation: `Create initial DFA state ${initDfaId}${initIsAccepting ? ' (accepting because it contains an NFA final state)' : ''}.`,
    currentDfaStateId: initDfaId,
    currentSubset: initClosure.closure,
    currentSymbol: null,
    moveResult: null,
    closureResult: initClosure.closure,
    targetDfaStateId: initDfaId,
    isNewDfaState: true,
    highlightedNfaStates: initClosure.closure,
    highlightedNfaEdges: [],
    visibleDfaStates: [...visibleDfaStates],
    visibleDfaTransitions: [],
    newlyAddedDfaStates: [initDfaId],
    newlyAddedDfaTransitions: [],
    subsetRowsSnapshot: cloneRows(rows),
  });

  const dfaTransitions: Transition[] = [];
  let hasDeadState = false;

  // Steps 4..K: BFS subset construction
  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currRow = rows.find((r) => r.dfaStateId === curr.dfaId)!;

    for (const sym of alphabet) {
      const moveRes = computeMove(curr.subset, sym);
      const afterClosure = computeClosure(moveRes.targets);
      const nextSubset = afterClosure.closure;
      const key = subsetKey(nextSubset);

      let targetDfaId = subsetToId.get(key);
      let isNew = false;

      if (!targetDfaId) {
        if (rows.length >= maxStates) {
          throw new Error(
            `Subset construction exceeded the interactive display limit of ${maxStates} DFA states.`
          );
        }
        targetDfaId = allocDfaId(nextSubset);
        subsetToId.set(key, targetDfaId);
        const targetAccepting = nextSubset.some((id) => nfaAcceptingSet.has(id));
        const isDead = nextSubset.length === 0;
        if (isDead) hasDeadState = true;

        rows.push({
          dfaStateId: targetDfaId,
          nfaSubset: nextSubset,
          isInitial: false,
          isAccepting: targetAccepting,
          isDeadState: isDead,
          discoveryReason: isDead
            ? `Empty-set dead state ∅ created when δ(${curr.dfaId}, ${sym}) yields no NFA states.`
            : hasEpsilon
              ? `Discovered from δ(${curr.dfaId}, ${sym}) = ε-closure(${formatSet(moveRes.targets)}) = ${targetDfaId}.`
              : `Discovered from δ(${curr.dfaId}, ${sym}) = δ_NFA(${curr.dfaId}, ${sym}) = ${targetDfaId}.`,
          transitions: {},
        });
        queue.push({ dfaId: targetDfaId, subset: nextSubset });
        visibleDfaStates.push(targetDfaId);
        isNew = true;
      }

      currRow.transitions[sym] = targetDfaId;

      const transRef: ActiveTransitionRef = {
        from: curr.dfaId,
        symbol: sym,
        to: targetDfaId,
      };
      visibleDfaTransitions.push(transRef);

      const transitionReason =
        nextSubset.length === 0
          ? `δ(${curr.dfaId}, ${sym}): move(${curr.dfaId}, ${sym}) = ∅.`
          : hasEpsilon
            ? `δ(${curr.dfaId}, ${sym}): move(${curr.dfaId}, ${sym}) = ${formatSet(moveRes.targets)}, ε-closure = ${targetDfaId}.`
            : `δ(${curr.dfaId}, ${sym}) = ${targetDfaId}.`;

      dfaTransitions.push({
        from: curr.dfaId,
        symbol: sym,
        to: targetDfaId,
        reason: transitionReason,
      });

      const formulaText =
        curr.subset.length === 0
          ? `δ'(∅, ${sym}) = move(∅, ${sym}) = ∅`
          : nextSubset.length === 0
            ? hasEpsilon
              ? `δ'(${curr.dfaId}, ${sym}) = ε-closure(move(${curr.dfaId}, ${sym})) = ε-closure(∅) = ∅`
              : `δ'(${curr.dfaId}, ${sym}) = ⋃ δ(q, ${sym}) for q ∈ ${curr.dfaId} = ∅`
            : hasEpsilon
              ? `δ'(${curr.dfaId}, ${sym}) = ε-closure(move(${curr.dfaId}, ${sym})) = ε-closure(${formatSet(moveRes.targets)}) = ${targetDfaId}`
              : `δ'(${curr.dfaId}, ${sym}) = ⋃ δ(q, ${sym}) for q ∈ ${curr.dfaId} = ${targetDfaId}`;

      const stepExplanation =
        curr.subset.length === 0
          ? `From dead state ∅ on '${sym}', no NFA transitions exist, so ∅ loops back to ∅.`
          : nextSubset.length === 0
            ? `From ${curr.dfaId} on '${sym}', no NFA transition applies, yielding ${isNew ? 'new dead state ∅' : 'dead state ∅'}.`
            : hasEpsilon
              ? `On '${sym}' from ${curr.dfaId}: move = ${formatSet(moveRes.targets)}, ε-closure = ${targetDfaId} (${isNew ? 'new DFA state' : 'existing DFA state'}).`
              : `On '${sym}' from ${curr.dfaId}: union of NFA transitions reaches ${targetDfaId} (${isNew ? 'new DFA state' : 'existing DFA state'}).`;

      transitionCalculations.push({
        stepNumber: transitionCalculations.length + 1,
        fromDfaId: curr.dfaId,
        fromSubset: curr.subset,
        symbol: sym,
        moveResult: moveRes.targets,
        closureResult: nextSubset,
        targetDfaId,
        isNewState: isNew,
        isDeadTarget: nextSubset.length === 0,
        formulaText,
        explanation: stepExplanation,
      });

      steps.push({
        stepNumber: steps.length + 1,
        phase: 'compute-transition',
        title: `Compute δ'(${curr.dfaId}, ${sym}) → ${targetDfaId}`,
        explanation: stepExplanation,
        currentDfaStateId: curr.dfaId,
        currentSubset: curr.subset,
        currentSymbol: sym,
        moveResult: moveRes.targets,
        closureResult: nextSubset,
        targetDfaStateId: targetDfaId,
        isNewDfaState: isNew,
        highlightedNfaStates: Array.from(
          new Set([...curr.subset, ...moveRes.targets, ...nextSubset])
        ),
        highlightedNfaEdges: [...moveRes.edges, ...afterClosure.edges],
        visibleDfaStates: [...visibleDfaStates],
        visibleDfaTransitions: [...visibleDfaTransitions],
        newlyAddedDfaStates: isNew ? [targetDfaId] : [],
        newlyAddedDfaTransitions: [transRef],
        subsetRowsSnapshot: cloneRows(rows),
      });
    }
  }

  const acceptingDfaIds = rows.filter((r) => r.isAccepting).map((r) => r.dfaStateId);

  const acceptingChecks: AcceptingCheckEntry[] = rows.map((r) => {
    const intersection = r.nfaSubset.filter((id) => nfaAcceptingSet.has(id));
    const isAcc = intersection.length > 0;
    return {
      dfaStateId: r.dfaStateId,
      nfaSubset: r.nfaSubset,
      intersection,
      isAccepting: isAcc,
      explanation: r.isDeadState
        ? '∅ contains no NFA states, so ∅ ∉ F\'.'
        : isAcc
          ? `${r.dfaStateId} contains accepting NFA state(s) ${formatSet(intersection)}, so ${r.dfaStateId} ∈ F'.`
          : `${r.dfaStateId} has ∅ intersection with F_NFA = ${formatSet(nfa.acceptingStates)}, so ${r.dfaStateId} ∉ F'.`,
    };
  });

  // Identify final DFA states step
  steps.push({
    stepNumber: steps.length + 1,
    phase: 'identify-accepting',
    title: 'Identify Accepting DFA States',
    explanation:
      acceptingDfaIds.length > 0
        ? `Any DFA subset intersecting F_NFA = ${formatSet(nfa.acceptingStates)} is accepting: F' = ${formatSet(acceptingDfaIds)}.`
        : `No reachable subset intersects F_NFA = ${formatSet(nfa.acceptingStates)}, so F' = ∅.`,
    currentDfaStateId: null,
    currentSubset: nfa.acceptingStates,
    currentSymbol: null,
    moveResult: null,
    closureResult: null,
    targetDfaStateId: null,
    isNewDfaState: false,
    highlightedNfaStates: nfa.acceptingStates,
    highlightedNfaEdges: [],
    visibleDfaStates: [...visibleDfaStates],
    visibleDfaTransitions: [...visibleDfaTransitions],
    newlyAddedDfaStates: [],
    newlyAddedDfaTransitions: [],
    subsetRowsSnapshot: cloneRows(rows),
  });

  // Final transition table step
  steps.push({
    stepNumber: steps.length + 1,
    phase: 'final-table',
    title: 'Complete DFA Transition Table',
    explanation: `All ${rows.length} reachable DFA states (${rows.map((r) => r.dfaStateId).join(', ')}) and ${dfaTransitions.length} deterministic transitions are complete.`,
    currentDfaStateId: null,
    currentSubset: [],
    currentSymbol: null,
    moveResult: null,
    closureResult: null,
    targetDfaStateId: null,
    isNewDfaState: false,
    highlightedNfaStates: [],
    highlightedNfaEdges: [],
    visibleDfaStates: [...visibleDfaStates],
    visibleDfaTransitions: [...visibleDfaTransitions],
    newlyAddedDfaStates: [],
    newlyAddedDfaTransitions: [],
    subsetRowsSnapshot: cloneRows(rows),
  });

  // Final DFA diagram step
  steps.push({
    stepNumber: steps.length + 1,
    phase: 'final-diagram',
    title: 'Display Completed DFA Diagram',
    explanation: `Subset construction is complete: ${nfa.states.length}-state NFA converted to an equivalent ${rows.length}-state complete DFA (${rows.map((r) => r.dfaStateId).join(', ')}).`,
    currentDfaStateId: null,
    currentSubset: [],
    currentSymbol: null,
    moveResult: null,
    closureResult: null,
    targetDfaStateId: null,
    isNewDfaState: false,
    highlightedNfaStates: [],
    highlightedNfaEdges: [],
    visibleDfaStates: [...visibleDfaStates],
    visibleDfaTransitions: [...visibleDfaTransitions],
    newlyAddedDfaStates: [],
    newlyAddedDfaTransitions: [],
    subsetRowsSnapshot: cloneRows(rows),
  });

  const dfaStates: StateNode[] = rows.map((r) => ({
    id: r.dfaStateId,
    label: r.dfaStateId,
    isInitial: r.isInitial,
    isAccepting: r.isAccepting,
    meaning: r.isDeadState
      ? 'Empty-set dead state ∅ (all symbols remain in ∅).'
      : `Subset of NFA states ${r.dfaStateId}${r.isAccepting ? ` — accepting (contains ${r.nfaSubset.filter((id) => nfaAcceptingSet.has(id)).join(', ')})` : ''}.`,
  }));

  const convertedDfa: AutomatonSpec = {
    id: `converted-dfa-${Date.now()}`,
    title: `Converted DFA (Subset Construction from ${nfa.title})`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states: dfaStates,
    initialState: initDfaId,
    acceptingStates: acceptingDfaIds,
    transitions: dfaTransitions,
    problemStatement: nfa.problemStatement,
    understanding: `Equivalent complete DFA produced via Rabin-Scott subset construction from the ${nfa.states.length}-state ${hasEpsilon ? 'ε-NFA' : 'NFA'}.`,
    mathInterpretation: `Each DFA state is a reachable subset S ⊆ Q_NFA closed under ε-transitions, with δ'(S, a) = ε-closure(⋃_{q ∈ S} δ(q, a)).`,
    constructionRationale: `Subset construction explored ${rows.length} reachable subset state(s) starting from ${initialCalculationText}.`,
    requiredCondition: nfa.requiredCondition,
    acceptingCondition:
      acceptingDfaIds.length > 0
        ? `Accepts when computation ends in F' = {${acceptingDfaIds.join(', ')}} (subsets intersecting F_NFA).`
        : "F' = ∅ (no reachable subset contains an NFA accepting state).",
    conclusion: `The ${nfa.states.length}-state ${hasEpsilon ? 'ε-NFA' : 'NFA'} was determinized via subset construction into a ${dfaStates.length}-state complete DFA with subset states {${dfaStates.map((s) => s.id).join(', ')}} accepting the exact same regular language.`,
    sampleStrings: [],
  };

  convertedDfa.sampleStrings = generateVerifiedSamples(convertedDfa);

  const check = validateAutomaton(convertedDfa);
  if (!check.valid) {
    throw new Error(`Converted DFA failed validation: ${check.errors.join('; ')}`);
  }

  return {
    originalNfa: nfa,
    convertedDfa,
    hasEpsilon,
    hasDeadState,
    epsilonClosures,
    initialDfaStateId: initDfaId,
    initialSubset: initClosure.closure,
    initialCalculationText,
    transitionCalculations,
    stateMappings: rows,
    acceptingChecks,
    steps,
    mathExplanation: hasEpsilon
      ? `Starting from ${initialCalculationText}, each reachable subset S ⊆ Q_NFA transitions on symbol a ∈ Σ to ε-closure(move(S, a)). A subset state S is accepting iff S ∩ F_NFA ≠ ∅ where F_NFA = ${formatSet(nfa.acceptingStates)}.`
      : `Starting from ${initialCalculationText}, each reachable subset S ⊆ Q_NFA transitions on symbol a ∈ Σ to ⋃_{q ∈ S} δ(q, a). A subset state S is accepting iff S ∩ F_NFA ≠ ∅ where F_NFA = ${formatSet(nfa.acceptingStates)}.`,
    conclusion: `Subset construction generated ${dfaStates.length} reachable DFA subset states ({${rows.map((r) => r.dfaStateId).join(', ')}}) with initial state ${initDfaId} and accepting states F' = {${acceptingDfaIds.join(', ') || '∅'}}, preserving the exact language of the original NFA.`,
  };
}
