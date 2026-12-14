import {
  AutomatonSpec,
  EPSILON,
  ProductDerivation,
  RemainderDerivation,
  RemainderTableRow,
  SampleString,
  StateNode,
  Transition,
} from './types';

export type CompOp = '=' | '!=' | '>' | '>=' | '<' | '<=';

export type LengthModAtom =
  | { kind: 'modConst'; modulus: number; op: CompOp; value: number; rawLabel?: string }
  | { kind: 'modCompare'; modA: number; op: CompOp; modB: number; rawLabel?: string };

export type LengthExprNode =
  | LengthModAtom
  | { kind: 'not'; child: LengthExprNode }
  | { kind: 'and'; left: LengthExprNode; right: LengthExprNode }
  | { kind: 'or'; left: LengthExprNode; right: LengthExprNode };

export function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

export function lcm(a: number, b: number): number {
  return Math.abs(a * b) / gcd(a, b);
}

export function lcmAll(nums: number[]): number {
  if (nums.length === 0) return 1;
  return nums.reduce((acc, n) => lcm(acc, n), 1);
}

export function compareNum(left: number, op: CompOp, right: number): boolean {
  switch (op) {
    case '=':
      return left === right;
    case '!=':
      return left !== right;
    case '>':
      return left > right;
    case '>=':
      return left >= right;
    case '<':
      return left < right;
    case '<=':
      return left <= right;
  }
}

export function opToMathSymbol(op: CompOp): string {
  switch (op) {
    case '=':
      return '=';
    case '!=':
      return '≠';
    case '>':
      return '>';
    case '>=':
      return '≥';
    case '<':
      return '<';
    case '<=':
      return '≤';
  }
}

export function collectModuli(node: LengthExprNode): number[] {
  const set = new Set<number>();
  const walk = (n: LengthExprNode) => {
    if (n.kind === 'modConst') {
      set.add(n.modulus);
    } else if (n.kind === 'modCompare') {
      set.add(n.modA);
      set.add(n.modB);
    } else if (n.kind === 'not') {
      walk(n.child);
    } else {
      walk(n.left);
      walk(n.right);
    }
  };
  walk(node);
  return Array.from(set);
}

export function evaluateLengthExpr(node: LengthExprNode, len: number): boolean {
  switch (node.kind) {
    case 'modConst':
      return compareNum(len % node.modulus, node.op, node.value);
    case 'modCompare':
      return compareNum(len % node.modA, node.op, len % node.modB);
    case 'not':
      return !evaluateLengthExpr(node.child, len);
    case 'and':
      return evaluateLengthExpr(node.left, len) && evaluateLengthExpr(node.right, len);
    case 'or':
      return evaluateLengthExpr(node.left, len) || evaluateLengthExpr(node.right, len);
  }
}

export function formatLengthExpr(node: LengthExprNode): string {
  switch (node.kind) {
    case 'modConst':
      return `(|w| mod ${node.modulus}) ${opToMathSymbol(node.op)} ${node.value}`;
    case 'modCompare':
      return `(|w| mod ${node.modA}) ${opToMathSymbol(node.op)} (|w| mod ${node.modB})`;
    case 'not':
      return `¬(${formatLengthExpr(node.child)})`;
    case 'and':
      return `${formatLengthExpr(node.left)} ∧ ${formatLengthExpr(node.right)}`;
    case 'or':
      return `(${formatLengthExpr(node.left)} ∨ ${formatLengthExpr(node.right)})`;
  }
}

function describeConditionEvaluation(node: LengthExprNode, len: number): string {
  switch (node.kind) {
    case 'modConst':
      return `${len % node.modulus} ${opToMathSymbol(node.op)} ${node.value}`;
    case 'modCompare':
      return `${len % node.modA} ${opToMathSymbol(node.op)} ${len % node.modB}`;
    case 'not':
      return `¬(${describeConditionEvaluation(node.child, len)})`;
    case 'and':
      return `${describeConditionEvaluation(node.left, len)} ∧ ${describeConditionEvaluation(node.right, len)}`;
    case 'or':
      return `${describeConditionEvaluation(node.left, len)} ∨ ${describeConditionEvaluation(node.right, len)}`;
  }
}

/**
 * Dynamically constructs a remainder-based DFA over LCM(mod_1, ..., mod_k) states,
 * evaluates every remainder truth-table row, and checks if Hopcroft minimization applies.
 */
export function buildModularLengthDFA(
  alphabet: string[],
  expr: LengthExprNode,
  problemStatement?: string
): AutomatonSpec {
  const moduli = collectModuli(expr);
  const M = lcmAll(moduli);
  const exprText = formatLengthExpr(expr);

  const states: StateNode[] = [];
  const acceptingStates: string[] = [];
  const rows: RemainderTableRow[] = [];

  const headers: string[] = [
    'State',
    `Length mod ${M}`,
    ...moduli.map((m) => `mod ${m}`),
    'Condition Check',
    'Result',
  ];

  for (let r = 0; r < M; r++) {
    const id = `q${r}`;
    const accepted = evaluateLengthExpr(expr, r);
    const evalText = describeConditionEvaluation(expr, r);
    if (accepted) acceptingStates.push(id);

    const modBreakdown = moduli
      .map((m) => `${r} mod ${m} = ${r % m}`)
      .join(', ');

    states.push({
      id,
      label: id,
      isInitial: r === 0,
      isAccepting: accepted,
      meaning: `Length remainder ${r} mod ${M} (${modBreakdown}). Evaluating ${exprText} gives ${evalText} → ${accepted ? 'Accept' : 'Reject'}.`,
    });

    rows.push({
      stateId: id,
      cells: [
        id,
        r,
        ...moduli.map((m) => r % m),
        evalText,
        accepted ? 'Accept' : 'Reject',
      ],
      accepted,
    });
  }

  const transitions: Transition[] = [];
  for (let r = 0; r < M; r++) {
    const nextR = (r + 1) % M;
    for (const sym of alphabet) {
      transitions.push({
        from: `q${r}`,
        symbol: sym,
        to: `q${nextR}`,
        reason: `Reading '${sym}' increases string length by 1: (${r} + 1) mod ${M} = ${nextR}, moving q${r} → q${nextR}.`,
      });
    }
  }

  const lcmExplain =
    moduli.length > 1
      ? `LCM(${moduli.join(', ')}) = ${M}. Therefore ${M} remainder states q0..q${M - 1} are needed so every modulus condition is tracked simultaneously.`
      : `Modulus ${M} requires ${M} remainder states q0..q${M - 1} to track |w| mod ${M}.`;

  const remainderDerivation: RemainderDerivation = {
    moduli,
    lcm: M,
    headers,
    rows,
  };

  // Sample strings covering both accepted and rejected remainders
  const sampleStrings: SampleString[] = [];
  const firstAcc = rows.find((row) => row.accepted);
  const firstRej = rows.find((row) => !row.accepted);

  const buildWord = (len: number) =>
    Array.from({ length: len }, (_, idx) => alphabet[idx % alphabet.length]).join('');

  sampleStrings.push({
    input: '',
    expected: evaluateLengthExpr(expr, 0),
    note: `Empty string ε has |w| = 0 (${describeConditionEvaluation(expr, 0)}).`,
  });
  if (firstAcc && firstAcc.cells[1] !== 0) {
    const len = Number(firstAcc.cells[1]);
    sampleStrings.push({
      input: buildWord(len),
      expected: true,
      note: `Length ${len} satisfies ${exprText} (${firstAcc.cells[firstAcc.cells.length - 2]}).`,
    });
  }
  if (firstRej && firstRej.cells[1] !== 0) {
    const len = Number(firstRej.cells[1]);
    sampleStrings.push({
      input: buildWord(len),
      expected: false,
      note: `Length ${len} fails ${exprText} (${firstRej.cells[firstRej.cells.length - 2]}).`,
    });
  }
  const shiftedLen = (firstAcc ? Number(firstAcc.cells[1]) : 0) + M;
  sampleStrings.push({
    input: buildWord(shiftedLen),
    expected: evaluateLengthExpr(expr, shiftedLen),
    note: `Length ${shiftedLen} wraps modulo ${M} to remainder ${shiftedLen % M} (state q${shiftedLen % M}).`,
  });

  const baseSpec: AutomatonSpec = {
    id: `dfa-lenmod-${moduli.join('-')}-${M}`,
    title: `DFA for ${exprText} over Σ = {${alphabet.join(', ')}}`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates,
    transitions,
    problemStatement:
      problemStatement ||
      `Construct a DFA over Σ = {${alphabet.join(', ')}} accepting strings where ${exprText}.`,
    understanding: `Acceptance depends only on the string length |w| evaluated against ${exprText}. Any input symbol advances the length counter by 1.`,
    mathInterpretation: `${lcmExplain} Each state q_r corresponds to strings of length |w| ≡ r (mod ${M}), and accepts if and only if ${exprText} evaluates to true at r.`,
    constructionRationale: `${lcmExplain} Every transition moves uniformly from q_i to q_{(i+1) mod ${M}} regardless of which symbol in Σ is read.`,
    remainderDerivation,
    requiredCondition: exprText,
    acceptingCondition:
      acceptingStates.length > 0
        ? `Accept when final state is in F = {${acceptingStates.join(', ')}}.`
        : `No remainder satisfies the condition (F = ∅).`,
    conclusion: `Using remainder-based construction over modulo ${M}, the ${M}-state DFA transitions cyclicly q_i → q_{(i+1) mod ${M}} and accepts in F = {${acceptingStates.join(', ')}}.`,
    sampleStrings,
  };

  // Check if Myhill-Nerode minimization reveals a strictly smaller equivalent DFA
  const minInfo = analyzeMinimization(baseSpec);
  if (minInfo.wasMinimized) {
    baseSpec.productDerivation = {
      operator: 'AND',
      components: [exprText],
      originalStateCount: M,
      finalStateCount: minInfo.minimized.states.length,
      wasMinimized: true,
      minimizationNote: `Original remainder construction produces ${M} states (LCM = ${M}). Equivalence partitioning merges indistinguishable remainders (${minInfo.mergedGroupSummary}) down to ${minInfo.minimized.states.length} minimal states.`,
    };
  }

  return baseSpec;
}

