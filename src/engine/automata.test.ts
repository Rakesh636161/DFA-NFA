import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAutomaton } from './automataValidator';
import { simulateAutomaton } from './simulator';
import {
  buildContainsDFA,
  buildContainsNFA,
  buildCountModDFA,
  buildDivisibleByDFA,
  buildEndsWithDFA,
  buildEndsWithUnionNFA,
  buildEvenOddBothDFA,
  buildNotContainsDFA,
  buildStartsWithDFA,
  tryParseAndSolveDeterministic,
} from './deterministicConstructors';
import {
  buildConcatNFA,
  buildKleeneStarNFA,
  buildModularLengthDFA,
  buildProductDFA,
  buildRegexNFA,
  buildUnionNFA,
  convertNFAToDFA,
} from './automataAlgebra';
import { solveAutomatonLocally } from './localSolver';
import { generateConstructionSequence } from './constructionSteps';
import { computeDiagramLayout } from './layoutEngine';
import { TOC_EXAMPLES } from './examplesData';
import { AutomatonSpec, EPSILON } from './types';

function allBinaryStringsUpTo(maxLen: number): string[] {
  const out: string[] = [''];
  for (let len = 1; len <= maxLen; len++) {
    const count = 1 << len;
    for (let mask = 0; mask < count; mask++) {
      out.push(mask.toString(2).padStart(len, '0'));
    }
  }
  return out;
}

test('All curated TOC examples pass formal validation and sample string verification', () => {
  for (const example of TOC_EXAMPLES) {
    const val = validateAutomaton(example.automaton);
    assert.equal(
      val.valid,
      true,
      `Example ${example.id} failed validation: ${val.errors.join('; ')}`
    );

    for (const sample of example.automaton.sampleStrings) {
      const sim = simulateAutomaton(example.automaton, sample.input);
      assert.equal(sim.validInput, true, `Sample "${sample.input}" invalid on ${example.id}`);
      assert.equal(
        sim.accepted,
        sample.expected,
        `Example ${example.id} failed on "${sample.input}": expected ${sample.expected}, got ${sim.accepted}`
      );
    }

    const layout = computeDiagramLayout(example.automaton);
    assert.equal(layout.nodes.size, example.automaton.states.length);
    assert.ok(layout.edges.length > 0);
  }
});

test('All 8 required modular length DFA problems parse, validate, and match mathematical truth tables', () => {
  const cases: { prompt: string; oracle: (w: string) => boolean; expectedStates?: number }[] = [
    {
      prompt: 'Construct a DFA over Σ = {0,1} where |w| mod 3 = 0.',
      oracle: (w) => w.length % 3 === 0,
      expectedStates: 3,
    },
    {
      prompt: 'Construct a DFA where |w| mod 2 = 1.',
      oracle: (w) => w.length % 2 === 1,
      expectedStates: 2,
    },
    {
      prompt: 'Construct a DFA where |w| mod 4 = 2.',
      oracle: (w) => w.length % 4 === 2,
      expectedStates: 4,
    },
    {
      prompt: 'Construct a DFA where |w| mod 3 ≥ |w| mod 2.',
      oracle: (w) => w.length % 3 >= w.length % 2,
      expectedStates: 6,
    },
    {
      prompt: 'Construct a DFA where |w| mod 5 = 2 and |w| mod 3 = 1.',
      oracle: (w) => w.length % 5 === 2 && w.length % 3 === 1,
      expectedStates: 15,
    },
    {
      prompt: 'Construct a DFA where the length of the string is divisible by 2 but not divisible by 3.',
      oracle: (w) => w.length % 2 === 0 && w.length % 3 !== 0,
      expectedStates: 6,
    },
    {
      prompt: 'Construct a DFA where |w| mod 4 is greater than 1.',
      oracle: (w) => w.length % 4 > 1,
      expectedStates: 4,
    },
    {
      prompt: 'Construct a DFA where the length of the string is even and the string ends with 01.',
      oracle: (w) => w.length % 2 === 0 && w.endsWith('01'),
    },
  ];

  // Test across binary strings up to length 6 AND lengths 0..17
  const sampleWords = allBinaryStringsUpTo(5);
  for (let len = 6; len <= 17; len++) {
    sampleWords.push('0'.repeat(len));
    if (len >= 2) sampleWords.push('1'.repeat(len - 2) + '01');
  }

  for (const c of cases) {
    const out = tryParseAndSolveDeterministic(c.prompt, 'DFA');
    assert.ok(out && out.status === 'solved', `Failed to solve: ${c.prompt}`);
    const val = validateAutomaton(out.automaton);
    assert.equal(val.valid, true, `Validation errors for "${c.prompt}": ${val.errors.join('; ')}`);
    if (c.expectedStates !== undefined) {
      assert.equal(out.automaton.states.length, c.expectedStates, `State count mismatch for ${c.prompt}`);
    }
    for (const w of sampleWords) {
      const sim = simulateAutomaton(out.automaton, w);
      assert.equal(
        sim.accepted,
        c.oracle(w),
        `Oracle mismatch on '${w}' (len=${w.length}) for "${c.prompt}": got ${sim.accepted}, expected ${c.oracle(w)}`
      );
    }
  }
});

