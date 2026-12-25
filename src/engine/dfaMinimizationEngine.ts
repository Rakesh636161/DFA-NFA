import { generateVerifiedSamples } from './automataAlgebra';
import { validateAutomaton } from './automataValidator';
import { AutomatonSpec, StateNode, Transition } from './types';

export interface PreprocessedDfaInfo {
  originalDfa: AutomatonSpec;
  preparedDfa: AutomatonSpec;
  unreachableStates: string[];
  addedDeadState: string | null;
  preprocessingNotes: string[];
}

export interface TableFillingCell {
  rowState: string; // index i > j
  colState: string; // index j < i
  marked: boolean;
  round: number | null; // 0 = base (final vs non-final), >=1 = iterative pass
  reason: string | null;
  witnessSymbol?: string;
  witnessPair?: [string, string];
}

export interface TableFillingStep {
  stepNumber: number;
  title: string;
  explanation: string;
  phase:
    | 'original-dfa'
    | 'init-table'
    | 'base-mark'
    | 'compare-pair'
    | 'iterative-mark'
    | 'pass-complete'
    | 'equivalent-pairs'
    | 'minimized-dfa'
    | 'conclusion';
  currentPair: [string, string] | null;
  examinedSymbol: string | null;
  targetPair: [string, string] | null;
  targetPairWasMarked: boolean;
  justMarkedPair: [string, string] | null;
  equivalentPairs: [string, string][];
  mergedGroups: string[][];
  cells: TableFillingCell[];
}

export interface TableFillingPassMark {
  pair: [string, string];
  symbol: string;
  witnessPair: [string, string];
  reason: string;
}

export interface TableFillingPassLog {
  round: number;
  marks: TableFillingPassMark[];
  note: string;
}

export interface TableFillingMinimizationResult {
  preprocessing: PreprocessedDfaInfo;
  orderedStates: string[];
  allUnorderedPairs: [string, string][];
  baseMarkedPairs: { pair: [string, string]; reason: string }[];
  iterativePassLogs: TableFillingPassLog[];
  finalCells: TableFillingCell[];
  steps: TableFillingStep[];
  equivalentPairs: [string, string][];
  equivalenceClasses: { newStateId: string; members: string[]; isInitial: boolean; isAccepting: boolean }[];
  removedRedundantStates: string[];
  minimizedDfa: AutomatonSpec;
  conclusion: string;
}

export interface PartitionTransitionRow {
  stateId: string;
  groupIndex: number;
  transitions: Record<string, { target: string; targetGroupIndex: number }>;
  signature: string;
}

export interface PartitionRefinementStep {
  stepNumber: number;
  title: string;
  explanation: string;
  phase:
    | 'original-dfa'
    | 'initial-partition'
    | 'inspect-group'
    | 'split-group'
    | 'keep-group'
    | 'round-complete'
    | 'final-partition'
    | 'minimized-dfa'
    | 'conclusion';
  roundIndex: number; // 0 for P0, 1 for P1...
  partitions: string[][];
  activeGroupIndex: number | null;
  comparedSymbol: string | null;
  movedStates: string[];
  transitionRows: PartitionTransitionRow[];
  splitReason: string | null;
}

export interface PartitionRoundHistory {
  label: string;
  groups: string[][];
  explanation: string;
  splitDetails: string[];
  transitionRows: PartitionTransitionRow[];
}

export interface PartitionRefinementMinimizationResult {
  preprocessing: PreprocessedDfaInfo;
  initialPartition: string[][];
  partitionHistory: PartitionRoundHistory[];
  finalPartition: string[][];
  steps: PartitionRefinementStep[];
  equivalenceClasses: { newStateId: string; members: string[]; isInitial: boolean; isAccepting: boolean }[];
  removedRedundantStates: string[];
  minimizedDfa: AutomatonSpec;
  conclusion: string;
}

function pairKey(a: string, b: string): string {
  return a < b ? `${a}\0${b}` : `${b}\0${a}`;
}

function formatEquivalenceClassId(members: string[]): string {
  return `{${members.join(', ')}}`;
}

function orderedPair(a: string, b: string): [string, string] {
  return a < b ? [a, b] : [b, a];
}

function cloneCells(cells: TableFillingCell[]): TableFillingCell[] {
  return cells.map((c) => ({
    ...c,
    witnessPair: c.witnessPair ? [...c.witnessPair] as [string, string] : undefined,
  }));
}

function clonePartitions(parts: string[][]): string[][] {
  return parts.map((g) => [...g]);
}

/**
 * Shared preprocessing for both DFA minimization algorithms:
 * 1. Completes any missing transitions with a consistent dead state (`q_dead`).
 * 2. Removes unreachable states from the initial state in BFS order.
 */