/**
 * Constructs a DFA for length comparison against a constant bound: |w| <op> k.
 */
export function buildLengthComparisonDFA(
  alphabet: string[],
  op: CompOp,
  k: number,
  problemStatement?: string
): AutomatonSpec {
  if (op === '!=' || op === '=') {
    // k+2 states: 0..k plus trap state q_{k+1}
    const trap = `q${k + 1}`;
    const states: StateNode[] = [];
    const acceptingStates: string[] = [];

    for (let i = 0; i <= k; i++) {
      const acc = op === '=' ? i === k : i !== k;
      if (acc) acceptingStates.push(`q${i}`);
      states.push({
        id: `q${i}`,
        label: `q${i}`,
        isInitial: i === 0,
        isAccepting: acc,
        meaning: `Read exactly ${i} symbol(s) (${i} ${opToMathSymbol(op)} ${k} → ${acc ? 'Accept' : 'Reject'}).`,
      });
    }
    const trapAcc = op === '!=';
    if (trapAcc) acceptingStates.push(trap);
    states.push({
      id: trap,
      label: trap,
      isInitial: false,
      isAccepting: trapAcc,
      meaning: `Length > ${k} (${trapAcc ? 'Accept: length strictly exceeds ' + k : 'Trap: length exceeded ' + k}).`,
    });

    const transitions: Transition[] = [];
    for (let i = 0; i <= k; i++) {
      const next = i < k ? `q${i + 1}` : trap;
      for (const sym of alphabet) {
        transitions.push({
          from: `q${i}`,
          symbol: sym,
          to: next,
          reason: `Reading '${sym}' increments tracked length from ${i} to ${next === trap ? '>' + k : i + 1}.`,
        });
      }
    }
    for (const sym of alphabet) {
      transitions.push({
        from: trap,
        symbol: sym,
        to: trap,
        reason: `Length stays > ${k} on '${sym}'.`,
      });
    }

    const expr = `|w| ${opToMathSymbol(op)} ${k}`;
    return {
      id: `dfa-len-${op}-${k}`,
      title: `DFA for ${expr} over Σ = {${alphabet.join(', ')}}`,
      type: 'DFA',
      alphabet,
      hasEpsilon: false,
      states,
      initialState: 'q0',
      acceptingStates,
      transitions,
      problemStatement: problemStatement || `Construct a DFA where ${expr}.`,
      understanding: `Count input symbols up to ${k} and saturate at > ${k} in state ${trap}.`,
      mathInterpretation: `Because acceptance distinguishes exact lengths 0..${k} from > ${k}, ${k + 2} states (q0..q${k} and ${trap}) are required.`,
      constructionRationale: `Track lengths 0..${k} sequentially and absorb all lengths ≥ ${k + 1} in ${trap}.`,
      requiredCondition: expr,
      acceptingCondition: `Accept when computation finishes in F = {${acceptingStates.join(', ')}}.`,
      conclusion: `The ${states.length}-state DFA decides ${expr} cleanly over Σ = {${alphabet.join(', ')}}.`,
      sampleStrings: [
        { input: alphabet[0].repeat(k), expected: op === '=', note: `Length ${k}.` },
        {
          input: alphabet[0].repeat(Math.max(0, k - 1)),
          expected: op === '!=',
          note: `Length ${Math.max(0, k - 1)}.`,
        },
        { input: alphabet[0].repeat(k + 1), expected: op === '!=', note: `Length ${k + 1}.` },
      ],
    };
  }

  if (op === '>=' || op === '>') {
    const threshold = op === '>' ? k + 1 : k;
    const states: StateNode[] = [];
    for (let i = 0; i <= threshold; i++) {
      states.push({
        id: `q${i}`,
        label: `q${i}`,
        isInitial: i === 0,
        isAccepting: i === threshold,
        meaning:
          i === threshold
            ? `Accepting state: |w| ≥ ${threshold} (${threshold === k ? '|w| ≥ ' + k : '|w| > ' + k}).`
            : `Read ${i} symbol(s) so far (need ${threshold - i} more).`,
      });
    }
    const transitions: Transition[] = [];
    for (let i = 0; i < threshold; i++) {
      for (const sym of alphabet) {
        transitions.push({
          from: `q${i}`,
          symbol: sym,
          to: `q${i + 1}`,
          reason: `Reading '${sym}' advances length count from ${i} to ${i + 1}.`,
        });
      }
    }
    for (const sym of alphabet) {
      transitions.push({
        from: `q${threshold}`,
        symbol: sym,
        to: `q${threshold}`,
        reason: `Length threshold ${threshold} is already satisfied; loop in accepting state q${threshold}.`,
      });
    }
    const expr = `|w| ${opToMathSymbol(op)} ${k}`;
    return {
      id: `dfa-len-min-${threshold}`,
      title: `DFA for ${expr}`,
      type: 'DFA',
      alphabet,
      hasEpsilon: false,
      states,
      initialState: 'q0',
      acceptingStates: [`q${threshold}`],
      transitions,
      problemStatement: problemStatement || `Construct a DFA where ${expr}.`,
      understanding: `Every input string with at least ${threshold} symbol(s) is accepted.`,
      mathInterpretation: `Threshold ${expr} is equivalent to |w| ≥ ${threshold}, requiring ${threshold + 1} states q0..q${threshold}.`,
      constructionRationale: `Count lengths 0..${threshold - 1} in non-accepting states and saturate in accepting state q${threshold}.`,
      requiredCondition: expr,
      acceptingCondition: `Accept when computation finishes in q${threshold}.`,
      conclusion: `This ${threshold + 1}-state DFA accepts every string of length ≥ ${threshold}.`,
      sampleStrings: [
        { input: alphabet[0].repeat(threshold), expected: true, note: `Length ${threshold} ≥ ${threshold}.` },
        {
          input: alphabet[0].repeat(Math.max(0, threshold - 1)),
          expected: false,
          note: `Length ${Math.max(0, threshold - 1)} < ${threshold}.`,
        },
        { input: alphabet[0].repeat(threshold + 2), expected: true, note: `Length ${threshold + 2} ≥ ${threshold}.` },
      ],
    };
  }

  // '<=' or '<'
  const maxAllowed = op === '<' ? Math.max(0, k - 1) : k;
  const trap = `q${maxAllowed + 1}`;
  const states: StateNode[] = [];
  const acceptingStates: string[] = [];
  for (let i = 0; i <= maxAllowed; i++) {
    acceptingStates.push(`q${i}`);
    states.push({
      id: `q${i}`,
      label: `q${i}`,
      isInitial: i === 0,
      isAccepting: true,
      meaning: `Accepting state: current length is ${i} (≤ ${maxAllowed}).`,
    });
  }
  states.push({
    id: trap,
    label: trap,
    isInitial: false,
    isAccepting: false,
    meaning: `Rejecting trap state: length exceeded ${maxAllowed}.`,
  });

  const transitions: Transition[] = [];
  for (let i = 0; i <= maxAllowed; i++) {
    const next = i < maxAllowed ? `q${i + 1}` : trap;
    for (const sym of alphabet) {
      transitions.push({
        from: `q${i}`,
        symbol: sym,
        to: next,
        reason:
          next === trap
            ? `Reading '${sym}' exceeds bound ${maxAllowed}, transitioning into trap state ${trap}.`
            : `Reading '${sym}' increases length from ${i} to ${i + 1}.`,
      });
    }
  }
  for (const sym of alphabet) {
    transitions.push({
      from: trap,
      symbol: sym,
      to: trap,
      reason: `Remains in rejecting trap state ${trap} on '${sym}'.`,
    });
  }

  const expr = `|w| ${opToMathSymbol(op)} ${k}`;
  return {
    id: `dfa-len-max-${maxAllowed}`,
    title: `DFA for ${expr}`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates,
    transitions,
    problemStatement: problemStatement || `Construct a DFA where ${expr}.`,
    understanding: `Accept all strings with at most ${maxAllowed} symbol(s) and trap longer strings.`,
    mathInterpretation: `Upper bound ${expr} equals |w| ≤ ${maxAllowed}, requiring ${maxAllowed + 1} accepting length states plus 1 trap state.`,
    constructionRationale: `Chain states q0..q${maxAllowed} as accepting states and route any extra symbol into dead state ${trap}.`,
    requiredCondition: expr,
    acceptingCondition: `Accept when ending in F = {${acceptingStates.join(', ')}}.`,
    conclusion: `The ${states.length}-state DFA rejects every string longer than ${maxAllowed}.`,
    sampleStrings: [
      { input: '', expected: true, note: `Empty string has length 0 ≤ ${maxAllowed}.` },
      { input: alphabet[0].repeat(maxAllowed), expected: true, note: `Boundary length ${maxAllowed}.` },
      { input: alphabet[0].repeat(maxAllowed + 1), expected: false, note: `Length ${maxAllowed + 1} exceeds ${maxAllowed}.` },
    ],
  };
}

