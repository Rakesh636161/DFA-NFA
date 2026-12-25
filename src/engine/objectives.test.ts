import test from 'node:test';
import assert from 'node:assert/strict';
import {
  automatonToStructuredDraft,
  parseAutomatonInput,
  parseStructuredAutomatonDraft,
} from './automatonInputParser';
import { validateAutomaton } from './automataValidator';
import {
  runPartitionRefinementMinimization,
  runTableFillingMinimization,
} from './dfaMinimizationEngine';
import { computeDiagramLayout } from './layoutEngine';
import { runSubsetConstructionWithSteps } from './nfaToDfaEngine';
import { simulateAutomaton } from './simulator';
import { AutomatonSpec } from './types';

function allStringsOver(alphabet: string[], maxLen: number): string[] {
  const out: string[] = [''];
  let frontier = [''];
  for (let len = 1; len <= maxLen; len++) {
    const next: string[] = [];
    for (const prefix of frontier) {
      for (const sym of alphabet) {
        const word = prefix + sym;
        next.push(word);
        out.push(word);
      }
    }
    frontier = next;
  }
  return out;
}

function assertLanguagesEqual(
  specA: AutomatonSpec,
  specB: AutomatonSpec,
  maxLen: number = 5,
  context: string = ''
) {
  assert.deepEqual(specA.alphabet, specB.alphabet, `${context} alphabet mismatch`);
  const words = allStringsOver(specA.alphabet, maxLen);
  for (const w of words) {
    const resA = simulateAutomaton(specA, w);
    const resB = simulateAutomaton(specB, w);
    assert.equal(resA.validInput, true, `${context} specA invalid on "${w}"`);
    assert.equal(resB.validInput, true, `${context} specB invalid on "${w}"`);
    assert.equal(
      resA.accepted,
      resB.accepted,
      `${context} language mismatch on "${w}": A=${resA.accepted}, B=${resB.accepted}`
    );
  }
}

test('AutomatonInputParser: parses 5-tuple, transition tables, structured drafts, round-trip drafts, and rejects invalid inputs', () => {
  const nfaFormal = parseAutomatonInput(
    `Q = {q0, q1, q2}
Σ = {0, 1}
q0 = q0
F = {q2}
δ(q0, 0) = {q0, q1}
δ(q0, 1) = {q0}
δ(q1, 1) = {q2}`,
    'NFA'
  );
  assert.equal(nfaFormal.status, 'parsed');
  if (nfaFormal.status === 'parsed') {
    assert.equal(nfaFormal.automaton.states.length, 3);
    assert.equal(nfaFormal.automaton.hasEpsilon, false);
    assert.equal(validateAutomaton(nfaFormal.automaton).valid, true);

    // Round-trip into structured draft for diagram/table correction
    const draft = automatonToStructuredDraft(nfaFormal.automaton);
    const reParsed = parseStructuredAutomatonDraft(draft, 'NFA');
    assert.equal(reParsed.status, 'parsed');
    if (reParsed.status === 'parsed') {
      assertLanguagesEqual(nfaFormal.automaton, reParsed.automaton, 4, 'DraftRoundTrip');
    }
  }

  const tableNfa = parseAutomatonInput(
    `| State | 0 | 1 | ε |
| -> q0 | {q0} | ∅ | {q1, q3} |
| *q1 | {q2} | ∅ | ∅ |
| *q2 | ∅ | {q2} | ∅ |
| q3 | ∅ | {q4} | ∅ |
| *q4 | {q4} | {q4} | ∅ |`,
    'NFA'
  );
  assert.equal(tableNfa.status, 'parsed');
  if (tableNfa.status === 'parsed') {
    assert.equal(tableNfa.automaton.hasEpsilon, true);
    assert.deepEqual(tableNfa.automaton.acceptingStates.sort(), ['q1', 'q2', 'q4']);
    assert.equal(validateAutomaton(tableNfa.automaton).valid, true);
  }

  const missingInitial = parseAutomatonInput(
    `Q = {q0, q1}
Σ = {0, 1}
F = {q1}
δ(q0, 0) = q1`,
    'DFA'
  );
  assert.equal(missingInitial.status, 'clarification');

  const nondetDfa = parseAutomatonInput(
    `Q = {q0, q1}
Σ = {0, 1}
q0 = q0
F = {q1}
δ(q0, 0) = {q0, q1}
δ(q0, 1) = q0`,
    'DFA'
  );
  assert.equal(nondetDfa.status, 'error');

  // Null/placeholder tokens must never appear as states or transition symbols
  const nullTokenTable = parseAutomatonInput(
    `| State | 0 | 1 |
| -> q0 | {q0, q1} | null |
| *q1 | undefined | q1 |`,
    'NFA'
  );
  assert.equal(nullTokenTable.status, 'parsed');
  if (nullTokenTable.status === 'parsed') {
    assert.equal(
      nullTokenTable.automaton.states.some((s) => /null|undefined/i.test(s.id)),
      false
    );
    assert.equal(
      nullTokenTable.automaton.transitions.some((t) => /null|undefined/i.test(t.to) || /null|undefined/i.test(t.symbol)),
      false
    );
    const conv = runSubsetConstructionWithSteps(nullTokenTable.automaton);
    const layout = computeDiagramLayout(conv.convertedDfa);
    assert.equal(
      Array.from(layout.nodes.keys()).some((id) => /null|undefined/i.test(id)),
      false
    );
    assert.equal(
      layout.edges.some((e) => /null|undefined/i.test(e.label)),
      false
    );
  }
});