test('Remainder truth table for |w| mod 3 >= |w| mod 2 matches exact LCM(3,2)=6 derivation', () => {
  const out = tryParseAndSolveDeterministic('Construct a DFA where |w| mod 3 >= |w| mod 2.', 'DFA');
  assert.ok(out && out.status === 'solved');
  const dfa = out.automaton;
  assert.ok(dfa.remainderDerivation);
  assert.equal(dfa.remainderDerivation.lcm, 6);
  assert.equal(dfa.remainderDerivation.rows.length, 6);
  // 0>=0 (A), 1>=1 (A), 2>=0 (A), 0>=1 (R), 1>=0 (A), 2>=1 (A)
  assert.deepEqual(
    dfa.remainderDerivation.rows.map((r) => r.accepted),
    [true, true, true, false, true, true]
  );
  assert.deepEqual(dfa.acceptingStates, ['q0', 'q1', 'q2', 'q4', 'q5']);

  // Also test layout wraps cleanly even for LCM=15
  const mod15 = buildModularLengthDFA(['0', '1'], {
    kind: 'and',
    left: { kind: 'modConst', modulus: 5, op: '=', value: 2 },
    right: { kind: 'modConst', modulus: 3, op: '=', value: 1 },
  });
  const layout15 = computeDiagramLayout(mod15);
  assert.equal(layout15.nodes.size, 15);
  assert.ok(layout15.width <= 1200, 'Multi-row serpentine layout keeps width compact');
});

test('Combined DFA conditions (product automata & minimization) match mathematical oracles', () => {
  const combinedCases: { prompt: string; oracle: (w: string) => boolean }[] = [
    {
      prompt: 'Construct a DFA for strings with even numbers of zeros and odd numbers of ones.',
      oracle: (w) =>
        (w.split('').filter((c) => c === '0').length % 2 === 0) &&
        (w.split('').filter((c) => c === '1').length % 2 === 1),
    },
    {
      prompt: 'Construct a DFA for strings ending in 01 and having an even length.',
      oracle: (w) => w.endsWith('01') && w.length % 2 === 0,
    },
    {
      prompt: 'Construct a DFA for strings containing 101 and having length divisible by 3.',
      oracle: (w) => w.includes('101') && w.length % 3 === 0,
    },
    {
      prompt: 'Construct a DFA for strings starting with 1 and containing an even number of zeros.',
      oracle: (w) => w.startsWith('1') && w.split('').filter((c) => c === '0').length % 2 === 0,
    },
    {
      prompt: 'Construct a DFA for strings with length divisible by 2 but not 3.',
      oracle: (w) => w.length % 2 === 0 && w.length % 3 !== 0,
    },
    {
      prompt: 'Construct a DFA where |w| > 2.',
      oracle: (w) => w.length > 2,
    },
    {
      prompt: 'Construct a DFA where |w| <= 3.',
      oracle: (w) => w.length <= 3,
    },
    {
      prompt: 'Construct a DFA where n_0(w) mod 2 = n_1(w) mod 2.',
      oracle: (w) =>
        w.split('').filter((c) => c === '0').length % 2 ===
        w.split('').filter((c) => c === '1').length % 2,
    },
  ];

  const words = allBinaryStringsUpTo(6);
  for (const c of combinedCases) {
    const out = tryParseAndSolveDeterministic(c.prompt, 'DFA');
    assert.ok(out && out.status === 'solved', `Failed to parse: ${c.prompt}`);
    assert.equal(validateAutomaton(out.automaton).valid, true);
    for (const w of words) {
      assert.equal(
        simulateAutomaton(out.automaton, w).accepted,
        c.oracle(w),
        `Mismatch on '${w}' for "${c.prompt}"`
      );
    }
  }
});

test('Advanced NFA union, concatenation, Kleene star, and regex engine work with epsilon closures', () => {
  const words = allBinaryStringsUpTo(5);

  // Union NFA
  const nfaEnds00Or11 = buildEndsWithUnionNFA(['0', '1'], ['00', '11'], true);
  assert.equal(validateAutomaton(nfaEnds00Or11).valid, true);
  for (const w of words) {
    assert.equal(
      simulateAutomaton(nfaEnds00Or11, w).accepted,
      w.endsWith('00') || w.endsWith('11')
    );
  }

  // Regex Thompson NFA: (0|1)*101
  const regexNfa = buildRegexNFA('(0|1)*101', ['0', '1']);
  assert.ok(regexNfa);
  assert.equal(validateAutomaton(regexNfa).valid, true);
  assert.equal(regexNfa.hasEpsilon, true);
  for (const w of words) {
    assert.equal(
      simulateAutomaton(regexNfa, w).accepted,
      w.endsWith('101'),
      `Regex (0|1)*101 failed on '${w}'`
    );
  }

  // Kleene star (01)*
  const starPrompt = tryParseAndSolveDeterministic('Construct an NFA matching (01)*', 'NFA');
  assert.ok(starPrompt && starPrompt.status === 'solved');
  assert.equal(validateAutomaton(starPrompt.automaton).valid, true);
  for (const w of words) {
    assert.equal(
      simulateAutomaton(starPrompt.automaton, w).accepted,
      /^(01)*$/.test(w),
      `Kleene star (01)* failed on '${w}'`
    );
  }

  // Concatenation NFA: starts with 0 followed by contains 11
  const concat = buildConcatNFA(
    buildContainsNFA(['0', '1'], '00'),
    buildContainsNFA(['0', '1'], '11')
  );
  assert.equal(validateAutomaton(concat).valid, true);
  for (const w of words) {
    assert.equal(
      simulateAutomaton(concat, w).accepted,
      /00.*11/.test(w),
      `Concatenation 00 · 11 failed on '${w}'`
    );
  }

  // Union combinator
  const uNfa = buildUnionNFA(
    buildContainsNFA(['0', '1'], '00'),
    buildContainsNFA(['0', '1'], '11')
  );
  assert.equal(validateAutomaton(uNfa).valid, true);
  for (const w of words) {
    assert.equal(simulateAutomaton(uNfa, w).accepted, w.includes('00') || w.includes('11'));
  }

  // Kleene star combinator
  const starComb = buildKleeneStarNFA(buildEndsWithDFA(['0', '1'], '01'), false);
  assert.equal(validateAutomaton(starComb).valid, true);
  assert.equal(simulateAutomaton(starComb, '').accepted, true);
  assert.equal(simulateAutomaton(starComb, '0101').accepted, true);
});