/**
 * Constructs a DFA for modular comparison of symbol counts:
 * e.g. n_0(w) mod m1 <op> n_1(w) mod m2, or n_x(w) mod m <op> c.
 */
export function buildSymbolModCompareDFA(
  alphabet: string[],
  symA: string,
  modA: number,
  op: CompOp,
  symB: string,
  modB: number,
  problemStatement?: string
): AutomatonSpec {
  const states: StateNode[] = [];
  const acceptingStates: string[] = [];
  const stateId = (a: number, b: number) => `q${a * modB + b}`;

  for (let a = 0; a < modA; a++) {
    for (let b = 0; b < modB; b++) {
      const id = stateId(a, b);
      const acc = compareNum(a, op, b);
      if (acc) acceptingStates.push(id);
      states.push({
        id,
        label: id,
        isInitial: a === 0 && b === 0,
        isAccepting: acc,
        meaning: `n_${symA}(w) mod ${modA} = ${a}, n_${symB}(w) mod ${modB} = ${b} (${a} ${opToMathSymbol(op)} ${b} → ${acc ? 'Accept' : 'Reject'}).`,
      });
    }
  }

  const transitions: Transition[] = [];
  for (let a = 0; a < modA; a++) {
    for (let b = 0; b < modB; b++) {
      const from = stateId(a, b);
      for (const sym of alphabet) {
        const na = sym === symA ? (a + 1) % modA : a;
        const nb = sym === symB ? (b + 1) % modB : b;
        const to = stateId(na, nb);
        transitions.push({
          from,
          symbol: sym,
          to,
          reason:
            sym === symA
              ? `Reading '${sym}' updates '${symA}' count mod ${modA}: ${a} → ${na}.`
              : sym === symB
                ? `Reading '${sym}' updates '${symB}' count mod ${modB}: ${b} → ${nb}.`
                : `Reading '${sym}' leaves both modular counts at (${a}, ${b}).`,
        });
      }
    }
  }

  const expr = `(n_${symA}(w) mod ${modA}) ${opToMathSymbol(op)} (n_${symB}(w) mod ${modB})`;
  return {
    id: `dfa-symmod-cmp-${symA}${modA}-${symB}${modB}`,
    title: `DFA for ${expr}`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates,
    transitions,
    problemStatement: problemStatement || `Construct a DFA where ${expr}.`,
    understanding: `Track the modular residue of '${symA}' counts (mod ${modA}) and '${symB}' counts (mod ${modB}) simultaneously via a ${modA} × ${modB} product grid.`,
    mathInterpretation: `Product grid Z_${modA} × Z_${modB} yields ${modA * modB} states. State q_{a×${modB}+b} encodes remainder tuple (${symA}:${'a'}, ${symB}:${'b'}).`,
    constructionRationale: `Two independent modular counters mod ${modA} and mod ${modB} produce ${modA * modB} combined states.`,
    requiredCondition: expr,
    acceptingCondition: `Accept when final remainder tuple satisfies ${expr}.`,
    conclusion: `The ${modA * modB}-state product DFA tracks both modular symbol counts accurately over Σ.`,
    sampleStrings: [
      { input: '', expected: compareNum(0, op, 0), note: `Empty string has 0 '${symA}'s and 0 '${symB}'s.` },
      { input: symA, expected: compareNum(1 % modA, op, 0), note: `One '${symA}' gives (${1 % modA}, 0).` },
      { input: symB, expected: compareNum(0, op, 1 % modB), note: `One '${symB}' gives (0, ${1 % modB}).` },
    ],
  };
}

/**
 * Exact Myhill-Nerode / Moore partition-refinement DFA minimization.
 */
export function analyzeMinimization(dfa: AutomatonSpec): {
  minimized: AutomatonSpec;
  wasMinimized: boolean;
  mergedGroupSummary: string;
} {
  // Reachable states first
  const reachable = new Set<string>([dfa.initialState]);
  const bfsQ = [dfa.initialState];
  while (bfsQ.length > 0) {
    const curr = bfsQ.shift()!;
    for (const sym of dfa.alphabet) {
      const tr = dfa.transitions.find((t) => t.from === curr && t.symbol === sym);
      if (tr && !reachable.has(tr.to)) {
        reachable.add(tr.to);
        bfsQ.push(tr.to);
      }
    }
  }

  const rStates = dfa.states.filter((s) => reachable.has(s.id));
  const accSet = new Set(dfa.acceptingStates);

  const transMap = new Map<string, string>();
  for (const t of dfa.transitions) {
    transMap.set(`${t.from}|${t.symbol}`, t.to);
  }

  // Initial partition: Accepting vs Non-accepting
  const accGroup = rStates.filter((s) => accSet.has(s.id)).map((s) => s.id);
  const nonAccGroup = rStates.filter((s) => !accSet.has(s.id)).map((s) => s.id);
  let partition: string[][] = [];
  if (nonAccGroup.length > 0) partition.push(nonAccGroup);
  if (accGroup.length > 0) partition.push(accGroup);

  const findGroupIdx = (parts: string[][], stateId: string) =>
    parts.findIndex((g) => g.includes(stateId));

  let changed = true;
  while (changed) {
    changed = false;
    const nextPartition: string[][] = [];
    for (const group of partition) {
      if (group.length <= 1) {
        nextPartition.push(group);
        continue;
      }
      const sigBuckets = new Map<string, string[]>();
      for (const sId of group) {
        const sig = dfa.alphabet
          .map((sym) => findGroupIdx(partition, transMap.get(`${sId}|${sym}`) ?? ''))
          .join(',');
        const bucket = sigBuckets.get(sig) ?? [];
        bucket.push(sId);
        sigBuckets.set(sig, bucket);
      }
      if (sigBuckets.size > 1) changed = true;
      for (const bucket of sigBuckets.values()) {
        nextPartition.push(bucket);
      }
    }
    partition = nextPartition;
  }

  // Reorder groups so initial state group is q0, followed by BFS discovery order
  const initGroup = partition.find((g) => g.includes(dfa.initialState))!;
  const orderedGroups: string[][] = [initGroup];
  const visitedGroupSet = new Set<string[]>([initGroup]);
  const orderQ: string[][] = [initGroup];

  while (orderQ.length > 0) {
    const grp = orderQ.shift()!;
    const rep = grp[0];
    for (const sym of dfa.alphabet) {
      const target = transMap.get(`${rep}|${sym}`)!;
      const targetGrp = partition.find((g) => g.includes(target))!;
      if (!visitedGroupSet.has(targetGrp)) {
        visitedGroupSet.add(targetGrp);
        orderedGroups.push(targetGrp);
        orderQ.push(targetGrp);
      }
    }
  }

  const groupToNewId = new Map<string[], string>();
  const oldToNewId = new Map<string, string>();
  orderedGroups.forEach((grp, idx) => {
    const newId = `q${idx}`;
    groupToNewId.set(grp, newId);
    for (const oldId of grp) {
      oldToNewId.set(oldId, newId);
    }
  });

  const oldStateMap = new Map(rStates.map((s) => [s.id, s]));
  const newStates: StateNode[] = orderedGroups.map((grp, idx) => {
    const newId = `q${idx}`;
    const rep = grp[0];
    const isAcc = accSet.has(rep);
    const mergedText =
      grp.length > 1
        ? `Equivalence class {${grp.join(', ')}}: ${oldStateMap.get(rep)?.meaning ?? ''}`
        : oldStateMap.get(rep)?.meaning ?? `State ${newId}`;
    return {
      id: newId,
      label: newId,
      isInitial: idx === 0,
      isAccepting: isAcc,
      meaning: mergedText,
    };
  });

  const newTransitions: Transition[] = [];
  orderedGroups.forEach((grp) => {
    const rep = grp[0];
    const fromNew = oldToNewId.get(rep)!;
    for (const sym of dfa.alphabet) {
      const targetOld = transMap.get(`${rep}|${sym}`)!;
      const toNew = oldToNewId.get(targetOld)!;
      const origTr = dfa.transitions.find((t) => t.from === rep && t.symbol === sym);
      let reason = origTr?.reason ?? `δ(${fromNew}, ${sym}) = ${toNew}.`;
      if (origTr?.reason && targetOld !== toNew) {
        const eqSuffix = new RegExp(`=\\s*${targetOld}\\.?$`);
        reason = eqSuffix.test(origTr.reason)
          ? origTr.reason.replace(
              eqSuffix,
              `→ equivalence class ${toNew} (merged from ${targetOld}).`
            )
          : `${origTr.reason} (minimized to ${toNew}).`;
      }
      newTransitions.push({
        from: fromNew,
        symbol: sym,
        to: toNew,
        reason,
      });
    }
  });

  const mergedGroups = orderedGroups.filter((g) => g.length > 1);
  const mergedGroupSummary =
    mergedGroups.length > 0
      ? mergedGroups.map((g) => `{${g.join(', ')}} → ${groupToNewId.get(g)}`).join('; ')
      : 'all states are pairwise distinguishable';

  const minimized: AutomatonSpec = {
    ...dfa,
    states: newStates,
    initialState: 'q0',
    acceptingStates: newStates.filter((s) => s.isAccepting).map((s) => s.id),
    transitions: newTransitions,
  };

  return {
    minimized,
    wasMinimized: newStates.length < dfa.states.length,
    mergedGroupSummary,
  };
}