export function preprocessDfaForMinimization(dfa: AutomatonSpec): PreprocessedDfaInfo {
  const alphabet = [...dfa.alphabet];
  const stateIds = dfa.states.map((s) => s.id);
  const existingSet = new Set(stateIds);

  if (!dfa.initialState || !existingSet.has(dfa.initialState)) {
    throw new Error(
      `Invalid DFA: initial state '${dfa.initialState || '(missing)'}' does not exist in Q = {${stateIds.join(', ')}}.`
    );
  }

  // Synchronize accepting state membership from both dfa.acceptingStates and StateNode.isAccepting
  const accSet = new Set<string>([
    ...dfa.acceptingStates.filter((id) => existingSet.has(id)),
    ...dfa.states.filter((s) => s.isAccepting).map((s) => s.id),
  ]);

  // Check if any (state, symbol) in the input DFA is missing a transition
  let needsDeadState = false;
  for (const st of stateIds) {
    for (const sym of alphabet) {
      const hasTr = dfa.transitions.some((t) => t.from === st && t.symbol === sym);
      if (!hasTr) {
        needsDeadState = true;
        break;
      }
    }
    if (needsDeadState) break;
  }

  let deadStateId: string | null = null;
  const workingStates: StateNode[] = dfa.states.map((s) => ({
    ...s,
    isInitial: s.id === dfa.initialState,
    isAccepting: accSet.has(s.id),
  }));
  const workingTransitions: Transition[] = dfa.transitions.map((t) => ({ ...t }));

  if (needsDeadState) {
    deadStateId = 'q_dead';
    let suffix = 1;
    while (existingSet.has(deadStateId)) {
      deadStateId = `q_dead_${suffix++}`;
    }
    workingStates.push({
      id: deadStateId,
      label: deadStateId,
      isInitial: false,
      isAccepting: false,
      meaning: `Dead/trap state ${deadStateId} added to complete partial DFA transitions.`,
    });

    for (const st of workingStates) {
      for (const sym of alphabet) {
        const hasTr = workingTransitions.some((t) => t.from === st.id && t.symbol === sym);
        if (!hasTr) {
          workingTransitions.push({
            from: st.id,
            symbol: sym,
            to: deadStateId,
            reason:
              st.id === deadStateId
                ? `Self-loop on dead state ${deadStateId} for '${sym}'.`
                : `Missing transition δ(${st.id}, ${sym}) completed to dead state ${deadStateId}.`,
          });
        }
      }
    }
  }

  // BFS reachability from initialState
  const reachable = new Set<string>([dfa.initialState]);
  const bfsQueue = [dfa.initialState];
  while (bfsQueue.length > 0) {
    const curr = bfsQueue.shift()!;
    for (const sym of alphabet) {
      const tr = workingTransitions.find((t) => t.from === curr && t.symbol === sym);
      if (tr && !reachable.has(tr.to)) {
        reachable.add(tr.to);
        bfsQueue.push(tr.to);
      }
    }
  }

  const unreachableStates = dfa.states
    .filter((s) => !reachable.has(s.id))
    .map((s) => s.id);

  // If deadState was added only for unreachable states and isn't reachable itself, drop it cleanly
  const actualDeadAdded =
    deadStateId && reachable.has(deadStateId) ? deadStateId : null;

  const preparedStates = workingStates.filter((s) => reachable.has(s.id));
  const preparedTransitions = workingTransitions.filter(
    (t) => reachable.has(t.from) && reachable.has(t.to)
  );

  const preprocessingNotes: string[] = [];
  if (actualDeadAdded) {
    preprocessingNotes.push(
      `Added dead state '${actualDeadAdded}' to make transition function δ total.`
    );
  }
  if (unreachableStates.length > 0) {
    preprocessingNotes.push(
      `Removed unreachable state(s) {${unreachableStates.join(', ')}} before minimization.`
    );
  }
  if (preprocessingNotes.length === 0) {
    preprocessingNotes.push(
      `All ${preparedStates.length} states are reachable from ${dfa.initialState} and δ is complete.`
    );
  }

  const preparedDfa: AutomatonSpec = {
    ...dfa,
    id: `${dfa.id}-prepared`,
    type: 'DFA',
    hasEpsilon: false,
    states: preparedStates,
    acceptingStates: preparedStates.filter((s) => s.isAccepting).map((s) => s.id),
    transitions: preparedTransitions,
  };

  return {
    originalDfa: dfa,
    preparedDfa,
    unreachableStates,
    addedDeadState: actualDeadAdded,
    preprocessingNotes,
  };
}

/**
 * Shared helper that converts equivalence classes into a canonical minimal AutomatonSpec.
 */