test('NFA epsilon-cycle does not infinite loop', () => {
  const cyclicNfa: AutomatonSpec = {
    id: 'eps-cycle',
    title: 'Epsilon cycle test',
    type: 'NFA',
    alphabet: ['a'],
    hasEpsilon: true,
    states: [
      { id: 'q0', label: 'q0', isInitial: true, isAccepting: false, meaning: 'start' },
      { id: 'q1', label: 'q1', isInitial: false, isAccepting: true, meaning: 'accept' },
    ],
    initialState: 'q0',
    acceptingStates: ['q1'],
    transitions: [
      { from: 'q0', symbol: EPSILON, to: 'q1', reason: 'eps to q1' },
      { from: 'q1', symbol: EPSILON, to: 'q0', reason: 'eps back to q0' },
      { from: 'q1', symbol: 'a', to: 'q1', reason: 'loop a' },
    ],
    problemStatement: 'test',
    understanding: 'test',
    requiredCondition: 'test',
    acceptingCondition: 'test',
    conclusion: 'test',
    sampleStrings: [],
  };

  assert.equal(validateAutomaton(cyclicNfa).valid, true);
  const sim = simulateAutomaton(cyclicNfa, 'a');
  assert.equal(sim.accepted, true);
  assert.deepEqual(sim.finalStates, ['q0', 'q1']);
});

test('Progressive construction sequence starts at initial state only and monotonically builds full automaton', () => {
  const dfa = buildEndsWithDFA(['0', '1'], '01');
  const steps = generateConstructionSequence(dfa);

  assert.equal(steps.length, 1 + dfa.transitions.length);
  assert.deepEqual(steps[0].visibleStates, ['q0']);
  assert.equal(steps[0].visibleTransitions.length, 0);

  for (let i = 1; i < steps.length; i++) {
    for (const prevState of steps[i - 1].visibleStates) {
      assert.ok(steps[i].visibleStates.includes(prevState));
    }
    assert.ok(steps[i].visibleTransitions.length >= steps[i - 1].visibleTransitions.length);
  }

  const last = steps[steps.length - 1];
  assert.equal(last.visibleStates.length, dfa.states.length);
  assert.equal(last.visibleTransitions.length, dfa.transitions.length);

  const step1Layout = computeDiagramLayout(
    dfa,
    steps[0].visibleStates,
    steps[0].visibleTransitions
  );
  assert.equal(step1Layout.nodes.size, 1);
  assert.equal(step1Layout.edges.length, 0);
});

test('Hopcroft minimization shrinks redundant product DFAs accurately', () => {
  const startsWith1 = buildStartsWithDFA(['0', '1'], '1');
  const evenZeros = buildCountModDFA(['0', '1'], '0', 2, 0);
  const prod = buildProductDFA(startsWith1, evenZeros, 'AND');
  assert.equal(validateAutomaton(prod).valid, true);
  assert.ok(prod.productDerivation?.wasMinimized);
  assert.equal(prod.productDerivation?.originalStateCount, 5);
  assert.equal(prod.states.length, 4);
  for (const w of allBinaryStringsUpTo(5)) {
    const zeroCount = w.split('').filter((c) => c === '0').length;
    assert.equal(
      simulateAutomaton(prod, w).accepted,
      w.startsWith('1') && zeroCount % 2 === 0
    );
  }
});

test('Simple beginner DFAs, divisibility, and non-regular language detection', () => {
  const dfaDiv3 = buildDivisibleByDFA(3, ['0', '1']);
  for (let n = 0; n < 32; n++) {
    assert.equal(simulateAutomaton(dfaDiv3, n.toString(2)).accepted, n % 3 === 0);
  }

  const mod3a = buildCountModDFA(['a', 'b'], 'a', 3, 0);
  assert.equal(simulateAutomaton(mod3a, 'babaab').accepted, true);
  assert.equal(simulateAutomaton(mod3a, 'baab').accepted, false);

  const parity = buildEvenOddBothDFA(['0', '1'], '0', true, '1', false);
  assert.equal(simulateAutomaton(parity, '001').accepted, true);
  assert.equal(simulateAutomaton(parity, '01').accepted, false);

  const notContains = buildNotContainsDFA(['0', '1'], '00');
  assert.equal(simulateAutomaton(notContains, '10101').accepted, true);
  assert.equal(simulateAutomaton(notContains, '1001').accepted, false);

  const nonRegular = tryParseAndSolveDeterministic(
    'Construct a DFA that accepts strings with equal number of 0s and 1s.'
  );
  assert.ok(nonRegular && nonRegular.status === 'error');
  assert.equal(nonRegular.errorCategory, 'math_input');

  const primeLen = tryParseAndSolveDeterministic(
    'Construct a DFA where the length is a prime number.'
  );
  assert.ok(primeLen && primeLen.status === 'error');
  assert.equal(primeLen.errorCategory, 'math_input');
});