/**
 * Computes exact DFA product construction (AND / OR / AND_NOT) and runs Hopcroft minimization,
 * preserving the original construction breakdown and minimization notes separately.
 */
export function buildProductDFA(
  dfaA: AutomatonSpec,
  dfaB: AutomatonSpec,
  operator: 'AND' | 'OR' | 'AND_NOT',
  problemStatement?: string
): AutomatonSpec {
  const alphabet = Array.from(new Set([...dfaA.alphabet, ...dfaB.alphabet]));
  const stateMapA = new Map(dfaA.states.map((s) => [s.id, s]));
  const stateMapB = new Map(dfaB.states.map((s) => [s.id, s]));
  const accA = new Set(dfaA.acceptingStates);
  const accB = new Set(dfaB.acceptingStates);

  const stepA = (s: string, sym: string) =>
    dfaA.transitions.find((t) => t.from === s && t.symbol === sym)?.to ?? s;
  const stepB = (s: string, sym: string) =>
    dfaB.transitions.find((t) => t.from === s && t.symbol === sym)?.to ?? s;

  const isAccPair = (a: string, b: string) => {
    if (operator === 'AND') return accA.has(a) && accB.has(b);
    if (operator === 'OR') return accA.has(a) || accB.has(b);
    return accA.has(a) && !accB.has(b);
  };

  interface PairEntry {
    a: string;
    b: string;
    id: string;
  }

  const pairToId = new Map<string, string>();
  const entries: PairEntry[] = [];
  const queue: PairEntry[] = [];

  const enqueue = (a: string, b: string): string => {
    const key = `${a},${b}`;
    const existing = pairToId.get(key);
    if (existing) return existing;
    const id = `q${entries.length}`;
    const entry = { a, b, id };
    pairToId.set(key, id);
    entries.push(entry);
    queue.push(entry);
    return id;
  };

  enqueue(dfaA.initialState, dfaB.initialState);
  const rawTransitions: Transition[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const sym of alphabet) {
      const nextA = stepA(curr.a, sym);
      const nextB = stepB(curr.b, sym);
      const nextId = enqueue(nextA, nextB);
      rawTransitions.push({
        from: curr.id,
        symbol: sym,
        to: nextId,
        reason: `On '${sym}', component 1 moves ${curr.a} → ${nextA} and component 2 moves ${curr.b} → ${nextB}, reaching (${nextA}, ${nextB}) = ${nextId}.`,
      });
    }
  }

  const rawStates: StateNode[] = entries.map((e, idx) => {
    const mA = stateMapA.get(e.a)?.meaning ?? e.a;
    const mB = stateMapB.get(e.b)?.meaning ?? e.b;
    const isAcc = isAccPair(e.a, e.b);
    return {
      id: e.id,
      label: e.id,
      isInitial: idx === 0,
      isAccepting: isAcc,
      meaning: `Product state (${e.a}, ${e.b}): [${mA}] ∧ [${mB}] (${isAcc ? 'Accept' : 'Reject'}).`,
    };
  });

  const opWord =
    operator === 'AND' ? 'AND' : operator === 'OR' ? 'OR' : 'AND NOT';

  const rawSpec: AutomatonSpec = {
    id: `dfa-product-${Date.now()}`,
    title: `Product DFA: (${dfaA.requiredCondition}) ${opWord} (${dfaB.requiredCondition})`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states: rawStates,
    initialState: 'q0',
    acceptingStates: rawStates.filter((s) => s.isAccepting).map((s) => s.id),
    transitions: rawTransitions,
    problemStatement:
      problemStatement ||
      `Construct a DFA combining (${dfaA.requiredCondition}) ${opWord} (${dfaB.requiredCondition}).`,
    understanding: `Simultaneously track both conditions using the Cartesian product of their deterministic state machines (${dfaA.states.length} × ${dfaB.states.length} theoretical pairs, ${rawStates.length} reachable).`,
    mathInterpretation: `Let M₁ track (${dfaA.requiredCondition}) with ${dfaA.states.length} states and M₂ track (${dfaB.requiredCondition}) with ${dfaB.states.length} states. Their product automaton M = M₁ × M₂ has reachable states Q ⊆ Q₁ × Q₂ with accepting set ${operator === 'AND' ? 'F₁ × F₂' : operator === 'OR' ? '(F₁ × Q₂) ∪ (Q₁ × F₂)' : 'F₁ × (Q₂ \\ F₂)'}.`,
    constructionRationale: `Reachable product construction generates ${rawStates.length} pair states starting from (${dfaA.initialState}, ${dfaB.initialState}).`,
    requiredCondition: `(${dfaA.requiredCondition}) ${opWord} (${dfaB.requiredCondition})`,
    acceptingCondition: `Accept when the active state satisfies both product acceptance conditions.`,
    conclusion: `The product DFA evaluates both conditions in lockstep over Σ = {${alphabet.join(', ')}}.`,
    sampleStrings: [],
  };

  const { minimized, wasMinimized, mergedGroupSummary } = analyzeMinimization(rawSpec);
  const finalSpec = wasMinimized ? minimized : rawSpec;

  const productDerivation: ProductDerivation = {
    operator,
    components: [dfaA.requiredCondition, dfaB.requiredCondition],
    originalStateCount: rawStates.length,
    finalStateCount: finalSpec.states.length,
    wasMinimized,
    minimizationNote: wasMinimized
      ? `Original reachable product DFA had ${rawStates.length} states. Hopcroft minimization merged equivalent states (${mergedGroupSummary}) into ${finalSpec.states.length} minimal states.`
      : `Original reachable product DFA has ${rawStates.length} states; table-filling equivalence partitioning confirms all ${rawStates.length} states are pairwise distinguishable (already minimal).`,
  };

  finalSpec.productDerivation = productDerivation;
  if (wasMinimized) {
    finalSpec.constructionRationale = `Reachable product construction generates ${rawStates.length} pair states starting from (${dfaA.initialState}, ${dfaB.initialState}), minimized via Hopcroft's algorithm to ${finalSpec.states.length} equivalence classes.`;
  }

  // Build verified sample strings across candidate short words
  finalSpec.sampleStrings = generateVerifiedSamples(finalSpec);
  return finalSpec;
}

export function buildComplementDFA(
  dfa: AutomatonSpec,
  problemStatement?: string
): AutomatonSpec {
  const accSet = new Set(dfa.acceptingStates);
  const newStates = dfa.states.map((s) => {
    const newAcc = !accSet.has(s.id);
    return {
      ...s,
      isAccepting: newAcc,
      meaning: `${s.meaning} [Complement: ${newAcc ? 'Accept' : 'Reject'}]`,
    };
  });
  const acceptingStates = newStates.filter((s) => s.isAccepting).map((s) => s.id);

  const spec: AutomatonSpec = {
    ...dfa,
    id: `dfa-not-${Date.now()}`,
    title: `Complement DFA: ¬(${dfa.requiredCondition})`,
    states: newStates,
    acceptingStates,
    problemStatement:
      problemStatement || `Construct a DFA accepting ¬(${dfa.requiredCondition}).`,
    understanding: `Invert acceptance status of every state in the complete DFA for (${dfa.requiredCondition}) so strings fail the original condition iff they are accepted.`,
    mathInterpretation: `Applying DFA complementation F' = Q \\ F flips accepting states from {${dfa.acceptingStates.join(', ')}} to {${acceptingStates.join(', ')}}.`,
    requiredCondition: `¬(${dfa.requiredCondition})`,
    acceptingCondition:
      acceptingStates.length > 0
        ? `Accept when computation finishes in F' = {${acceptingStates.join(', ')}}.`
        : `No state satisfies ¬(${dfa.requiredCondition}) (F' = ∅).`,
    conclusion: `Complementing the complete DFA produces an exact recognizer for ¬(${dfa.requiredCondition}).`,
    productDerivation: {
      operator: 'COMPLEMENT',
      components: [dfa.requiredCondition],
      originalStateCount: newStates.length,
      finalStateCount: newStates.length,
      wasMinimized: false,
      minimizationNote: `Complemented ${newStates.length}-state complete DFA via F' = Q \\ F.`,
    },
    sampleStrings: [],
  };
  spec.sampleStrings = generateVerifiedSamples(spec);
  return spec;
}