function buildMinimizedSpecFromClasses(
  prep: PreprocessedDfaInfo,
  rawGroups: string[][],
  methodLabel: string
): {
  minimizedDfa: AutomatonSpec;
  equivalenceClasses: { newStateId: string; members: string[]; isInitial: boolean; isAccepting: boolean }[];
  removedRedundantStates: string[];
} {
  const dfa = prep.preparedDfa;
  const accSet = new Set(dfa.acceptingStates);
  const transMap = new Map<string, string>();
  for (const t of dfa.transitions) {
    transMap.set(`${t.from}|${t.symbol}`, t.to);
  }

  // Order groups cleanly in BFS order starting from the group containing the true initialState
  const initGroup = rawGroups.find((g) => g.includes(dfa.initialState));
  if (!initGroup) {
    throw new Error(
      `Initial state '${dfa.initialState}' was not found in any equivalence class.`
    );
  }
  const orderedGroups: string[][] = [initGroup];
  const seenGroup = new Set<string[]>([initGroup]);
  const q: string[][] = [initGroup];

  while (q.length > 0) {
    const grp = q.shift()!;
    const rep = grp[0];
    for (const sym of dfa.alphabet) {
      const target = transMap.get(`${rep}|${sym}`)!;
      const targetGrp = rawGroups.find((g) => g.includes(target))!;
      if (!seenGroup.has(targetGrp)) {
        seenGroup.add(targetGrp);
        orderedGroups.push(targetGrp);
        q.push(targetGrp);
      }
    }
  }

  const stateOrder = new Map(dfa.states.map((s, idx) => [s.id, idx]));
  const sortedGroups = orderedGroups.map((g) =>
    [...g].sort((a, b) => (stateOrder.get(a) ?? 999) - (stateOrder.get(b) ?? 999))
  );

  const oldToNew = new Map<string, string>();
  const equivalenceClasses = sortedGroups.map((members) => {
    const newStateId = formatEquivalenceClassId(members);
    for (const m of members) oldToNew.set(m, newStateId);
    return {
      newStateId,
      members,
      isInitial: members.includes(dfa.initialState),
      isAccepting: accSet.has(members[0]),
    };
  });

  const initialClass = equivalenceClasses.find((ec) => ec.isInitial);
  if (!initialClass) {
    throw new Error(
      `Failed to preserve initial state '${dfa.initialState}' in minimized DFA.`
    );
  }

  const newStates: StateNode[] = equivalenceClasses.map((ec) => ({
    id: ec.newStateId,
    label: ec.newStateId,
    isInitial: ec.isInitial,
    isAccepting: ec.isAccepting,
    meaning:
      ec.members.length > 1
        ? `Merged equivalence class ${ec.newStateId}.${ec.isInitial ? ` (Initial — contains ${dfa.initialState})` : ''}${ec.isAccepting ? ' (Accepting)' : ''}`
        : `Equivalence class ${ec.newStateId}.${ec.isInitial ? ` (Initial — ${dfa.initialState})` : ''}${ec.isAccepting ? ' (Accepting)' : ''}`,
  }));

  const newTransitions: Transition[] = [];
  for (const ec of equivalenceClasses) {
    const rep = ec.members[0];
    for (const sym of dfa.alphabet) {
      const targetOld = transMap.get(`${rep}|${sym}`)!;
      const targetNew = oldToNew.get(targetOld)!;
      newTransitions.push({
        from: ec.newStateId,
        symbol: sym,
        to: targetNew,
        reason: `δ(${ec.newStateId}, ${sym}) = ${targetNew} (since δ(${rep}, ${sym}) = ${targetOld} ∈ ${targetNew}).`,
      });
    }
  }

  const removedRedundantStates = [
    ...prep.unreachableStates,
    ...equivalenceClasses.flatMap((ec) => ec.members.slice(1)),
  ];

  const minimizedDfa: AutomatonSpec = {
    id: `minimized-${methodLabel.toLowerCase().replace(/\s+/g, '-')}-${Date.now()}`,
    title: `Minimized DFA (${methodLabel}) — ${newStates.length} States`,
    type: 'DFA',
    alphabet: [...dfa.alphabet],
    hasEpsilon: false,
    states: newStates,
    initialState: initialClass.newStateId,
    acceptingStates: newStates.filter((s) => s.isAccepting).map((s) => s.id),
    transitions: newTransitions,
    problemStatement: prep.originalDfa.problemStatement,
    understanding: `Minimized from ${prep.originalDfa.states.length} original state(s) to ${newStates.length} minimal state(s) using the ${methodLabel}.`,
    mathInterpretation: `Equivalence classes: ${equivalenceClasses.map((ec) => ec.newStateId).join(', ')}.`,
    constructionRationale: prep.preprocessingNotes.join(' '),
    requiredCondition: prep.originalDfa.requiredCondition,
    acceptingCondition:
      newStates.some((s) => s.isAccepting)
        ? `Accepts when final state is in F_min = {${newStates.filter((s) => s.isAccepting).map((s) => s.id).join(', ')}}.`
        : 'F_min = ∅ (empty language).',
    conclusion: `Minimal DFA has ${newStates.length} states (${prep.originalDfa.states.length - newStates.length} state(s) reduced).`,
    sampleStrings: [],
  };

  minimizedDfa.sampleStrings = generateVerifiedSamples(minimizedDfa);
  const val = validateAutomaton(minimizedDfa);
  if (!val.valid) {
    throw new Error(`Minimized DFA failed validation: ${val.errors.join('; ')}`);
  }

  return { minimizedDfa, equivalenceClasses, removedRedundantStates };
}