test('Objective 1 (NFA TO DFA CONVERSION): subset notation ({q0}, {q0, q1}, ∅), without-epsilon, with-epsilon, multiple destinations, several subset states, and empty-set state', () => {
  // 1. NFA without epsilon & multiple destination states (ends with 01)
  const nfaNoEps = parseAutomatonInput(
    `Q = {q0, q1, q2}
Σ = {0, 1}
q0 = q0
F = {q2}
δ(q0, 0) = {q0, q1}
δ(q0, 1) = {q0}
δ(q1, 1) = {q2}`,
    'NFA'
  );
  assert.equal(nfaNoEps.status, 'parsed');
  if (nfaNoEps.status === 'parsed') {
    const res = runSubsetConstructionWithSteps(nfaNoEps.automaton);
    assert.equal(res.hasEpsilon, false);
    assert.equal(res.initialDfaStateId, '{q0}');
    assert.deepEqual(
      res.convertedDfa.states.map((s) => s.id),
      ['{q0}', '{q0, q1}', '{q0, q2}']
    );
    assert.deepEqual(res.convertedDfa.acceptingStates, ['{q0, q2}']);
    assert.equal(validateAutomaton(res.convertedDfa).valid, true);
    assertLanguagesEqual(nfaNoEps.automaton, res.convertedDfa, 5, 'NFA-ends-01');

    // Progressive simulation starts empty and builds {q0}, {q0, q1}, {q0, q2} progressively
    assert.equal(res.steps[0].visibleDfaStates.length, 0);
    assert.deepEqual(res.steps[2].visibleDfaStates, ['{q0}']);
    assert.equal(
      res.steps[res.steps.length - 1].visibleDfaStates.length,
      res.convertedDfa.states.length
    );

    const layout = computeDiagramLayout(res.convertedDfa);
    assert.equal(layout.nodes.size, res.convertedDfa.states.length);
    assert.ok(layout.nodeRadius > 28, 'Expected expanded circle radius for subset labels');
  }

  // 2. NFA with epsilon transitions & multiple accepting states
  const enfaMulti = parseAutomatonInput(
    `| State | 0 | 1 | ε |
| -> q0 | {q0} | ∅ | {q1, q3} |
| *q1 | {q2} | ∅ | ∅ |
| *q2 | ∅ | {q2} | ∅ |
| q3 | ∅ | {q4} | ∅ |
| *q4 | {q4} | {q4} | ∅ |`,
    'NFA'
  );
  assert.equal(enfaMulti.status, 'parsed');
  if (enfaMulti.status === 'parsed') {
    const res = runSubsetConstructionWithSteps(enfaMulti.automaton);
    assert.equal(res.hasEpsilon, true);
    assert.equal(res.initialDfaStateId, '{q0, q1, q3}');
    assert.equal(res.convertedDfa.states[0].isAccepting, true);
    assert.ok(res.convertedDfa.states.every((s) => s.id === '∅' || /^\{.+\}$/.test(s.id)));
    assertLanguagesEqual(enfaMulti.automaton, res.convertedDfa, 5, 'eNFA-multi-accept');
  }

  // 3. NFA requiring several subset states (3rd symbol from right is 1 -> 8 subset states)
  const thirdFromRight = parseAutomatonInput(
    `Q = {q0, q1, q2, q3}
Σ = {0, 1}
q0 = q0
F = {q3}
δ(q0, 0) = {q0}
δ(q0, 1) = {q0, q1}
δ(q1, 0) = {q2}
δ(q1, 1) = {q2}
δ(q2, 0) = {q3}
δ(q2, 1) = {q3}`,
    'NFA'
  );
  assert.equal(thirdFromRight.status, 'parsed');
  if (thirdFromRight.status === 'parsed') {
    const res = runSubsetConstructionWithSteps(thirdFromRight.automaton);
    assert.equal(res.convertedDfa.states.length, 8);
    assert.ok(res.convertedDfa.states.some((s) => s.id === '{q0, q1, q2, q3}'));
    assertLanguagesEqual(thirdFromRight.automaton, res.convertedDfa, 5, 'NFA-3rd-from-right');
  }

  // 4. NFA requiring an empty-set (∅) dead state
  const emptySetNfa = parseAutomatonInput(
    `Q = {q0, q1, q2}
Σ = {a, b}
q0 = q0
F = {q2}
δ(q0, a) = {q0, q1}
δ(q1, b) = {q2}`,
    'NFA'
  );
  assert.equal(emptySetNfa.status, 'parsed');
  if (emptySetNfa.status === 'parsed') {
    const res = runSubsetConstructionWithSteps(emptySetNfa.automaton);
    assert.equal(res.hasDeadState, true);
    const deadRow = res.stateMappings.find((r) => r.isDeadState);
    assert.ok(deadRow, 'Expected an empty-set dead state row');
    assert.deepEqual(deadRow.nfaSubset, []);
    assert.equal(deadRow.isAccepting, false);
    assert.equal(deadRow.dfaStateId, '∅');
    assert.equal(validateAutomaton(res.convertedDfa).valid, true);
    assertLanguagesEqual(emptySetNfa.automaton, res.convertedDfa, 5, 'NFA-empty-set');
  }
});