export function generateVerifiedSamples(spec: AutomatonSpec): SampleString[] {
  const candidates: string[] = [''];
  const alpha = spec.alphabet;
  for (let len = 1; len <= Math.min(4, alpha.length <= 2 ? 4 : 3); len++) {
    const queue = [''];
    for (let i = 0; i < len; i++) {
      const nextQ: string[] = [];
      for (const prefix of queue) {
        for (const sym of alpha) {
          nextQ.push(prefix + sym);
        }
      }
      queue.splice(0, queue.length, ...nextQ);
    }
    candidates.push(...queue.slice(0, 12));
  }

  // Simulate without circular import by running local lightweight step evaluation
  const accepts = (w: string): boolean => {
    const accSet = new Set(spec.acceptingStates);
    if (spec.type === 'DFA') {
      let curr = spec.initialState;
      for (const ch of w) {
        const tr = spec.transitions.find((t) => t.from === curr && t.symbol === ch);
        if (!tr) return false;
        curr = tr.to;
      }
      return accSet.has(curr);
    }
    const epsClosure = (seed: string[]): Set<string> => {
      const vis = new Set(seed);
      const q = [...seed];
      while (q.length > 0) {
        const c = q.shift()!;
        for (const t of spec.transitions) {
          if (t.from === c && t.symbol === EPSILON && !vis.has(t.to)) {
            vis.add(t.to);
            q.push(t.to);
          }
        }
      }
      return vis;
    };
    let active = epsClosure([spec.initialState]);
    for (const ch of w) {
      const direct: string[] = [];
      for (const st of active) {
        for (const t of spec.transitions) {
          if (t.from === st && t.symbol === ch) direct.push(t.to);
        }
      }
      active = epsClosure(direct);
    }
    for (const st of active) if (accSet.has(st)) return true;
    return false;
  };

  const acceptedSamples: SampleString[] = [];
  const rejectedSamples: SampleString[] = [];

  for (const w of candidates) {
    const ok = accepts(w);
    if (ok && acceptedSamples.length < 2) {
      acceptedSamples.push({
        input: w,
        expected: true,
        note: `String ${w === '' ? 'ε' : `'${w}'`} satisfies ${spec.requiredCondition}.`,
      });
    } else if (!ok && rejectedSamples.length < 2) {
      rejectedSamples.push({
        input: w,
        expected: false,
        note: `String ${w === '' ? 'ε' : `'${w}'`} does not satisfy ${spec.requiredCondition}.`,
      });
    }
    if (acceptedSamples.length >= 2 && rejectedSamples.length >= 2) break;
  }

  return [...acceptedSamples, ...rejectedSamples];
}

// ============================================================================
// ADVANCED NFA COMBINATORS (Union, Concatenation, Kleene Star, Product, Regex)
// ============================================================================

function renumberNFA(
  rawStates: StateNode[],
  initialState: string,
  acceptingStates: string[],
  rawTransitions: Transition[]
): {
  states: StateNode[];
  initialState: string;
  acceptingStates: string[];
  transitions: Transition[];
} {
  // BFS order from initialState so q0, q1, q2... match left-to-right discovery
  const order: string[] = [initialState];
  const seen = new Set<string>([initialState]);
  const q = [initialState];

  while (q.length > 0) {
    const curr = q.shift()!;
    for (const t of rawTransitions) {
      if (t.from === curr && !seen.has(t.to)) {
        seen.add(t.to);
        order.push(t.to);
        q.push(t.to);
      }
    }
  }
  for (const s of rawStates) {
    if (!seen.has(s.id)) {
      seen.add(s.id);
      order.push(s.id);
    }
  }

  const rename = new Map<string, string>();
  order.forEach((oldId, idx) => rename.set(oldId, `q${idx}`));

  const oldMap = new Map(rawStates.map((s) => [s.id, s]));
  const accSet = new Set(acceptingStates);

  const states: StateNode[] = order.map((oldId, idx) => {
    const orig = oldMap.get(oldId)!;
    const newId = `q${idx}`;
    return {
      ...orig,
      id: newId,
      label: newId,
      isInitial: idx === 0,
      isAccepting: accSet.has(oldId),
    };
  });

  const transitions: Transition[] = rawTransitions.map((t) => {
    const fromNew = rename.get(t.from)!;
    const toNew = rename.get(t.to)!;
    return {
      from: fromNew,
      symbol: t.symbol,
      to: toNew,
      reason: t.reason,
    };
  });

  return {
    states,
    initialState: 'q0',
    acceptingStates: states.filter((s) => s.isAccepting).map((s) => s.id),
    transitions,
  };
}

function namespaceAutomaton(
  spec: AutomatonSpec,
  prefix: string
): {
  states: StateNode[];
  initialState: string;
  acceptingStates: string[];
  transitions: Transition[];
} {
  const mapId = (id: string) => `${prefix}_${id}`;
  return {
    states: spec.states.map((s) => ({
      ...s,
      id: mapId(s.id),
      label: mapId(s.id),
    })),
    initialState: mapId(spec.initialState),
    acceptingStates: spec.acceptingStates.map(mapId),
    transitions: spec.transitions.map((t) => ({
      ...t,
      from: mapId(t.from),
      to: mapId(t.to),
    })),
  };
}

export function buildUnionNFA(
  nfaA: AutomatonSpec,
  nfaB: AutomatonSpec,
  problemStatement?: string
): AutomatonSpec {
  const alphabet = Array.from(new Set([...nfaA.alphabet, ...nfaB.alphabet]));
  const a = namespaceAutomaton(nfaA, 'A');
  const b = namespaceAutomaton(nfaB, 'B');

  const startId = 'START';
  const rawStates: StateNode[] = [
    {
      id: startId,
      label: startId,
      isInitial: true,
      isAccepting: false,
      meaning: `Initial hub state branching via ε-transitions to either (${nfaA.requiredCondition}) or (${nfaB.requiredCondition}).`,
    },
    ...a.states.map((s) => ({ ...s, isInitial: false })),
    ...b.states.map((s) => ({ ...s, isInitial: false })),
  ];

  const rawTransitions: Transition[] = [
    {
      from: startId,
      symbol: EPSILON,
      to: a.initialState,
      reason: `Non-deterministically take ε-branch to machine M₁ (${nfaA.requiredCondition}).`,
    },
    {
      from: startId,
      symbol: EPSILON,
      to: b.initialState,
      reason: `Non-deterministically take ε-branch to machine M₂ (${nfaB.requiredCondition}).`,
    },
    ...a.transitions,
    ...b.transitions,
  ];

  const norm = renumberNFA(
    rawStates,
    startId,
    [...a.acceptingStates, ...b.acceptingStates],
    rawTransitions
  );

  const spec: AutomatonSpec = {
    id: `nfa-union-${Date.now()}`,
    title: `ε-NFA for Union: (${nfaA.requiredCondition}) ∪ (${nfaB.requiredCondition})`,
    type: 'NFA',
    alphabet,
    hasEpsilon: true,
    states: norm.states,
    initialState: norm.initialState,
    acceptingStates: norm.acceptingStates,
    transitions: norm.transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA accepting (${nfaA.requiredCondition}) OR (${nfaB.requiredCondition}).`,
    understanding: `Construct separate sub-automata for each language branch and join them from a shared initial state via ε-transitions.`,
    mathInterpretation: `Regular language union L = L₁ ∪ L₂ via standard ε-NFA construction: q0 branches with ε-moves into both sub-automata M₁ and M₂, accepting if either branch reaches an accepting state.`,
    constructionRationale: `Combined union requires ${norm.states.length} states (1 initial ε-branching hub + ${nfaA.states.length} states for L₁ + ${nfaB.states.length} states for L₂).`,
    productDerivation: {
      operator: 'UNION',
      components: [nfaA.requiredCondition, nfaB.requiredCondition],
      originalStateCount: norm.states.length,
      finalStateCount: norm.states.length,
      wasMinimized: false,
      minimizationNote: `Thompson/ε-NFA union preserves separate computation paths via non-deterministic ε-branching.`,
    },
    requiredCondition: `(${nfaA.requiredCondition}) ∨ (${nfaB.requiredCondition})`,
    acceptingCondition: `Accept if any active ε-closure path terminates in F = {${norm.acceptingStates.join(', ')}}.`,
    conclusion: `The resulting ${norm.states.length}-state ε-NFA accepts every string in L₁ ∪ L₂ through parallel non-deterministic branches.`,
    sampleStrings: [],
  };
  spec.sampleStrings = generateVerifiedSamples(spec);
  return spec;
}

export function buildConcatNFA(
  nfaA: AutomatonSpec,
  nfaB: AutomatonSpec,
  problemStatement?: string
): AutomatonSpec {
  const alphabet = Array.from(new Set([...nfaA.alphabet, ...nfaB.alphabet]));
  const a = namespaceAutomaton(nfaA, 'A');
  const b = namespaceAutomaton(nfaB, 'B');

  const rawStates: StateNode[] = [
    ...a.states.map((s) => ({
      ...s,
      isAccepting: false,
      meaning: a.acceptingStates.includes(s.id)
        ? `End of first component (${nfaA.requiredCondition}); connects via ε to second component.`
        : s.meaning,
    })),
    ...b.states.map((s) => ({ ...s, isInitial: false })),
  ];

  const bridgeTransitions: Transition[] = a.acceptingStates.map((accId) => ({
    from: accId,
    symbol: EPSILON,
    to: b.initialState,
    reason: `When first segment satisfies (${nfaA.requiredCondition}), take ε-transition into second component (${nfaB.requiredCondition}).`,
  }));

  const norm = renumberNFA(
    rawStates,
    a.initialState,
    b.acceptingStates,
    [...a.transitions, ...bridgeTransitions, ...b.transitions]
  );

  const spec: AutomatonSpec = {
    id: `nfa-concat-${Date.now()}`,
    title: `ε-NFA for Concatenation: (${nfaA.requiredCondition}) · (${nfaB.requiredCondition})`,
    type: 'NFA',
    alphabet,
    hasEpsilon: true,
    states: norm.states,
    initialState: norm.initialState,
    acceptingStates: norm.acceptingStates,
    transitions: norm.transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA for the concatenation (${nfaA.requiredCondition}) followed by (${nfaB.requiredCondition}).`,
    understanding: `Strings split into u·v where u belongs to the first language and v belongs to the second.`,
    mathInterpretation: `Regular language concatenation L = L₁ · L₂ bridges every accepting state of M₁ to the initial state of M₂ using ε-transitions so the split point is guessed non-deterministically.`,
    constructionRationale: `${norm.states.length} states (${nfaA.states.length} from L₁ chained by ε-bridges to ${nfaB.states.length} from L₂).`,
    productDerivation: {
      operator: 'CONCAT',
      components: [nfaA.requiredCondition, nfaB.requiredCondition],
      originalStateCount: norm.states.length,
      finalStateCount: norm.states.length,
      wasMinimized: false,
      minimizationNote: `ε-NFA concatenation guesses the exact boundary between u ∈ L₁ and v ∈ L₂ via ε-bridges.`,
    },
    requiredCondition: `w = u·v where u ∈ (${nfaA.requiredCondition}) and v ∈ (${nfaB.requiredCondition})`,
    acceptingCondition: `Accept when any active path reaches F = {${norm.acceptingStates.join(', ')}}.`,
    conclusion: `The ${norm.states.length}-state ε-NFA recognizes L₁ · L₂ without requiring manual prefix-boundary guesswork.`,
    sampleStrings: [],
  };
  spec.sampleStrings = generateVerifiedSamples(spec);
  return spec;
}