/**
 * METHOD 1: TABLE FILLING METHOD (Myhill-Nerode Table-Filling Algorithm)
 * Produces every progressive marking and comparison step.
 */
export function runTableFillingMinimization(
  rawDfa: AutomatonSpec
): TableFillingMinimizationResult {
  const prep = preprocessDfaForMinimization(rawDfa);
  const dfa = prep.preparedDfa;
  const states = dfa.states.map((s) => s.id);
  const accSet = new Set(dfa.acceptingStates);
  const transMap = new Map<string, string>();
  for (const t of dfa.transitions) {
    transMap.set(`${t.from}|${t.symbol}`, t.to);
  }

  const cells: TableFillingCell[] = [];
  const cellIndexByKey = new Map<string, number>();

  for (let i = 1; i < states.length; i++) {
    for (let j = 0; j < i; j++) {
      const rowState = states[i];
      const colState = states[j];
      const idx = cells.length;
      cells.push({
        rowState,
        colState,
        marked: false,
        round: null,
        reason: null,
      });
      cellIndexByKey.set(pairKey(rowState, colState), idx);
    }
  }

  const steps: TableFillingStep[] = [];

  // Step 1: Display original DFA (+ preprocessing summary)
  steps.push({
    stepNumber: 1,
    title: 'Display Original DFA & Preprocess',
    explanation:
      prep.unreachableStates.length > 0 || prep.addedDeadState
        ? `${prep.preprocessingNotes.join(' ')} Working on ${states.length} reachable complete states {${states.join(', ')}}.`
        : `Original DFA has ${states.length} reachable complete states {${states.join(', ')}} with initial state ${dfa.initialState} and final states F = ${dfa.acceptingStates.length ? `{${dfa.acceptingStates.join(', ')}}` : '∅'}.`,
    phase: 'original-dfa',
    currentPair: null,
    examinedSymbol: null,
    targetPair: null,
    targetPairWasMarked: false,
    justMarkedPair: null,
    equivalentPairs: [],
    mergedGroups: [],
    cells: cloneCells(cells),
  });

  // Step 2: Create state-pair table
  steps.push({
    stepNumber: 2,
    title: 'Create State-Pair Table',
    explanation: `Generate all ${cells.length} unordered pairs {p, q} of distinct states from {${states.join(', ')}}. All cells begin unmarked.`,
    phase: 'init-table',
    currentPair: null,
    examinedSymbol: null,
    targetPair: null,
    targetPairWasMarked: false,
    justMarkedPair: null,
    equivalentPairs: [],
    mergedGroups: [],
    cells: cloneCells(cells),
  });

  const allUnorderedPairs: [string, string][] = cells.map((c) => [c.colState, c.rowState]);
  const baseMarkedPairs: { pair: [string, string]; reason: string }[] = [];
  const iterativePassLogs: TableFillingPassLog[] = [];

  // Step 3+: Base marking — mark every pair (p, q) where one is accepting and one is non-accepting
  for (let idx = 0; idx < cells.length; idx++) {
    const cell = cells[idx];
    const pAcc = accSet.has(cell.rowState);
    const qAcc = accSet.has(cell.colState);
    if (pAcc !== qAcc) {
      const accOne = pAcc ? cell.rowState : cell.colState;
      const nonAccOne = pAcc ? cell.colState : cell.rowState;
      cell.marked = true;
      cell.round = 0;
      cell.reason = `${accOne} ∈ F while ${nonAccOne} ∉ F (distinguished by empty string ε).`;
      baseMarkedPairs.push({
        pair: [cell.colState, cell.rowState],
        reason: cell.reason,
      });

      steps.push({
        stepNumber: steps.length + 1,
        title: `Base Mark {${cell.colState}, ${cell.rowState}}`,
        explanation: `Mark {${cell.colState}, ${cell.rowState}} because ${accOne} is an accepting state and ${nonAccOne} is non-accepting — they disagree on ε.`,
        phase: 'base-mark',
        currentPair: [cell.colState, cell.rowState],
        examinedSymbol: null,
        targetPair: null,
        targetPairWasMarked: false,
        justMarkedPair: [cell.colState, cell.rowState],
        equivalentPairs: [],
        mergedGroups: [],
        cells: cloneCells(cells),
      });
    }
  }

  // Step 4+: Iterative marking until convergence
  let round = 1;
  let changed = true;
  while (changed) {
    changed = false;
    let markedInPass = 0;
    const passMarks: TableFillingPassMark[] = [];

    for (let idx = 0; idx < cells.length; idx++) {
      const cell = cells[idx];
      if (cell.marked) continue;

      const p = cell.colState;
      const q = cell.rowState;

      for (const sym of dfa.alphabet) {
        const nextP = transMap.get(`${p}|${sym}`)!;
        const nextQ = transMap.get(`${q}|${sym}`)!;

        if (nextP === nextQ) {
          steps.push({
            stepNumber: steps.length + 1,
            title: `Check {${p}, ${q}} on '${sym}'`,
            explanation: `δ(${p}, ${sym}) = ${nextP} and δ(${q}, ${sym}) = ${nextQ} reach the same state ${nextP}, so '${sym}' does not distinguish {${p}, ${q}}.`,
            phase: 'compare-pair',
            currentPair: [p, q],
            examinedSymbol: sym,
            targetPair: [nextP, nextQ],
            targetPairWasMarked: false,
            justMarkedPair: null,
            equivalentPairs: [],
            mergedGroups: [],
            cells: cloneCells(cells),
          });
          continue;
        }

        const targetIdx = cellIndexByKey.get(pairKey(nextP, nextQ))!;
        const targetCell = cells[targetIdx];
        const ordTarget = orderedPair(nextP, nextQ);

        if (targetCell.marked) {
          cell.marked = true;
          cell.round = round;
          cell.witnessSymbol = sym;
          cell.witnessPair = ordTarget;
          cell.reason = `On '${sym}', δ(${p}, ${sym}) = ${nextP} and δ(${q}, ${sym}) = ${nextQ}, and {${ordTarget[0]}, ${ordTarget[1]}} is already marked.`;
          changed = true;
          markedInPass += 1;
          passMarks.push({
            pair: [p, q],
            symbol: sym,
            witnessPair: ordTarget,
            reason: cell.reason,
          });

          steps.push({
            stepNumber: steps.length + 1,
            title: `Mark {${p}, ${q}} via '${sym}'`,
            explanation: `On '${sym}', (${p}, ${q}) → (${nextP}, ${nextQ}). Because {${ordTarget[0]}, ${ordTarget[1]}} is marked, mark {${p}, ${q}} (Pass ${round}).`,
            phase: 'iterative-mark',
            currentPair: [p, q],
            examinedSymbol: sym,
            targetPair: ordTarget,
            targetPairWasMarked: true,
            justMarkedPair: [p, q],
            equivalentPairs: [],
            mergedGroups: [],
            cells: cloneCells(cells),
          });
          break; // Pair is now marked; move to next unmarked pair
        } else {
          steps.push({
            stepNumber: steps.length + 1,
            title: `Check {${p}, ${q}} on '${sym}'`,
            explanation: `On '${sym}', (${p}, ${q}) → (${nextP}, ${nextQ}). Pair {${ordTarget[0]}, ${ordTarget[1]}} is currently unmarked.`,
            phase: 'compare-pair',
            currentPair: [p, q],
            examinedSymbol: sym,
            targetPair: ordTarget,
            targetPairWasMarked: false,
            justMarkedPair: null,
            equivalentPairs: [],
            mergedGroups: [],
            cells: cloneCells(cells),
          });
        }
      }
    }

    iterativePassLogs.push({
      round,
      marks: passMarks,
      note: changed
        ? `Pass ${round} marked ${markedInPass} pair(s).`
        : `Pass ${round} marked 0 new pairs — algorithm converged.`,
    });

    steps.push({
      stepNumber: steps.length + 1,
      title: changed ? `Pass ${round} Complete` : `Pass ${round} Converged`,
      explanation: changed
        ? `Pass ${round} marked ${markedInPass} new distinguishable pair(s). Repeating for remaining unmarked pairs.`
        : `Pass ${round} marked 0 new pairs — fixed point reached! All remaining unmarked pairs are equivalent.`,
      phase: 'pass-complete',
      currentPair: null,
      examinedSymbol: null,
      targetPair: null,
      targetPairWasMarked: false,
      justMarkedPair: null,
      equivalentPairs: [],
      mergedGroups: [],
      cells: cloneCells(cells),
    });

    round += 1;
  }

  // Group equivalent states using union-find over unmarked pairs
  const parent = new Map<string, string>(states.map((s) => [s, s]));
  const find = (x: string): string => {
    while (parent.get(x) !== x) {
      parent.set(x, parent.get(parent.get(x)!)!);
      x = parent.get(x)!;
    }
    return x;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(rb, ra);
  };

  const equivalentPairs: [string, string][] = [];
  for (const cell of cells) {
    if (!cell.marked) {
      equivalentPairs.push([cell.colState, cell.rowState]);
      union(cell.colState, cell.rowState);
    }
  }

  const groupMap = new Map<string, string[]>();
  for (const s of states) {
    const r = find(s);
    const arr = groupMap.get(r) ?? [];
    arr.push(s);
    groupMap.set(r, arr);
  }
  const rawGroups = Array.from(groupMap.values());

  const { minimizedDfa, equivalenceClasses, removedRedundantStates } =
    buildMinimizedSpecFromClasses(prep, rawGroups, 'Table Filling Method');

  const mergedGroups = equivalenceClasses.map((ec) => ec.members);

  // Step 5: Identify equivalent states
  steps.push({
    stepNumber: steps.length + 1,
    title: 'Identify Equivalent States',
    explanation:
      equivalentPairs.length > 0
        ? `Unmarked pairs: ${equivalentPairs.map(([a, b]) => `{${a}, ${b}}`).join(', ')}. Equivalence classes: ${mergedGroups.map((g) => `{${g.join(', ')}}`).join(', ')}.`
        : `No unmarked pairs remain — all ${states.length} reachable states are pairwise distinguishable (DFA is already minimal).`,
    phase: 'equivalent-pairs',
    currentPair: null,
    examinedSymbol: null,
    targetPair: null,
    targetPairWasMarked: false,
    justMarkedPair: null,
    equivalentPairs,
    mergedGroups,
    cells: cloneCells(cells),
  });

  // Step 6: Construct minimized DFA
  steps.push({
    stepNumber: steps.length + 1,
    title: 'Construct Minimized DFA',
    explanation: `Combine each equivalence class into a minimized state: ${equivalenceClasses.map((ec) => `${ec.newStateId}${ec.isInitial ? ' (Initial)' : ''}${ec.isAccepting ? ' (Accepting)' : ''}`).join(', ')}.`,
    phase: 'minimized-dfa',
    currentPair: null,
    examinedSymbol: null,
    targetPair: null,
    targetPairWasMarked: false,
    justMarkedPair: null,
    equivalentPairs,
    mergedGroups,
    cells: cloneCells(cells),
  });

  const conclusion =
    minimizedDfa.states.length < rawDfa.states.length
      ? `Table Filling Method reduced the DFA from ${rawDfa.states.length} states to ${minimizedDfa.states.length} minimal states by merging equivalent pairs (${equivalentPairs.length > 0 ? equivalentPairs.map(([a, b]) => `{${a}, ${b}}`).join(', ') : 'none'})${prep.unreachableStates.length > 0 ? ` and removing unreachable state(s) {${prep.unreachableStates.join(', ')}}` : ''}.`
      : `Table Filling Method verified that all ${minimizedDfa.states.length} states are pairwise distinguishable, so the DFA is already minimal.`;

  // Step 7: Conclusion
  steps.push({
    stepNumber: steps.length + 1,
    title: 'Minimization Conclusion',
    explanation: conclusion,
    phase: 'conclusion',
    currentPair: null,
    examinedSymbol: null,
    targetPair: null,
    targetPairWasMarked: false,
    justMarkedPair: null,
    equivalentPairs,
    mergedGroups,
    cells: cloneCells(cells),
  });

  return {
    preprocessing: prep,
    orderedStates: states,
    allUnorderedPairs,
    baseMarkedPairs,
    iterativePassLogs,
    finalCells: cloneCells(cells),
    steps,
    equivalentPairs,
    equivalenceClasses,
    removedRedundantStates,
    minimizedDfa,
    conclusion,
  };
}