test('Natural language equivalence (Q1-Q4) and Section 4 Σ={a,b} modular inequality test case (lengths 0..14)', () => {
  const equivalentPrompts = [
    'Construct a DFA over Σ = {a,b} that accepts all strings whose length modulo 3 is greater than their length modulo 2.',
    'Construct a DFA over Σ = {a,b} where the length of the string modulo 3 is greater than the length of the string modulo 2.',
    'Construct a DFA over Σ = {a,b} such that the remainder obtained by dividing the length of the string by 3 is greater than the remainder obtained by dividing it by 2.',
    'Design a finite automaton over Σ = {a,b} that accepts strings whose length satisfies the condition that its remainder modulo 3 exceeds its remainder modulo 2.',
    'L = {w ∈ {a,b}* : |w| mod 3 > |w| mod 2}.',
    'Construct a DFA over Σ = {a,b} where len(w) % 3 > length(w) % 2.',
  ];

  // Generate test strings over {a,b} of lengths 0..14 (all short strings + mixed strings up to length 14)
  const testWords: string[] = [''];
  for (let len = 1; len <= 5; len++) {
    for (let mask = 0; mask < 1 << len; mask++) {
      testWords.push(
        mask
          .toString(2)
          .padStart(len, '0')
          .replace(/0/g, 'a')
          .replace(/1/g, 'b')
      );
    }
  }
  for (let len = 6; len <= 14; len++) {
    testWords.push('a'.repeat(len));
    testWords.push('b'.repeat(len));
    testWords.push(Array.from({ length: len }, (_, i) => (i % 2 === 0 ? 'a' : 'b')).join(''));
    testWords.push(Array.from({ length: len }, (_, i) => (i % 3 === 0 ? 'b' : 'a')).join(''));
  }

  for (const prompt of equivalentPrompts) {
    const res = tryParseAndSolveDeterministic(prompt, 'DFA');
    assert.ok(res && res.status === 'solved', `Failed to solve NL variant: ${prompt}`);
    const dfa = res.automaton;
    assert.deepEqual(dfa.alphabet, ['a', 'b'], `Alphabet mismatch for: ${prompt}`);
    assert.equal(dfa.states.length, 6, `Expected 6 states for: ${prompt}`);
    assert.deepEqual(dfa.acceptingStates, ['q2', 'q4', 'q5']);
    assert.ok(dfa.problemInterpretation, 'Missing problemInterpretation metadata');
    assert.equal(dfa.problemInterpretation.automatonType, 'DFA');
    assert.deepEqual(dfa.problemInterpretation.alphabet, ['a', 'b']);

    const val = validateAutomaton(dfa);
    assert.equal(val.valid, true, `Validator errors: ${val.errors.join('; ')}`);

    for (const w of testWords) {
      const expected = (w.length % 3) > (w.length % 2);
      const sim = simulateAutomaton(dfa, w);
      assert.equal(sim.validInput, true);
      assert.equal(
        sim.accepted,
        expected,
        `Mismatch on '${w}' (len=${w.length}) for "${prompt}": got ${sim.accepted}, expected ${expected}`
      );
    }
  }
});

test('Examples 5A-5H and boolean mathematical operators (∧, ∨, ¬) solve deterministically', () => {
  const examples: { prompt: string; alphabet: string[]; oracle: (w: string) => boolean }[] = [
    {
      prompt: 'Construct a DFA where the length of the string is divisible by 3.',
      alphabet: ['0', '1'],
      oracle: (w) => w.length % 3 === 0,
    },
    {
      prompt: 'Construct a DFA where the length is odd but not divisible by 3.',
      alphabet: ['0', '1'],
      oracle: (w) => w.length % 2 === 1 && w.length % 3 !== 0,
    },
    {
      prompt: 'Construct a DFA where the length modulo 5 is greater than 2.',
      alphabet: ['0', '1'],
      oracle: (w) => w.length % 5 > 2,
    },
    {
      prompt: 'Construct a DFA where the remainder of dividing the length by 4 is 2.',
      alphabet: ['0', '1'],
      oracle: (w) => w.length % 4 === 2,
    },
    {
      prompt: 'Construct a DFA where |w| mod 3 ≤ |w| mod 2.',
      alphabet: ['0', '1'],
      oracle: (w) => w.length % 3 <= w.length % 2,
    },
    {
      prompt: 'Construct a DFA where the length is divisible by 2 and it ends with 01.',
      alphabet: ['0', '1'],
      oracle: (w) => w.length % 2 === 0 && w.endsWith('01'),
    },
    {
      prompt: 'Construct a DFA with an even number of 0s and an odd number of 1s.',
      alphabet: ['0', '1'],
      oracle: (w) =>
        w.split('').filter((c) => c === '0').length % 2 === 0 &&
        w.split('').filter((c) => c === '1').length % 2 === 1,
    },
    {
      prompt: 'Construct a DFA over Σ = {0,1} that accepts strings containing 101 and having a length divisible by 3.',
      alphabet: ['0', '1'],
      oracle: (w) => w.includes('101') && w.length % 3 === 0,
    },
    {
      prompt: 'L = {w ∈ {0,1}* : ¬(|w| mod 3 = 0) ∧ (|w| mod 2 = 1)}.',
      alphabet: ['0', '1'],
      oracle: (w) => w.length % 3 !== 0 && w.length % 2 === 1,
    },
    {
      prompt: 'Construct a DFA where (|w| mod 3 = 0) ∨ (|w| mod 2 = 0).',
      alphabet: ['0', '1'],
      oracle: (w) => w.length % 3 === 0 || w.length % 2 === 0,
    },
  ];

  const words = allBinaryStringsUpTo(6);
  for (const ex of examples) {
    const out = tryParseAndSolveDeterministic(ex.prompt, 'DFA');
    assert.ok(out && out.status === 'solved', `Failed to solve: ${ex.prompt}`);
    assert.equal(validateAutomaton(out.automaton).valid, true);
    for (const w of words) {
      assert.equal(
        simulateAutomaton(out.automaton, w).accepted,
        ex.oracle(w),
        `Mismatch on '${w}' for "${ex.prompt}"`
      );
    }
  }
});