export function buildKleeneStarNFA(
  inner: AutomatonSpec,
  plusOnly: boolean = false,
  problemStatement?: string
): AutomatonSpec {
  const a = namespaceAutomaton(inner, 'K');
  const startId = 'STAR_START';
  const endId = 'STAR_END';

  const rawStates: StateNode[] = [
    {
      id: startId,
      label: startId,
      isInitial: true,
      isAccepting: !plusOnly,
      meaning: plusOnly
        ? `Initial hub entering (${inner.requiredCondition})+ (at least 1 repetition).`
        : `Initial hub for Kleene star (${inner.requiredCondition})* (accepts ε via 0 repetitions).`,
    },
    ...a.states.map((s) => ({ ...s, isInitial: false, isAccepting: false })),
    {
      id: endId,
      label: endId,
      isInitial: false,
      isAccepting: true,
      meaning: `Accepting state after completing repetition(s) of (${inner.requiredCondition}).`,
    },
  ];

  const rawTransitions: Transition[] = [
    {
      from: startId,
      symbol: EPSILON,
      to: a.initialState,
      reason: `Enter first iteration of (${inner.requiredCondition}) via ε-transition.`,
    },
    ...(!plusOnly
      ? [
          {
            from: startId,
            symbol: EPSILON,
            to: endId,
            reason: `Bypass loop via ε-transition to accept empty string (0 repetitions).`,
          },
        ]
      : []),
    ...a.transitions,
    ...a.acceptingStates.flatMap((accId) => [
      {
        from: accId,
        symbol: EPSILON,
        to: a.initialState,
        reason: `Loop back via ε-transition to repeat (${inner.requiredCondition}) one more time.`,
      },
      {
        from: accId,
        symbol: EPSILON,
        to: endId,
        reason: `Exit repetition loop via ε-transition to accepting state.`,
      },
    ]),
  ];

  const norm = renumberNFA(rawStates, startId, [endId], rawTransitions);
  const opSym = plusOnly ? '+' : '*';
  const spec: AutomatonSpec = {
    id: `nfa-star-${Date.now()}`,
    title: `ε-NFA for Kleene ${plusOnly ? 'Plus' : 'Star'}: (${inner.requiredCondition})${opSym}`,
    type: 'NFA',
    alphabet: inner.alphabet,
    hasEpsilon: true,
    states: norm.states,
    initialState: norm.initialState,
    acceptingStates: norm.acceptingStates,
    transitions: norm.transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA for (${inner.requiredCondition})${opSym}.`,
    understanding: plusOnly
      ? `Accept one or more concatenated repetitions of strings matching (${inner.requiredCondition}).`
      : `Accept zero or more concatenated repetitions (including ε) of strings matching (${inner.requiredCondition}).`,
    mathInterpretation: `Thompson ${plusOnly ? 'Kleene Plus (L⁺)' : 'Kleene Star (L*)'} construction links accepting states of the inner automaton back to its start state with ε-transitions${plusOnly ? '' : ' and provides an ε-bypass for empty input'}.`,
    constructionRationale: `${norm.states.length} states wrap the ${inner.states.length}-state inner automaton with entry/exit ε-arcs.`,
    productDerivation: {
      operator: 'STAR',
      components: [inner.requiredCondition],
      originalStateCount: norm.states.length,
      finalStateCount: norm.states.length,
      wasMinimized: false,
      minimizationNote: `Standard ε-NFA ${plusOnly ? 'Kleene Plus' : 'Kleene Star'} wrapper preserving exact repetition semantics.`,
    },
    requiredCondition: `(${inner.requiredCondition})${opSym}`,
    acceptingCondition: `Accept when any computation path is in {${norm.acceptingStates.join(', ')}} after ε-closure.`,
    conclusion: `The ${norm.states.length}-state ε-NFA accepts ${plusOnly ? 'all 1+ repetitions' : 'ε and all repetitions'} of (${inner.requiredCondition}).`,
    sampleStrings: [],
  };
  spec.sampleStrings = generateVerifiedSamples(spec);
  return spec;
}

/**
 * Product intersection of two NFAs (supports epsilon transitions cleanly):
 * - On symbol a ∈ Σ: transition (p, q) -> (p', q') if p -a-> p' and q -a-> q'
 * - On ε: transition (p, q) -> (p', q) if p -ε-> p', and (p, q) -> (p, q') if q -ε-> q'
 */
export function buildProductNFA(
  nfaA: AutomatonSpec,
  nfaB: AutomatonSpec,
  problemStatement?: string
): AutomatonSpec {
  const alphabet = Array.from(new Set([...nfaA.alphabet, ...nfaB.alphabet]));
  const mapA = new Map(nfaA.states.map((s) => [s.id, s]));
  const mapB = new Map(nfaB.states.map((s) => [s.id, s]));
  const accA = new Set(nfaA.acceptingStates);
  const accB = new Set(nfaB.acceptingStates);

  const pairToId = new Map<string, string>();
  const pairs: { a: string; b: string; id: string }[] = [];
  const queue: { a: string; b: string; id: string }[] = [];

  const getOrAdd = (a: string, b: string): string => {
    const key = `${a}|${b}`;
    const existing = pairToId.get(key);
    if (existing) return existing;
    const id = `q${pairs.length}`;
    const entry = { a, b, id };
    pairToId.set(key, id);
    pairs.push(entry);
    queue.push(entry);
    return id;
  };

  getOrAdd(nfaA.initialState, nfaB.initialState);
  const transitions: Transition[] = [];
  const transSeen = new Set<string>();

  const pushUnique = (tr: Transition) => {
    const k = `${tr.from}|${tr.symbol}|${tr.to}`;
    if (!transSeen.has(k)) {
      transSeen.add(k);
      transitions.push(tr);
    }
  };

  while (queue.length > 0) {
    const curr = queue.shift()!;
    // Synchronized symbol moves
    for (const sym of alphabet) {
      const outsA = nfaA.transitions.filter((t) => t.from === curr.a && t.symbol === sym);
      const outsB = nfaB.transitions.filter((t) => t.from === curr.b && t.symbol === sym);
      for (const ta of outsA) {
        for (const tb of outsB) {
          const toId = getOrAdd(ta.to, tb.to);
          pushUnique({
            from: curr.id,
            symbol: sym,
            to: toId,
            reason: `On '${sym}', M₁ steps ${curr.a} → ${ta.to} and M₂ steps ${curr.b} → ${tb.to}.`,
          });
        }
      }
    }
    // Asynchronous epsilon moves
    for (const ta of nfaA.transitions.filter((t) => t.from === curr.a && t.symbol === EPSILON)) {
      const toId = getOrAdd(ta.to, curr.b);
      pushUnique({
        from: curr.id,
        symbol: EPSILON,
        to: toId,
        reason: `M₁ advances via ε-transition ${curr.a} → ${ta.to} while M₂ stays at ${curr.b}.`,
      });
    }
    for (const tb of nfaB.transitions.filter((t) => t.from === curr.b && t.symbol === EPSILON)) {
      const toId = getOrAdd(curr.a, tb.to);
      pushUnique({
        from: curr.id,
        symbol: EPSILON,
        to: toId,
        reason: `M₂ advances via ε-transition ${curr.b} → ${tb.to} while M₁ stays at ${curr.a}.`,
      });
    }
  }

  const states: StateNode[] = pairs.map((p, idx) => {
    const isAcc = accA.has(p.a) && accB.has(p.b);
    return {
      id: p.id,
      label: p.id,
      isInitial: idx === 0,
      isAccepting: isAcc,
      meaning: `NFA product pair (${p.a}, ${p.b}): [${mapA.get(p.a)?.meaning ?? p.a}] ∧ [${mapB.get(p.b)?.meaning ?? p.b}].`,
    };
  });

  const spec: AutomatonSpec = {
    id: `nfa-product-${Date.now()}`,
    title: `Product NFA: (${nfaA.requiredCondition}) ∧ (${nfaB.requiredCondition})`,
    type: 'NFA',
    alphabet,
    hasEpsilon: transitions.some((t) => t.symbol === EPSILON),
    states,
    initialState: 'q0',
    acceptingStates: states.filter((s) => s.isAccepting).map((s) => s.id),
    transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA accepting strings satisfying (${nfaA.requiredCondition}) AND (${nfaB.requiredCondition}).`,
    understanding: `Synchronizes non-deterministic branches of both automata via NFA product construction so a path accepts only when both components accept.`,
    mathInterpretation: `Product NFA M₁ × M₂ steps both coordinates simultaneously on Σ and allows independent ε-moves when either component has ε-transitions.`,
    constructionRationale: `Reachable NFA product graph contains ${states.length} pair states.`,
    productDerivation: {
      operator: 'AND',
      components: [nfaA.requiredCondition, nfaB.requiredCondition],
      originalStateCount: states.length,
      finalStateCount: states.length,
      wasMinimized: false,
      minimizationNote: `Product NFA retains exact non-deterministic branching across both constraints.`,
    },
    requiredCondition: `(${nfaA.requiredCondition}) ∧ (${nfaB.requiredCondition})`,
    acceptingCondition: `Accept when any active computation path reaches F₁ × F₂ = {${states.filter((s) => s.isAccepting).map((s) => s.id).join(', ')}}.`,
    conclusion: `The ${states.length}-state product NFA recognizes the intersection of both regular languages.`,
    sampleStrings: [],
  };
  spec.sampleStrings = generateVerifiedSamples(spec);
  return spec;
}