/**
 * METHOD 2: STATE ELIMINATION METHOD (Display Name)
 * Implements the Partition Refinement / Equivalence Class Algorithm with progressive visual steps.
 */
export function runPartitionRefinementMinimization(
  rawDfa: AutomatonSpec
): PartitionRefinementMinimizationResult {
  const prep = preprocessDfaForMinimization(rawDfa);
  const dfa = prep.preparedDfa;
  const states = dfa.states.map((s) => s.id);
  const accSet = new Set(dfa.acceptingStates);
  const transMap = new Map<string, string>();
  for (const t of dfa.transitions) {
    transMap.set(`${t.from}|${t.symbol}`, t.to);
  }

  const findGroupIndex = (parts: string[][], stateId: string): number =>
    parts.findIndex((g) => g.includes(stateId));

  const buildTransitionRows = (
    parts: string[][],
    groupStates: string[],
    groupIdx: number
  ): PartitionTransitionRow[] =>
    groupStates.map((sId) => {
      const transitions: Record<string, { target: string; targetGroupIndex: number }> = {};
      const sigParts: number[] = [];
      for (const sym of dfa.alphabet) {
        const target = transMap.get(`${sId}|${sym}`)!;
        const targetGroupIndex = findGroupIndex(parts, target);
        transitions[sym] = { target, targetGroupIndex };
        sigParts.push(targetGroupIndex);
      }
      return {
        stateId: sId,
        groupIndex: groupIdx,
        transitions,
        signature: sigParts.join(','),
      };
    });

  const steps: PartitionRefinementStep[] = [];

  // Step 1: Display original DFA
  steps.push({
    stepNumber: 1,
    title: 'Display Original DFA & Preprocess',
    explanation:
      prep.unreachableStates.length > 0 || prep.addedDeadState
        ? `${prep.preprocessingNotes.join(' ')} Ready to partition ${states.length} reachable states {${states.join(', ')}}.`
        : `Original DFA has ${states.length} reachable states {${states.join(', ')}} with initial state ${dfa.initialState} and accepting set F = ${dfa.acceptingStates.length ? `{${dfa.acceptingStates.join(', ')}}` : '∅'}.`,
    phase: 'original-dfa',
    roundIndex: 0,
    partitions: [states],
    activeGroupIndex: null,
    comparedSymbol: null,
    movedStates: [],
    transitionRows: [],
    splitReason: null,
  });

  // Step 2: Initial partition P0 = {Final States, Non-Final States}
  const finalGroup = states.filter((s) => accSet.has(s));
  const nonFinalGroup = states.filter((s) => !accSet.has(s));
  let currentPartition: string[][] = [];
  if (finalGroup.length > 0) currentPartition.push(finalGroup);
  if (nonFinalGroup.length > 0) currentPartition.push(nonFinalGroup);

  const partitionHistory: PartitionRoundHistory[] = [
    {
      label: 'P0',
      groups: clonePartitions(currentPartition),
      explanation:
        finalGroup.length > 0 && nonFinalGroup.length > 0
          ? `Separate Final states {${finalGroup.join(', ')}} and Non-Final states {${nonFinalGroup.join(', ')}} (0-equivalence on ε).`
          : `All reachable states share the same acceptance status {${states.join(', ')}}.`,
      splitDetails: [],
      transitionRows: currentPartition.flatMap((grp, idx) =>
        buildTransitionRows(currentPartition, grp, idx)
      ),
    },
  ];

  steps.push({
    stepNumber: 2,
    title: 'Initial Partition P0 = {Final, Non-Final}',
    explanation:
      finalGroup.length > 0 && nonFinalGroup.length > 0
        ? `Separate accepting states {${finalGroup.join(', ')}} from non-accepting states {${nonFinalGroup.join(', ')}} because accepting and non-accepting states behave differently on the empty string ε.`
        : `All reachable states belong to a single acceptance category {${states.join(', ')}} (0-equivalent on ε).`,
    phase: 'initial-partition',
    roundIndex: 0,
    partitions: clonePartitions(currentPartition),
    activeGroupIndex: null,
    comparedSymbol: null,
    movedStates: [],
    transitionRows: [],
    splitReason: null,
  });

  // Step 3..: Iterative partition refinement
  let round = 1;
  let changed = true;

  while (changed) {
    changed = false;
    const nextPartition: string[][] = [];
    const roundSplitDetails: string[] = [];
    const roundTransitionRows: PartitionTransitionRow[] = [];

    for (let gIdx = 0; gIdx < currentPartition.length; gIdx++) {
      const group = currentPartition[gIdx];
      const rows = buildTransitionRows(currentPartition, group, gIdx);
      roundTransitionRows.push(...rows);

      if (group.length <= 1) {
        nextPartition.push([...group]);
        continue;
      }

      // Step A: Inspect current group and show its transitions
      steps.push({
        stepNumber: steps.length + 1,
        title: `Inspect Group G${gIdx + 1} = {${group.join(', ')}} (P${round})`,
        explanation: `Compare transitions of states in {${group.join(', ')}} across alphabet Σ = {${dfa.alphabet.join(', ')}} with respect to P${round - 1}.`,
        phase: 'inspect-group',
        roundIndex: round,
        partitions: clonePartitions(currentPartition),
        activeGroupIndex: gIdx,
        comparedSymbol: null,
        movedStates: [],
        transitionRows: rows,
        splitReason: null,
      });

      // Bucket states by full transition signature across Σ
      const buckets = new Map<string, string[]>();
      for (const row of rows) {
        const list = buckets.get(row.signature) ?? [];
        list.push(row.stateId);
        buckets.set(row.signature, list);
      }

      if (buckets.size > 1) {
        changed = true;
        // Collect every symbol in Σ that witnesses a split for complete mathematical clarity
        const witnessSymbols: string[] = [];
        for (const sym of dfa.alphabet) {
          const destGroups = new Set(rows.map((r) => r.transitions[sym].targetGroupIndex));
          if (destGroups.size > 1) {
            witnessSymbols.push(sym);
          }
        }
        const witnessSymbol = witnessSymbols[0] ?? dfa.alphabet[0];

        const splitGroups = Array.from(buckets.values());
        // States that split away from the first subgroup
        const movedStates = splitGroups.slice(1).flat();
        const symbolBreakdown = witnessSymbols
          .map(
            (sym) =>
              `on '${sym}' (${rows
                .map((r) => `${r.stateId}→G${r.transitions[sym].targetGroupIndex + 1}`)
                .join(', ')})`
          )
          .join('; ');
        const splitReason = `In P${round - 1}, ${symbolBreakdown}, splitting {${group.join(', ')}} into ${splitGroups.map((sg) => `{${sg.join(', ')}}`).join(' and ')}.`;
        roundSplitDetails.push(splitReason);

        // Build preview partition where gIdx is replaced by splitGroups
        const previewPartition = [
          ...nextPartition,
          ...splitGroups,
          ...currentPartition.slice(gIdx + 1),
        ];

        steps.push({
          stepNumber: steps.length + 1,
          title: `Split {${group.join(', ')}} on '${witnessSymbol}'`,
          explanation: splitReason,
          phase: 'split-group',
          roundIndex: round,
          partitions: clonePartitions(previewPartition),
          activeGroupIndex: nextPartition.length,
          comparedSymbol: witnessSymbol,
          movedStates,
          transitionRows: rows,
          splitReason,
        });

        for (const sg of splitGroups) nextPartition.push(sg);
      } else {
        nextPartition.push([...group]);
        roundSplitDetails.push(
          `Group {${group.join(', ')}} remains intact because all states map to identical P${round - 1} partitions.`
        );
        steps.push({
          stepNumber: steps.length + 1,
          title: `Keep {${group.join(', ')}} Intact`,
          explanation: `All states in {${group.join(', ')}} transition into the exact same P${round - 1} partitions for every symbol in Σ, so the group stays unified.`,
          phase: 'keep-group',
          roundIndex: round,
          partitions: clonePartitions(currentPartition),
          activeGroupIndex: gIdx,
          comparedSymbol: null,
          movedStates: [],
          transitionRows: rows,
          splitReason: null,
        });
      }
    }

    currentPartition = nextPartition;
    partitionHistory.push({
      label: `P${round}`,
      groups: clonePartitions(currentPartition),
      explanation: changed
        ? `P${round} = { ${currentPartition.map((g) => `{${g.join(', ')}}`).join(', ')} }`
        : `P${round} = P${round - 1} (no further splits; equivalence classes stabilized).`,
      splitDetails: roundSplitDetails,
      transitionRows: roundTransitionRows,
    });

    steps.push({
      stepNumber: steps.length + 1,
      title: changed ? `Partition P${round} Formed` : `Partition P${round} Converged (= P${round - 1})`,
      explanation: changed
        ? `P${round} = { ${currentPartition.map((g) => `{${g.join(', ')}}`).join(', ')} }. Continuing refinement.`
        : `No group split during P${round}; equivalence classes have stabilized at P${round - 1}.`,
      phase: 'round-complete',
      roundIndex: round,
      partitions: clonePartitions(currentPartition),
      activeGroupIndex: null,
      comparedSymbol: null,
      movedStates: [],
      transitionRows: [],
      splitReason: null,
    });

    round += 1;
  }

  const { minimizedDfa, equivalenceClasses, removedRedundantStates } =
    buildMinimizedSpecFromClasses(prep, currentPartition, 'State Elimination Method');

  const finalPartition = equivalenceClasses.map((ec) => ec.members);

  // Step 5: Final partition & equivalent states
  steps.push({
    stepNumber: steps.length + 1,
    title: 'Identify Equivalent State Classes',
    explanation: `Final partition: { ${finalPartition.map((g) => `{${g.join(', ')}}`).join(', ')} }. States in the same class are equivalent and merge into one state.`,
    phase: 'final-partition',
    roundIndex: round - 1,
    partitions: clonePartitions(finalPartition),
    activeGroupIndex: null,
    comparedSymbol: null,
    movedStates: [],
    transitionRows: [],
    splitReason: null,
  });

  // Step 6: Minimized DFA
  steps.push({
    stepNumber: steps.length + 1,
    title: 'Generate Minimized DFA',
    explanation: `Create ${equivalenceClasses.length} minimized states (${equivalenceClasses.map((ec) => `${ec.newStateId}${ec.isInitial ? ' [Initial]' : ''}${ec.isAccepting ? ' [Accepting]' : ''}`).join(', ')}) and remap all transitions.`,
    phase: 'minimized-dfa',
    roundIndex: round - 1,
    partitions: clonePartitions(finalPartition),
    activeGroupIndex: null,
    comparedSymbol: null,
    movedStates: [],
    transitionRows: [],
    splitReason: null,
  });

  const mergedClasses = equivalenceClasses.filter((ec) => ec.members.length > 1);
  const conclusion =
    minimizedDfa.states.length < rawDfa.states.length
      ? `Partition refinement converged to ${finalPartition.length} equivalence classes (${mergedClasses.length > 0 ? mergedClasses.map((ec) => `{${ec.members.join(', ')}}`).join(', ') : 'none merged'}), reducing the DFA from ${rawDfa.states.length} states to ${minimizedDfa.states.length} minimal states.`
      : `Partition refinement placed each of the ${minimizedDfa.states.length} reachable states into a singleton equivalence class, proving the DFA is already minimal.`;

  // Step 7: Conclusion
  steps.push({
    stepNumber: steps.length + 1,
    title: 'Minimization Conclusion',
    explanation: conclusion,
    phase: 'conclusion',
    roundIndex: round - 1,
    partitions: clonePartitions(finalPartition),
    activeGroupIndex: null,
    comparedSymbol: null,
    movedStates: [],
    transitionRows: [],
    splitReason: null,
  });

  return {
    preprocessing: prep,
    initialPartition: partitionHistory[0].groups,
    partitionHistory,
    finalPartition,
    steps,
    equivalenceClasses,
    removedRedundantStates,
    minimizedDfa,
    conclusion,
  };
}