test('Error categorization separates mathematical input errors from ambiguous questions', () => {
  const invalidMod = tryParseAndSolveDeterministic('Construct a DFA where |w| mod 1 = 0.');
  assert.ok(invalidMod && invalidMod.status === 'error');
  assert.equal(invalidMod.errorCategory, 'math_input');

  const outOfRangeRem = tryParseAndSolveDeterministic('Construct a DFA where |w| mod 3 = 5.');
  assert.ok(outOfRangeRem && outOfRangeRem.status === 'error');
  assert.equal(outOfRangeRem.errorCategory, 'math_input');

  const mismatchAlphabet = tryParseAndSolveDeterministic(
    'Construct a DFA over Σ = {a,b} that accepts strings ending with 01.'
  );
  assert.ok(mismatchAlphabet && mismatchAlphabet.status === 'error');
  assert.equal(mismatchAlphabet.errorCategory, 'math_input');

  const unbalanced = tryParseAndSolveDeterministic('Construct a DFA where (|w| mod 3 = 0.');
  assert.ok(unbalanced && unbalanced.status === 'error');
  assert.equal(unbalanced.errorCategory, 'math_input');

  const ambiguousVague = tryParseAndSolveDeterministic('Construct a DFA.');
  assert.ok(ambiguousVague && ambiguousVague.status === 'clarification');
  assert.equal(ambiguousVague.errorCategory, 'ambiguous');

  const ambiguousDiv = tryParseAndSolveDeterministic(
    'Construct a DFA over Σ = {a,b} that accepts strings divisible by 3.'
  );
  assert.ok(ambiguousDiv && ambiguousDiv.status === 'clarification');
  assert.equal(ambiguousDiv.errorCategory, 'ambiguous');
});