test('Objective 2 (DFA MINIMIZATION): unreachable states, equivalent states, multiple table-filling passes, multiple partition refinements, partial DFAs, and already minimal DFAs', () => {
  // 1. Classic 6-state DFA -> 3-state minimal DFA with combined equivalence class labels
  const classic6 = parseAutomatonInput(
    `Q = {q0, q1, q2, q3, q4, q5}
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
    'DFA'
  );
  assert.equal(classic6.status, 'parsed');
  if (classic6.status === 'parsed') {
    const tf = runTableFillingMinimization(classic6.automaton);
    const pr = runPartitionRefinementMinimization(classic6.automaton);
    assert.equal(tf.minimizedDfa.states.length, 3);
    assert.equal(pr.minimizedDfa.states.length, 3);
    assert.deepEqual(
      tf.minimizedDfa.states.map((s) => s.id),
      ['{q0, q1}', '{q2, q3, q4}', '{q5}']
    );
    assert.deepEqual(
      pr.minimizedDfa.states.map((s) => s.id),
      ['{q0, q1}', '{q2, q3, q4}', '{q5}']
    );
    assert.equal(tf.minimizedDfa.initialState, '{q0, q1}');
    assert.equal(pr.minimizedDfa.initialState, '{q0, q1}');
    assert.deepEqual(tf.minimizedDfa.acceptingStates, ['{q2, q3, q4}']);
    assert.ok(tf.allUnorderedPairs.length === 15);
    assert.ok(tf.baseMarkedPairs.length > 0);
    assertLanguagesEqual(classic6.automaton, tf.minimizedDfa, 6, 'Classic6-TF');
    assertLanguagesEqual(classic6.automaton, pr.minimizedDfa, 6, 'Classic6-PR');
    assertLanguagesEqual(tf.minimizedDfa, pr.minimizedDfa, 6, 'Classic6-TF-vs-PR');

    // Diagram layout & transition table synchronization
    const layout = computeDiagramLayout(tf.minimizedDfa);
    assert.equal(layout.nodes.size, 3);
    assert.equal(layout.nodes.get('{q0, q1}')?.layer, 0);
  }

  // 2. DFA with unreachable states
  const unreachableDfa = parseAutomatonInput(
    `| State | 0 | 1 |
| -> q0 | q1 | q0 |
| q1 | q1 | q2 |
| *q2 | q1 | q0 |
| q3 | q4 | q3 |
| *q4 | q4 | q3 |`,
    'DFA'
  );
  assert.equal(unreachableDfa.status, 'parsed');
  if (unreachableDfa.status === 'parsed') {
    const tf = runTableFillingMinimization(unreachableDfa.automaton);
    const pr = runPartitionRefinementMinimization(unreachableDfa.automaton);
    assert.deepEqual(tf.preprocessing.unreachableStates, ['q3', 'q4']);
    assert.deepEqual(pr.preprocessing.unreachableStates, ['q3', 'q4']);
    assert.equal(tf.minimizedDfa.states.length, 3);
    assert.equal(pr.minimizedDfa.states.length, 3);
    assertLanguagesEqual(tf.minimizedDfa, pr.minimizedDfa, 6, 'Unreachable-TF-vs-PR');
  }

  // 3. DFA requiring MULTIPLE table-filling iterations AND MULTIPLE partition refinements
  const multiIterDfa = parseAutomatonInput(
    `Q = {A, B, C, D, E}
Σ = {0, 1}
q0 = A
F = {E}
δ(A, 0) = B
δ(A, 1) = A
δ(B, 0) = C
δ(B, 1) = A
δ(C, 0) = D
δ(C, 1) = A
δ(D, 0) = E
δ(D, 1) = A
δ(E, 0) = E
δ(E, 1) = E`,
    'DFA'
  );
  assert.equal(multiIterDfa.status, 'parsed');
  if (multiIterDfa.status === 'parsed') {
    const tf = runTableFillingMinimization(multiIterDfa.automaton);
    const pr = runPartitionRefinementMinimization(multiIterDfa.automaton);
    // Needs Pass 1 (D), Pass 2 (C), Pass 3 (B), Pass 4 (A) or reverse order (>= 2 iterative passes with marks)
    const passesWithMarks = tf.iterativePassLogs.filter((p) => p.marks.length > 0);
    assert.ok(
      passesWithMarks.length >= 2,
      `Expected >=2 table-filling passes with marks, got ${passesWithMarks.length}`
    );
    assert.ok(
      pr.partitionHistory.length >= 4,
      `Expected >=4 partition refinement levels, got ${pr.partitionHistory.length}`
    );
    assert.equal(tf.minimizedDfa.states.length, 5);
    assert.equal(pr.minimizedDfa.states.length, 5);
    assertLanguagesEqual(multiIterDfa.automaton, tf.minimizedDfa, 6, 'MultiIter-TF');
    assertLanguagesEqual(multiIterDfa.automaton, pr.minimizedDfa, 6, 'MultiIter-PR');
  }

  // 4. Already minimal DFA (binary divisible by 3)
  const div3 = parseAutomatonInput(
    'Construct a DFA for binary strings divisible by 3.',
    'DFA'
  );
  assert.equal(div3.status, 'parsed');
  if (div3.status === 'parsed') {
    const tf = runTableFillingMinimization(div3.automaton);
    const pr = runPartitionRefinementMinimization(div3.automaton);
    assert.equal(tf.minimizedDfa.states.length, 3);
    assert.equal(pr.minimizedDfa.states.length, 3);
    assertLanguagesEqual(div3.automaton, tf.minimizedDfa, 6, 'Div3-TF');
    assertLanguagesEqual(div3.automaton, pr.minimizedDfa, 6, 'Div3-PR');
  }

  // 5. Non-q0 initial state (initial = q2, with q0 unreachable or merged, and q2/q3 equivalent)
  const nonQ0Start = parseAutomatonInput(
    `Q = {q0, q1, q2, q3, q4}
Σ = {0, 1}
Initial state: q2
F = {q4}
δ(q2, 0) = q3
δ(q2, 1) = q4
δ(q3, 0) = q2
δ(q3, 1) = q4
δ(q4, 0) = q4
δ(q4, 1) = q4
δ(q0, 0) = q1
δ(q0, 1) = q0
δ(q1, 0) = q1
δ(q1, 1) = q0`,
    'DFA'
  );
  assert.equal(nonQ0Start.status, 'parsed');
  if (nonQ0Start.status === 'parsed') {
    assert.equal(nonQ0Start.automaton.initialState, 'q2');
    const tf = runTableFillingMinimization(nonQ0Start.automaton);
    const pr = runPartitionRefinementMinimization(nonQ0Start.automaton);
    assert.deepEqual(tf.preprocessing.unreachableStates, ['q0', 'q1']);
    assert.equal(tf.minimizedDfa.initialState, '{q2, q3}');
    assert.equal(pr.minimizedDfa.initialState, '{q2, q3}');
    assert.deepEqual(tf.minimizedDfa.acceptingStates, ['{q4}']);
    assert.equal(tf.minimizedDfa.states.length, 2);
    assert.equal(pr.minimizedDfa.states.length, 2);
    assertLanguagesEqual(nonQ0Start.automaton, tf.minimizedDfa, 6, 'NonQ0Start-TF');
    assertLanguagesEqual(nonQ0Start.automaton, pr.minimizedDfa, 6, 'NonQ0Start-PR');
    const layout = computeDiagramLayout(tf.minimizedDfa);
    assert.equal(layout.nodes.get('{q2, q3}')?.layer, 0);
  }

  // 6. Non-q0 initial state (q3) via transition table metadata on single line + self-loops + 2 equivalent states
  const q3TableStart = parseAutomatonInput(
    `Initial: q3, Final: {q1, q4}
| State | 0 | 1 |
| q1 | q1 | q2 |
| q2 | q1 | q4 |
| q3 | q2 | q4 |
| q4 | q4 | q1 |`,
    'DFA'
  );
  assert.equal(q3TableStart.status, 'parsed');
  if (q3TableStart.status === 'parsed') {
    assert.equal(q3TableStart.automaton.initialState, 'q3');
    const tf = runTableFillingMinimization(q3TableStart.automaton);
    const pr = runPartitionRefinementMinimization(q3TableStart.automaton);
    assert.equal(tf.minimizedDfa.initialState, '{q3}');
    assert.equal(pr.minimizedDfa.initialState, '{q3}');
    assertLanguagesEqual(q3TableStart.automaton, tf.minimizedDfa, 6, 'Q3Start-TF');
    assertLanguagesEqual(q3TableStart.automaton, pr.minimizedDfa, 6, 'Q3Start-PR');
  }

  // 7. Two equivalent reachable states (q1, q2) + self-loops + multiple accepting states
  const twoEquiv = parseAutomatonInput(
    `Q = {q0, q1, q2, q3}
Σ = {0, 1}
q0 = q0
F = {q1, q2}
δ(q0, 0) = q1
δ(q0, 1) = q2
δ(q1, 0) = q1
δ(q1, 1) = q3
δ(q2, 0) = q2
δ(q2, 1) = q3
δ(q3, 0) = q3
δ(q3, 1) = q3`,
    'DFA'
  );
  assert.equal(twoEquiv.status, 'parsed');
  if (twoEquiv.status === 'parsed') {
    const tf = runTableFillingMinimization(twoEquiv.automaton);
    const pr = runPartitionRefinementMinimization(twoEquiv.automaton);
    assert.equal(tf.minimizedDfa.states.length, 3);
    assert.equal(pr.minimizedDfa.states.length, 3);
    assert.ok(tf.minimizedDfa.states.some((s) => s.id === '{q1, q2}'));
    assert.ok(pr.minimizedDfa.states.some((s) => s.id === '{q1, q2}'));
    assertLanguagesEqual(twoEquiv.automaton, tf.minimizedDfa, 6, 'TwoEquiv-TF');
    assertLanguagesEqual(twoEquiv.automaton, pr.minimizedDfa, 6, 'TwoEquiv-PR');
  }

  // 8. Missing initial state in structured builder must never silently pick q0
  const missingInitialStructured = parseStructuredAutomatonDraft(
    {
      states: ['q1', 'q2'],
      alphabet: ['0', '1'],
      initialState: '',
      acceptingStates: ['q2'],
      transitions: [
        { from: 'q1', symbol: '0', to: 'q2' },
        { from: 'q1', symbol: '1', to: 'q1' },
        { from: 'q2', symbol: '0', to: 'q2' },
        { from: 'q2', symbol: '1', to: 'q1' },
      ],
    },
    'DFA'
  );
  assert.equal(missingInitialStructured.status, 'clarification');
});