// ============================================================================
// REGULAR EXPRESSION -> THOMPSON ε-NFA COMPILER
// Supports: literals, ε, | / +, concatenation, *, ^+ / +, ?, parentheses ()
// ============================================================================

type RegexAst =
  | { kind: 'empty' } // ε
  | { kind: 'literal'; ch: string }
  | { kind: 'union'; left: RegexAst; right: RegexAst }
  | { kind: 'concat'; left: RegexAst; right: RegexAst }
  | { kind: 'star'; child: RegexAst }
  | { kind: 'plus'; child: RegexAst }
  | { kind: 'opt'; child: RegexAst };

export function parseRegexAst(raw: string): RegexAst | null {
  const cleaned = raw.replace(/\s+/g, '');
  if (!cleaned) return null;

  let pos = 0;

  const peek = () => cleaned[pos];
  const consume = () => cleaned[pos++];

  const parseUnion = (): RegexAst | null => {
    let left = parseConcat();
    if (!left) return null;
    while (peek() === '|' || peek() === '+') {
      // Binary union operator (in TOC regexes a+b means union; postfix + handled in postfix)
      consume();
      const right = parseConcat();
      if (!right) return null;
      left = { kind: 'union', left, right };
    }
    return left;
  };

  const parseConcat = (): RegexAst | null => {
    const items: RegexAst[] = [];
    while (pos < cleaned.length) {
      const ch = peek();
      if (ch === ')' || ch === '|' || ch === '+') break;
      if (ch === '·' || ch === '.') {
        consume();
        continue;
      }
      const atom = parsePostfix();
      if (!atom) return null;
      items.push(atom);
    }
    if (items.length === 0) return { kind: 'empty' };
    return items.reduce((acc, cur) => ({ kind: 'concat', left: acc, right: cur }));
  };

  const parsePostfix = (): RegexAst | null => {
    let base = parsePrimary();
    if (!base) return null;
    while (pos < cleaned.length) {
      const ch = peek();
      if (ch === '*') {
        consume();
        base = { kind: 'star', child: base };
      } else if (ch === '?') {
        consume();
        base = { kind: 'opt', child: base };
      } else if (ch === '⁺') {
        consume();
        base = { kind: 'plus', child: base };
      } else if (
        ch === '+' &&
        (pos + 1 >= cleaned.length || cleaned[pos + 1] === ')' || cleaned[pos + 1] === '|')
      ) {
        consume();
        base = { kind: 'plus', child: base };
      } else {
        break;
      }
    }
    return base;
  };

  const parsePrimary = (): RegexAst | null => {
    const ch = peek();
    if (!ch) return null;
    if (ch === '(') {
      consume();
      const inner = parseUnion();
      if (!inner || peek() !== ')') return null;
      consume();
      return inner;
    }
    if (ch === EPSILON || ch === 'ϵ' || ch === 'λ') {
      consume();
      return { kind: 'empty' };
    }
    if (/^[a-zA-Z0-9]$/.test(ch)) {
      consume();
      return { kind: 'literal', ch };
    }
    return null;
  };

  const ast = parseUnion();
  if (!ast || pos !== cleaned.length) return null;
  return ast;
}

function astToAlphabet(node: RegexAst, set: Set<string>) {
  switch (node.kind) {
    case 'literal':
      set.add(node.ch);
      break;
    case 'union':
    case 'concat':
      astToAlphabet(node.left, set);
      astToAlphabet(node.right, set);
      break;
    case 'star':
    case 'plus':
    case 'opt':
      astToAlphabet(node.child, set);
      break;
    case 'empty':
      break;
  }
}