test('All 6 required prompts and natural-language / set-builder divisibility variations solve accurately', () => {
  // 1. Reported bug & all equivalent binary divisibility by 3 phrasings
  const div3Variants = [
    'Construct a DFA for L = {w | w ∈ {0,1}* and w is a binary string divisible by 3}.',
    'Construct a DFA for L = {w ∈ {0,1}* : w is divisible by 3}.',
    'Construct a DFA for binary strings divisible by 3.',
    'Construct a DFA for binary numbers divisible by 3.',
    'Design a DFA that accepts all binary strings whose numerical value is divisible by 3.',
    'Construct an automaton for strings representing multiples of 3 in binary.',
    'Build a DFA where the binary number is divisible by 3.',
  ];

  for (const prompt of div3Variants) {
    const res = tryParseAndSolveDeterministic(prompt, 'DFA');
    assert.ok(res && res.status === 'solved', `Failed to solve variant: ${prompt}`);
    const dfa = res.automaton;
    assert.equal(dfa.type, 'DFA');
    assert.deepEqual(dfa.alphabet, ['0', '1']);
    assert.deepEqual(
      dfa.states.map((s) => s.id),
      ['q0', 'q1', 'q2']
    );
    assert.equal(dfa.initialState, 'q0');
    assert.deepEqual(dfa.acceptingStates, ['q0']);

    const edgeMap = new Map(dfa.transitions.map((t) => [`${t.from}:${t.symbol}`, t.to]));
    assert.equal(edgeMap.get('q0:0'), 'q0');
    assert.equal(edgeMap.get('q0:1'), 'q1');
    assert.equal(edgeMap.get('q1:0'), 'q2');
    assert.equal(edgeMap.get('q1:1'), 'q0');
    assert.equal(edgeMap.get('q2:0'), 'q1');
    assert.equal(edgeMap.get('q2:1'), 'q2');

    assert.equal(validateAutomaton(dfa).valid, true);
    for (let n = 0; n <= 64; n++) {
      assert.equal(
        simulateAutomaton(dfa, n.toString(2)).accepted,
        n % 3 === 0,
        `Div-3 simulation mismatch for ${n} (${n.toString(2)}) on "${prompt}"`
      );
    }
  }

  // 2-6. Remaining required prompts
  const div5 = tryParseAndSolveDeterministic('Construct a DFA for binary strings divisible by 5.', 'DFA');
  assert.ok(div5 && div5.status === 'solved');
  assert.equal(div5.automaton.states.length, 5);
  assert.equal(validateAutomaton(div5.automaton).valid, true);
  for (let n = 0; n <= 64; n++) {
    assert.equal(simulateAutomaton(div5.automaton, n.toString(2)).accepted, n % 5 === 0);
  }

  const div7 = tryParseAndSolveDeterministic('Construct a DFA for binary strings divisible by 7.', 'DFA');
  assert.ok(div7 && div7.status === 'solved');
  assert.equal(div7.automaton.states.length, 7);
  assert.equal(validateAutomaton(div7.automaton).valid, true);
  for (let n = 0; n <= 64; n++) {
    assert.equal(simulateAutomaton(div7.automaton, n.toString(2)).accepted, n % 7 === 0);
  }

  const ends01 = tryParseAndSolveDeterministic('Construct a DFA for strings ending with 01.', 'DFA');
  assert.ok(ends01 && ends01.status === 'solved');
  assert.equal(validateAutomaton(ends01.automaton).valid, true);
  for (const w of allBinaryStringsUpTo(5)) {
    assert.equal(simulateAutomaton(ends01.automaton, w).accepted, w.endsWith('01'));
  }

  const setBuilderEnds01 = tryParseAndSolveDeterministic(
    'Construct a DFA for L = {w | w ∈ {0,1}* and w ends with 01}.',
    'DFA'
  );
  assert.ok(setBuilderEnds01 && setBuilderEnds01.status === 'solved');
  for (const w of allBinaryStringsUpTo(4)) {
    assert.equal(simulateAutomaton(setBuilderEnds01.automaton, w).accepted, w.endsWith('01'));
  }

  const lenDiv3 = tryParseAndSolveDeterministic(
    'Construct a DFA where the length of the string is divisible by 3.',
    'DFA'
  );
  assert.ok(lenDiv3 && lenDiv3.status === 'solved');
  assert.equal(validateAutomaton(lenDiv3.automaton).valid, true);
  for (const w of allBinaryStringsUpTo(6)) {
    assert.equal(simulateAutomaton(lenDiv3.automaton, w).accepted, w.length % 3 === 0);
  }

  const lenModCmp = tryParseAndSolveDeterministic(
    'Construct a DFA where the length modulo 3 is greater than the length modulo 2.',
    'DFA'
  );
  assert.ok(lenModCmp && lenModCmp.status === 'solved');
  assert.equal(lenModCmp.automaton.states.length, 6);
  assert.equal(validateAutomaton(lenModCmp.automaton).valid, true);
  for (let len = 0; len <= 12; len++) {
    assert.equal(
      simulateAutomaton(lenModCmp.automaton, '0'.repeat(len)).accepted,
      len % 3 > len % 2
    );
  }

  // Decimal (base-10) divisibility
  const decDiv3 = tryParseAndSolveDeterministic('Construct a DFA for decimal strings divisible by 3.', 'DFA');
  assert.ok(decDiv3 && decDiv3.status === 'solved');
  assert.deepEqual(decDiv3.automaton.alphabet, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']);
  assert.equal(validateAutomaton(decDiv3.automaton).valid, true);
  assert.equal(simulateAutomaton(decDiv3.automaton, '0').accepted, true);
  assert.equal(simulateAutomaton(decDiv3.automaton, '12').accepted, true);
  assert.equal(simulateAutomaton(decDiv3.automaton, '14').accepted, false);
  assert.equal(simulateAutomaton(decDiv3.automaton, '102').accepted, true);

  const decDiv7 = tryParseAndSolveDeterministic(
    'Construct a DFA over Σ = {0..9} where numbers are divisible by 7.',
    'DFA'
  );
  assert.ok(decDiv7 && decDiv7.status === 'solved');
  assert.equal(decDiv7.automaton.states.length, 7);
  assert.equal(validateAutomaton(decDiv7.automaton).valid, true);
  for (let n = 0; n <= 50; n++) {
    assert.equal(simulateAutomaton(decDiv7.automaton, String(n)).accepted, n % 7 === 0);
  }
});

test('First-and-last symbol DFA/NFA algorithm, all 6 NL formulations, and English-word separation', () => {
  const wordsAB = allBinaryStringsUpTo(6).map((w) => w.replace(/0/g, 'a').replace(/1/g, 'b'));

  // Exact reported prompt + all 6 equivalent formulations from Section 4
  const sameFormulations = [
    'Construct a DFA over the alphabet Σ = {a,b} that accepts all strings which begin and end with the same letter.',
    'Construct a DFA that accepts strings beginning and ending with the same letter.',
    'Construct a DFA where the first and last symbols are identical.',
    'Design a finite automaton that accepts strings whose starting character is equal to their ending character.',
    'Construct a DFA that accepts strings starting with a and ending with a, or starting with b and ending with b.',
    'Construct a DFA over Σ = {a,b} for strings that start and finish with the same alphabet symbol.',
    'Design a DFA that rejects strings whose first and last letters are different.',
  ];

  for (const prompt of sameFormulations) {
    const res = tryParseAndSolveDeterministic(prompt, 'DFA');
    assert.ok(res && res.status === 'solved', `Failed to solve same-first-last prompt: ${prompt}`);
    const dfa = res.automaton;
    assert.equal(dfa.type, 'DFA');
    assert.equal(dfa.states.length, 5, `Expected 5 states for "${prompt}"`);
    assert.equal(dfa.initialState, 'q0');
    assert.deepEqual(dfa.acceptingStates, ['q1', 'q4'], `Expected F={q1, q4} for "${prompt}"`);
    assert.equal(validateAutomaton(dfa).valid, true);

    const [s0, s1] = dfa.alphabet;
    const edgeMap = new Map(dfa.transitions.map((t) => [`${t.from}:${t.symbol}`, t.to]));
    assert.equal(edgeMap.get(`q0:${s0}`), 'q1');
    assert.equal(edgeMap.get(`q0:${s1}`), 'q4');
    assert.equal(edgeMap.get(`q1:${s0}`), 'q1');
    assert.equal(edgeMap.get(`q1:${s1}`), 'q2');
    assert.equal(edgeMap.get(`q2:${s0}`), 'q1');
    assert.equal(edgeMap.get(`q2:${s1}`), 'q2');
    assert.equal(edgeMap.get(`q3:${s0}`), 'q3');
    assert.equal(edgeMap.get(`q3:${s1}`), 'q4');
    assert.equal(edgeMap.get(`q4:${s0}`), 'q3');
    assert.equal(edgeMap.get(`q4:${s1}`), 'q4');

    const mappedWords = wordsAB.map((w) => w.replace(/a/g, s0).replace(/b/g, s1));
    for (const w of mappedWords) {
      const expected = w.length > 0 && w[0] === w[w.length - 1];
      assert.equal(
        simulateAutomaton(dfa, w).accepted,
        expected,
        `Oracle mismatch on '${w}' for "${prompt}"`
      );
    }
  }

  // General 3-symbol alphabet Σ = {a, b, c} (1 + 3*3 = 10 states)
  const dfa3 = tryParseAndSolveDeterministic(
    'Construct a DFA over Σ = {a,b,c} that accepts strings beginning and ending with the same symbol.',
    'DFA'
  );
  assert.ok(dfa3 && dfa3.status === 'solved');
  assert.equal(dfa3.automaton.states.length, 10);
  assert.deepEqual(dfa3.automaton.acceptingStates, ['q1', 'q5', 'q9']);
  assert.equal(validateAutomaton(dfa3.automaton).valid, true);
  assert.equal(simulateAutomaton(dfa3.automaton, '').accepted, false);
  assert.equal(simulateAutomaton(dfa3.automaton, 'c').accepted, true);
  assert.equal(simulateAutomaton(dfa3.automaton, 'cabac').accepted, true);
  assert.equal(simulateAutomaton(dfa3.automaton, 'cab').accepted, false);

  // NFA version (|Σ| + 2 = 4 states)
  const nfaSame = tryParseAndSolveDeterministic(
    'Construct an NFA over Σ = {a,b} that accepts strings beginning and ending with the same letter.',
    'NFA'
  );
  assert.ok(nfaSame && nfaSame.status === 'solved');
  assert.equal(nfaSame.automaton.type, 'NFA');
  assert.equal(nfaSame.automaton.states.length, 4);
  assert.equal(validateAutomaton(nfaSame.automaton).valid, true);
  for (const w of wordsAB) {
    assert.equal(simulateAutomaton(nfaSame.automaton, w).accepted, w.length > 0 && w[0] === w[w.length - 1]);
  }

  // Section 7: Different first and last letters
  const diffRes = tryParseAndSolveDeterministic(
    'Construct a DFA over Σ = {a,b} for strings beginning and ending with different letters.',
    'DFA'
  );
  assert.ok(diffRes && diffRes.status === 'solved');
  assert.equal(diffRes.automaton.states.length, 5);
  assert.deepEqual(diffRes.automaton.acceptingStates, ['q2', 'q3']);
  assert.equal(validateAutomaton(diffRes.automaton).valid, true);
  for (const w of wordsAB) {
    assert.equal(simulateAutomaton(diffRes.automaton, w).accepted, w.length >= 2 && w[0] !== w[w.length - 1]);
  }

  // Section 7: Starting with a and ending with b
  const startAEndB = tryParseAndSolveDeterministic(
    'Construct a DFA for strings starting with a and ending with b.',
    'DFA'
  );
  assert.ok(startAEndB && startAEndB.status === 'solved');
  assert.deepEqual(startAEndB.automaton.alphabet, ['a', 'b']);
  assert.equal(validateAutomaton(startAEndB.automaton).valid, true);
  for (const w of wordsAB) {
    assert.equal(simulateAutomaton(startAEndB.automaton, w).accepted, w.startsWith('a') && w.endsWith('b'));
  }

  // Section 7 remaining cases + symbol counts + combined condition with first=last
  const extraTests: { prompt: string; oracle: (w: string) => boolean; isAB?: boolean }[] = [
    {
      prompt: 'Construct a DFA for strings ending with 01.',
      oracle: (w) => w.endsWith('01'),
    },
    {
      prompt: 'Construct a DFA for binary strings divisible by 3.',
      oracle: (w) => w.length > 0 && Number.parseInt(w, 2) % 3 === 0,
    },
    {
      prompt: 'Construct a DFA for strings containing 101.',
      oracle: (w) => w.includes('101'),
    },
    {
      prompt: 'Construct a DFA for strings with an even number of zeros.',
      oracle: (w) => w.split('').filter((c) => c === '0').length % 2 === 0,
    },
    {
      prompt: 'Construct a DFA for binary strings containing at least 2 zeros.',
      oracle: (w) => w.split('').filter((c) => c === '0').length >= 2,
    },
    {
      prompt: "Construct a DFA over Σ = {a,b} that accepts strings containing exactly 2 a's.",
      oracle: (w) => w.split('').filter((c) => c === 'a').length === 2,
      isAB: true,
    },
    {
      prompt: 'Construct a DFA over Σ = {a,b} that accepts strings which begin and end with the same letter and have even length.',
      oracle: (w) => w.length > 0 && w.length % 2 === 0 && w[0] === w[w.length - 1],
      isAB: true,
    },
  ];

  const words01 = allBinaryStringsUpTo(5);
  for (const t of extraTests) {
    const out = tryParseAndSolveDeterministic(t.prompt, 'DFA');
    assert.ok(out && out.status === 'solved', `Failed: ${t.prompt}`);
    assert.equal(validateAutomaton(out.automaton).valid, true);
    for (const w of t.isAB ? wordsAB : words01) {
      if (w === '' && t.prompt.includes('divisible by 3')) continue;
      assert.equal(simulateAutomaton(out.automaton, w).accepted, t.oracle(w), `Failed '${w}' for ${t.prompt}`);
    }
  }
});

test('Subset construction (NFA->DFA), regex DFAs, followed-by, nth-symbol, negated prefix/suffix, and offline localSolver', () => {
  const words01 = allBinaryStringsUpTo(5);
  const wordsAB = words01.map((w) => w.replace(/0/g, 'a').replace(/1/g, 'b'));

  // 1. Subset construction converts (a|b)*abb Thompson NFA into minimal 4-state DFA
  const abbNfa = buildRegexNFA('(a|b)*abb', ['a', 'b']);
  assert.ok(abbNfa);
  const abbDfa = convertNFAToDFA(abbNfa);
  assert.ok(abbDfa);
  assert.equal(abbDfa.type, 'DFA');
  assert.equal(abbDfa.states.length, 4);
  assert.equal(validateAutomaton(abbDfa).valid, true);
  for (const w of wordsAB) {
    assert.equal(simulateAutomaton(abbDfa, w).accepted, w.endsWith('abb'), `Subset DFA failed on '${w}'`);
  }

  // 2. Regex DFA via solveAutomatonLocally
  const regexDfaRes = solveAutomatonLocally('Construct a DFA over Σ = {0,1} matching (0|1)*101.', 'DFA');
  assert.equal(regexDfaRes.status, 'solved');
  if (regexDfaRes.status === 'solved') {
    assert.equal(regexDfaRes.automaton.type, 'DFA');
    assert.equal(validateAutomaton(regexDfaRes.automaton).valid, true);
    for (const w of words01) {
      assert.equal(simulateAutomaton(regexDfaRes.automaton, w).accepted, w.endsWith('101'));
    }
  }

  // 3. Every 0 is followed by 1
  const followedRes = solveAutomatonLocally('Construct a DFA over Σ = {0,1} where every 0 is followed by 1.', 'DFA');
  assert.equal(followedRes.status, 'solved');
  if (followedRes.status === 'solved') {
    assert.equal(validateAutomaton(followedRes.automaton).valid, true);
    for (const w of words01) {
      assert.equal(simulateAutomaton(followedRes.automaton, w).accepted, /^(1|01)*$/.test(w), `every-0-followed-by-1 failed on '${w}'`);
    }
  }

  // 4. 2nd symbol from the right is 1 / 2nd symbol from left is a
  const secondRight = solveAutomatonLocally('Construct an NFA over Σ = {0,1} where the 2nd symbol from the right is 1.', 'NFA');
  assert.equal(secondRight.status, 'solved');
  if (secondRight.status === 'solved') {
    assert.equal(validateAutomaton(secondRight.automaton).valid, true);
    for (const w of words01) {
      assert.equal(simulateAutomaton(secondRight.automaton, w).accepted, w.length >= 2 && w[w.length - 2] === '1');
    }
  }

  const secondLeft = solveAutomatonLocally('Construct a DFA over Σ = {a,b} where the 2nd symbol from the left is a.', 'DFA');
  assert.equal(secondLeft.status, 'solved');
  if (secondLeft.status === 'solved') {
    assert.equal(validateAutomaton(secondLeft.automaton).valid, true);
    for (const w of wordsAB) {
      assert.equal(simulateAutomaton(secondLeft.automaton, w).accepted, w.length >= 2 && w[1] === 'a');
    }
  }

  // 5. Negated starts/ends & exact length phrasing
  const notStarts01 = solveAutomatonLocally('Construct a DFA over Σ = {0,1} that does not start with 01.', 'DFA');
  assert.equal(notStarts01.status, 'solved');
  if (notStarts01.status === 'solved') {
    assert.equal(validateAutomaton(notStarts01.automaton).valid, true);
    for (const w of words01) {
      assert.equal(simulateAutomaton(notStarts01.automaton, w).accepted, !w.startsWith('01'));
    }
  }

  const exactLen3 = solveAutomatonLocally('Construct a DFA over Σ = {0,1} for strings of length 3.', 'DFA');
  assert.equal(exactLen3.status, 'solved');
  if (exactLen3.status === 'solved') {
    assert.equal(validateAutomaton(exactLen3.automaton).valid, true);
    for (const w of words01) {
      assert.equal(simulateAutomaton(exactLen3.automaton, w).accepted, w.length === 3);
    }
  }

  // 6. Empty or unknown input returns clarification without any API error
  const emptyOut = solveAutomatonLocally('', 'DFA');
  assert.equal(emptyOut.status, 'clarification');
  const unknownOut = solveAutomatonLocally('Something completely unrecognized xyzzy', 'DFA');
  assert.equal(unknownOut.status, 'clarification');
});