export function buildRegexNFA(
  regexText: string,
  explicitAlphabet?: string[],
  problemStatement?: string
): AutomatonSpec | null {
  const ast = parseRegexAst(regexText);
  if (!ast) return null;

  const inferredSet = new Set<string>(explicitAlphabet ?? []);
  astToAlphabet(ast, inferredSet);
  const alphabet = Array.from(inferredSet);
  if (alphabet.length === 0) return null;

  let counter = 0;
  const newNode = () => `n${counter++}`;

  interface Frag {
    start: string;
    end: string;
    transitions: Transition[];
    meanings: Map<string, string>;
  }

  const compile = (node: RegexAst): Frag => {
    if (node.kind === 'empty') {
      const s = newNode();
      const e = newNode();
      return {
        start: s,
        end: e,
        transitions: [{ from: s, symbol: EPSILON, to: e, reason: `Match empty string ε.` }],
        meanings: new Map([
          [s, 'Entry state for ε branch.'],
          [e, 'Exit state after ε.'],
        ]),
      };
    }
    if (node.kind === 'literal') {
      const s = newNode();
      const e = newNode();
      return {
        start: s,
        end: e,
        transitions: [
          {
            from: s,
            symbol: node.ch,
            to: e,
            reason: `Consume literal symbol '${node.ch}'.`,
          },
        ],
        meanings: new Map([
          [s, `Expecting symbol '${node.ch}'.`],
          [e, `Matched symbol '${node.ch}'.`],
        ]),
      };
    }
    if (node.kind === 'concat') {
      const a = compile(node.left);
      const b = compile(node.right);
      const meanings = new Map([...a.meanings, ...b.meanings]);
      return {
        start: a.start,
        end: b.end,
        transitions: [
          ...a.transitions,
          {
            from: a.end,
            symbol: EPSILON,
            to: b.start,
            reason: `Concatenation ε-bridge to next regular sub-expression.`,
          },
          ...b.transitions,
        ],
        meanings,
      };
    }
    if (node.kind === 'union') {
      const s = newNode();
      const e = newNode();
      const a = compile(node.left);
      const b = compile(node.right);
      const meanings = new Map([...a.meanings, ...b.meanings]);
      meanings.set(s, 'Non-deterministic union fork via ε-transitions.');
      meanings.set(e, 'Union branch merge state.');
      return {
        start: s,
        end: e,
        transitions: [
          { from: s, symbol: EPSILON, to: a.start, reason: `Enter first union alternative.` },
          { from: s, symbol: EPSILON, to: b.start, reason: `Enter second union alternative.` },
          ...a.transitions,
          ...b.transitions,
          { from: a.end, symbol: EPSILON, to: e, reason: `Merge first union alternative.` },
          { from: b.end, symbol: EPSILON, to: e, reason: `Merge second union alternative.` },
        ],
        meanings,
      };
    }
    if (node.kind === 'star' || node.kind === 'plus') {
      const s = newNode();
      const e = newNode();
      const inner = compile(node.child);
      const meanings = new Map(inner.meanings);
      meanings.set(s, `Entry hub for ${node.kind === 'star' ? 'Kleene star (*)' : 'Kleene plus (+)'}.`);
      meanings.set(e, `Exit hub after ${node.kind === 'star' ? 'Kleene star (*)' : 'Kleene plus (+)'}.`);
      const transitions: Transition[] = [
        { from: s, symbol: EPSILON, to: inner.start, reason: `Enter repeated pattern.` },
        ...(node.kind === 'star'
          ? [{ from: s, symbol: EPSILON, to: e, reason: `Bypass pattern via ε (0 repetitions).` }]
          : []),
        ...inner.transitions,
        { from: inner.end, symbol: EPSILON, to: inner.start, reason: `Repeat pattern via ε loopback.` },
        { from: inner.end, symbol: EPSILON, to: e, reason: `Finish repetition via ε exit.` },
      ];
      return { start: s, end: e, transitions, meanings };
    }
    // opt (?)
    const s = newNode();
    const e = newNode();
    const inner = compile(node.child);
    const meanings = new Map(inner.meanings);
    meanings.set(s, 'Optional (?) fork.');
    meanings.set(e, 'Optional (?) merge.');
    return {
      start: s,
      end: e,
      transitions: [
        { from: s, symbol: EPSILON, to: inner.start, reason: `Take optional branch.` },
        { from: s, symbol: EPSILON, to: e, reason: `Skip optional branch via ε.` },
        ...inner.transitions,
        { from: inner.end, symbol: EPSILON, to: e, reason: `Finish optional branch.` },
      ],
      meanings,
    };
  };

  const frag = compile(ast);
  const rawStates: StateNode[] = Array.from(frag.meanings.entries()).map(([id, meaning]) => ({
    id,
    label: id,
    isInitial: id === frag.start,
    isAccepting: id === frag.end,
    meaning:
      id === frag.end
        ? `Accepting state: complete match for regular expression ${regexText}.`
        : meaning,
  }));

  const norm = renumberNFA(rawStates, frag.start, [frag.end], frag.transitions);

  const spec: AutomatonSpec = {
    id: `nfa-regex-${Date.now()}`,
    title: `ε-NFA for Regular Expression ${regexText}`,
    type: 'NFA',
    alphabet,
    hasEpsilon: norm.transitions.some((t) => t.symbol === EPSILON),
    states: norm.states,
    initialState: norm.initialState,
    acceptingStates: norm.acceptingStates,
    transitions: norm.transitions,
    problemStatement:
      problemStatement || `Construct an NFA accepting the regular expression ${regexText}.`,
    understanding: `Compile the regular expression "${regexText}" into an exact ε-NFA using Thompson's structural rules for concatenation, union, and Kleene repetition.`,
    mathInterpretation: `Each operator in "${regexText}" translates compositionally into ε-linked NFA sub-graphs, guaranteeing exact language equivalence L(NFA) = L(${regexText}).`,
    constructionRationale: `Thompson construction yields ${norm.states.length} states numbered q0..q${norm.states.length - 1} in BFS discovery order.`,
    requiredCondition: `w ∈ L(${regexText})`,
    acceptingCondition: `Accept when any active ε-closure path finishes in {${norm.acceptingStates.join(', ')}}.`,
    conclusion: `The ${norm.states.length}-state ε-NFA accurately recognizes every string described by ${regexText}.`,
    sampleStrings: [],
  };
  spec.sampleStrings = generateVerifiedSamples(spec);
  return spec;
}

/**
 * Rabin-Scott Subset Construction: converts any NFA (with or without ε-transitions)
 * into an equivalent complete DFA, then applies Hopcroft minimization.
 */
export function convertNFAToDFA(
  nfa: AutomatonSpec,
  problemStatement?: string,
  maxSubsetStates: number = 36
): AutomatonSpec | null {
  const alphabet = [...nfa.alphabet];
  const nfaAccepting = new Set(nfa.acceptingStates);

  const epsClosure = (seeds: Iterable<string>): string[] => {
    const visited = new Set<string>();
    const stack: string[] = [];
    for (const s of seeds) {
      if (!visited.has(s)) {
        visited.add(s);
        stack.push(s);
      }
    }
    while (stack.length > 0) {
      const curr = stack.pop()!;
      for (const tr of nfa.transitions) {
        if (tr.from === curr && tr.symbol === EPSILON && !visited.has(tr.to)) {
          visited.add(tr.to);
          stack.push(tr.to);
        }
      }
    }
    return Array.from(visited).sort();
  };

  const move = (stateSet: string[], sym: string): string[] => {
    const next = new Set<string>();
    for (const s of stateSet) {
      for (const tr of nfa.transitions) {
        if (tr.from === s && tr.symbol === sym) {
          next.add(tr.to);
        }
      }
    }
    return epsClosure(next);
  };

  const keyOf = (subset: string[]) => (subset.length === 0 ? '∅' : subset.join(','));

  const startSet = epsClosure([nfa.initialState]);
  const subsetToId = new Map<string, string>();
  const subsetList: { id: string; members: string[] }[] = [];
  const queue: { id: string; members: string[] }[] = [];

  const getOrCreate = (members: string[]): string | null => {
    const key = keyOf(members);
    const existing = subsetToId.get(key);
    if (existing) return existing;
    if (subsetList.length >= maxSubsetStates) return null;
    const id = `q${subsetList.length}`;
    const entry = { id, members };
    subsetToId.set(key, id);
    subsetList.push(entry);
    queue.push(entry);
    return id;
  };

  getOrCreate(startSet);
  const rawTransitions: Transition[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLabel = curr.members.length > 0 ? `{${curr.members.join(', ')}}` : '∅';
    for (const sym of alphabet) {
      const nextMembers = move(curr.members, sym);
      const nextId = getOrCreate(nextMembers);
      if (!nextId) return null;
      const nextLabel = nextMembers.length > 0 ? `{${nextMembers.join(', ')}}` : '∅';
      rawTransitions.push({
        from: curr.id,
        symbol: sym,
        to: nextId,
        reason: `Subset transition δ(${currLabel}, '${sym}') = ε-closure(move) = ${nextLabel} → ${nextId}.`,
      });
    }
  }

  const rawStates: StateNode[] = subsetList.map((entry, idx) => {
    const isAcc = entry.members.some((m) => nfaAccepting.has(m));
    const subsetText = entry.members.length > 0 ? `{${entry.members.join(', ')}}` : '∅ (Dead State)';
    return {
      id: entry.id,
      label: entry.id,
      isInitial: idx === 0,
      isAccepting: isAcc,
      meaning: `Subset state ${subsetText}${isAcc ? ' — contains accepting NFA state' : ''}.`,
    };
  });

  const rawDfa: AutomatonSpec = {
    id: `dfa-subset-${Date.now()}`,
    title: nfa.title.replace(/^ε?-?NFA\b/i, 'DFA'),
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states: rawStates,
    initialState: 'q0',
    acceptingStates: rawStates.filter((s) => s.isAccepting).map((s) => s.id),
    transitions: rawTransitions,
    problemStatement: problemStatement || nfa.problemStatement,
    understanding: `${nfa.understanding} Determinized via Rabin-Scott subset construction into a complete DFA.`,
    mathInterpretation: `Subset construction maps each reachable ε-closed NFA state subset S ⊆ Q_N to a DFA state, yielding ${rawStates.length} reachable subset states.`,
    constructionRationale: `Determinized from ${nfa.states.length}-state NFA to ${rawStates.length} reachable subset states.`,
    requiredCondition: nfa.requiredCondition,
    acceptingCondition: `Accept when computation finishes in a subset containing an accepting NFA state.`,
    conclusion: `Subset construction followed by DFA minimization yields an exact deterministic recognizer for ${nfa.requiredCondition}.`,
    sampleStrings: [],
  };

  const { minimized, wasMinimized, mergedGroupSummary } = analyzeMinimization(rawDfa);
  const finalDfa = wasMinimized ? minimized : rawDfa;
  finalDfa.id = `dfa-det-${Date.now()}`;
  if (wasMinimized) {
    finalDfa.constructionRationale = `Subset construction produced ${rawStates.length} reachable states, minimized via Hopcroft's algorithm (${mergedGroupSummary}) down to ${finalDfa.states.length} minimal states.`;
    finalDfa.conclusion = `Determinizing the NFA and minimizing equivalent states produces the minimal ${finalDfa.states.length}-state DFA for ${nfa.requiredCondition}.`;
  }
  finalDfa.sampleStrings = generateVerifiedSamples(finalDfa);
  return finalDfa;
}

