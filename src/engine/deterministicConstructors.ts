import {
  buildComplementDFA,
  buildConcatNFA,
  buildKleeneStarNFA,
  buildLengthComparisonDFA,
  buildModularLengthDFA,
  buildProductDFA,
  buildProductNFA,
  buildRegexNFA,
  buildSymbolModCompareDFA,
  buildUnionNFA,
  collectModuli,
  compareNum,
  CompOp,
  convertNFAToDFA,
  lcm,
  lcmAll,
  LengthExprNode,
  opToMathSymbol,
} from './automataAlgebra';
import {
  AutomatonSpec,
  AutomatonType,
  EPSILON,
  ProblemCategory,
  ProblemInterpretation,
  SolveOutcome,
  StateNode,
  Transition,
} from './types';

function formatAlphabet(alphabet: string[]): string {
  return `{${alphabet.join(', ')}}`;
}

function longestSuffixPrefixLength(pattern: string, candidate: string): number {
  const maxLen = Math.min(pattern.length, candidate.length);
  for (let len = maxLen; len >= 1; len--) {
    if (candidate.endsWith(pattern.slice(0, len))) {
      return len;
    }
  }
  return 0;
}

export function buildEndsWithDFA(
  alphabet: string[],
  pattern: string,
  problemStatement?: string
): AutomatonSpec {
  const k = pattern.length;
  const states: StateNode[] = [];
  for (let i = 0; i <= k; i++) {
    const prefix = pattern.slice(0, i);
    states.push({
      id: `q${i}`,
      label: `q${i}`,
      isInitial: i === 0,
      isAccepting: i === k,
      meaning:
        i === 0
          ? `Initial state: no suffix of '${pattern}' has been matched yet.`
          : i === k
            ? `Accepting state: the most recent ${k} symbol(s) match '${pattern}'.`
            : `Matched suffix prefix '${prefix}' (${i} of ${k} symbols of '${pattern}').`,
    });
  }

  const transitions: Transition[] = [];
  for (let i = 0; i <= k; i++) {
    const currentMatched = pattern.slice(0, i);
    for (const sym of alphabet) {
      const candidate = currentMatched + sym;
      const nextIdx = longestSuffixPrefixLength(pattern, candidate);
      const nextPrefix = pattern.slice(0, nextIdx);
      transitions.push({
        from: `q${i}`,
        symbol: sym,
        to: `q${nextIdx}`,
        reason:
          nextIdx === k
            ? `Appending '${sym}' to '${currentMatched}' completes the suffix '${pattern}', reaching accepting state q${k}.`
            : nextIdx === 0
              ? `Appending '${sym}' to '${currentMatched || 'ε'}' shares no non-empty prefix with '${pattern}', returning to q0.`
              : `Appending '${sym}' leaves '${nextPrefix}' as the longest matched prefix of '${pattern}', moving to q${nextIdx}.`,
      });
    }
  }

  return {
    id: `dfa-ends-${pattern}`,
    title: `DFA accepting strings over ${formatAlphabet(alphabet)} ending with "${pattern}"`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates: [`q${k}`],
    transitions,
    problemStatement:
      problemStatement ||
      `Construct a DFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings ending with ${pattern}.`,
    understanding: `Scan input symbols left to right and accept if and only if the final ${k} symbol(s) equal "${pattern}".`,
    mathInterpretation: `Each state q_i (0 ≤ i ≤ ${k}) stores the longest prefix of "${pattern}" (length i) that is also a suffix of the input read so far.`,
    constructionRationale: `Suffix matching of length ${k} requires ${k + 1} states q0..q${k} using overlap fallback transitions.`,
    requiredCondition: `w ∈ Σ* such that w ends with "${pattern}"`,
    acceptingCondition: `Accept when computation finishes in state q${k}.`,
    conclusion: `The ${k + 1}-state DFA tracks the longest prefix of "${pattern}" matching a current suffix and accepts L = { w ∈ ${formatAlphabet(alphabet)}* | w ends with "${pattern}" }.`,
    sampleStrings: buildSuffixSamples(alphabet, pattern, 'ends'),
  };
}

export function buildEndsWithNFA(
  alphabet: string[],
  pattern: string,
  problemStatement?: string
): AutomatonSpec {
  const k = pattern.length;
  const states: StateNode[] = [];
  for (let i = 0; i <= k; i++) {
    states.push({
      id: `q${i}`,
      label: `q${i}`,
      isInitial: i === 0,
      isAccepting: i === k,
      meaning:
        i === 0
          ? `Initial state: consumes arbitrary prefix over Σ before guessing the start of '${pattern}'.`
          : i === k
            ? `Accepting state: completed reading '${pattern}' at the end of input.`
            : `Matched ${i} symbol(s) ('${pattern.slice(0, i)}') of trailing '${pattern}'.`,
    });
  }

  const transitions: Transition[] = [];
  for (const sym of alphabet) {
    transitions.push({
      from: 'q0',
      symbol: sym,
      to: 'q0',
      reason: `Stay in q0 on '${sym}' to absorb prefix symbols before guessing suffix '${pattern}'.`,
    });
  }
  for (let i = 0; i < k; i++) {
    const sym = pattern[i];
    transitions.push({
      from: `q${i}`,
      symbol: sym,
      to: `q${i + 1}`,
      reason:
        i === 0
          ? `Non-deterministically guess that '${sym}' starts the final suffix '${pattern}'.`
          : `Advance along suffix '${pattern}' on '${sym}' from q${i} to q${i + 1}.`,
    });
  }

  return {
    id: `nfa-ends-${pattern}`,
    title: `NFA accepting strings over ${formatAlphabet(alphabet)} ending with "${pattern}"`,
    type: 'NFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates: [`q${k}`],
    transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings ending with ${pattern}.`,
    understanding: `Stay in q0 on any prefix and branch non-deterministically into the ${k}-step path matching "${pattern}" at the end.`,
    mathInterpretation: `NFA directly implements regular expression Σ*${pattern} using non-deterministic branching out of q0.`,
    constructionRationale: `${k + 1} states q0..q${k} with prefix loop on q0 and linear suffix chain.`,
    requiredCondition: `w ∈ Σ* ending with "${pattern}"`,
    acceptingCondition: `At least one computation path ends in q${k} with no remaining input.`,
    conclusion: `Premature branches terminate at dead ends, while the branch started ${k} symbols before the end reaches accepting state q${k}.`,
    sampleStrings: buildSuffixSamples(alphabet, pattern, 'ends'),
  };
}

export function buildStartsWithDFA(
  alphabet: string[],
  pattern: string,
  problemStatement?: string
): AutomatonSpec {
  const k = pattern.length;
  const states: StateNode[] = [];
  for (let i = 0; i <= k; i++) {
    states.push({
      id: `q${i}`,
      label: `q${i}`,
      isInitial: i === 0,
      isAccepting: i === k,
      meaning:
        i === 0
          ? `Initial state: expecting prefix '${pattern}'.`
          : i === k
            ? `Accepting state: prefix '${pattern}' verified; all remaining symbols accepted.`
            : `Matched first ${i} character(s) ('${pattern.slice(0, i)}') of '${pattern}'.`,
    });
  }
  const deadId = `q${k + 1}`;
  states.push({
    id: deadId,
    label: deadId,
    isInitial: false,
    isAccepting: false,
    meaning: `Dead (trap) state: input violated prefix '${pattern}' and can never recover.`,
  });

  const transitions: Transition[] = [];
  for (let i = 0; i < k; i++) {
    const expected = pattern[i];
    for (const sym of alphabet) {
      if (sym === expected) {
        transitions.push({
          from: `q${i}`,
          symbol: sym,
          to: `q${i + 1}`,
          reason: `Matches position ${i + 1} ('${sym}') of '${pattern}', advancing to q${i + 1}.`,
        });
      } else {
        transitions.push({
          from: `q${i}`,
          symbol: sym,
          to: deadId,
          reason: `Mismatch ('${sym}' ≠ '${expected}'), routing into trap state ${deadId}.`,
        });
      }
    }
  }
  for (const sym of alphabet) {
    transitions.push({
      from: `q${k}`,
      symbol: sym,
      to: `q${k}`,
      reason: `Prefix '${pattern}' already matched; stay in accepting state q${k}.`,
    });
    transitions.push({
      from: deadId,
      symbol: sym,
      to: deadId,
      reason: `Remain permanently in trap state ${deadId}.`,
    });
  }

  return {
    id: `dfa-starts-${pattern}`,
    title: `DFA accepting strings over ${formatAlphabet(alphabet)} starting with "${pattern}"`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates: [`q${k}`],
    transitions,
    problemStatement:
      problemStatement ||
      `Construct a DFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings starting with ${pattern}.`,
    understanding: `Verify the first ${k} symbol(s) match "${pattern}" and absorb all mismatched strings in trap state ${deadId}.`,
    mathInterpretation: `Prefix check over ${k} positions requires q0..q${k} plus 1 absorbing dead state ${deadId} for DFA completeness.`,
    constructionRationale: `${k + 2} states: ${k + 1} prefix progression states and 1 dead trap state ${deadId}.`,
    requiredCondition: `w ∈ Σ* starting with "${pattern}"`,
    acceptingCondition: `Accept when computation finishes in q${k}.`,
    conclusion: `This ${k + 2}-state DFA enforces prefix "${pattern}" while maintaining total transitions over Σ.`,
    sampleStrings: buildSuffixSamples(alphabet, pattern, 'starts'),
  };
}

export function buildStartsWithNFA(
  alphabet: string[],
  pattern: string,
  problemStatement?: string
): AutomatonSpec {
  const k = pattern.length;
  const states: StateNode[] = [];
  for (let i = 0; i <= k; i++) {
    states.push({
      id: `q${i}`,
      label: `q${i}`,
      isInitial: i === 0,
      isAccepting: i === k,
      meaning:
        i === 0
          ? `Initial state: expects '${pattern[0]}'.`
          : i === k
            ? `Accepting state: prefix '${pattern}' verified; loops on Σ.`
            : `Matched prefix '${pattern.slice(0, i)}'.`,
    });
  }

  const transitions: Transition[] = [];
  for (let i = 0; i < k; i++) {
    transitions.push({
      from: `q${i}`,
      symbol: pattern[i],
      to: `q${i + 1}`,
      reason: `Matches '${pattern[i]}' at prefix position ${i + 1}.`,
    });
  }
  for (const sym of alphabet) {
    transitions.push({
      from: `q${k}`,
      symbol: sym,
      to: `q${k}`,
      reason: `Prefix satisfied; loop in q${k} on '${sym}'.`,
    });
  }

  return {
    id: `nfa-starts-${pattern}`,
    title: `NFA accepting strings over ${formatAlphabet(alphabet)} starting with "${pattern}"`,
    type: 'NFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates: [`q${k}`],
    transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings starting with ${pattern}.`,
    understanding: `Verify prefix "${pattern}" without needing an explicit trap state.`,
    mathInterpretation: `Mismatched prefixes yield active state set ∅ directly under NFA semantics.`,
    constructionRationale: `${k + 1} states q0..q${k} without an explicit dead state.`,
    requiredCondition: `w ∈ Σ* starting with "${pattern}"`,
    acceptingCondition: `Reach q${k} after consuming "${pattern}".`,
    conclusion: `The ${k + 1}-state NFA concisely recognizes prefix "${pattern}".`,
    sampleStrings: buildSuffixSamples(alphabet, pattern, 'starts'),
  };
}

export function buildContainsDFA(
  alphabet: string[],
  pattern: string,
  problemStatement?: string
): AutomatonSpec {
  const k = pattern.length;
  const states: StateNode[] = [];
  for (let i = 0; i <= k; i++) {
    states.push({
      id: `q${i}`,
      label: `q${i}`,
      isInitial: i === 0,
      isAccepting: i === k,
      meaning:
        i === 0
          ? `Initial state: substring '${pattern}' not yet started.`
          : i === k
            ? `Accepting state: substring '${pattern}' has occurred.`
            : `Matched partial substring '${pattern.slice(0, i)}' (${i} of ${k} symbols).`,
    });
  }

  const transitions: Transition[] = [];
  for (let i = 0; i < k; i++) {
    const currentMatched = pattern.slice(0, i);
    for (const sym of alphabet) {
      const candidate = currentMatched + sym;
      const nextIdx = longestSuffixPrefixLength(pattern, candidate);
      transitions.push({
        from: `q${i}`,
        symbol: sym,
        to: `q${nextIdx}`,
        reason:
          nextIdx === k
            ? `Completes substring '${pattern}', entering accepting state q${k}.`
            : nextIdx === 0
              ? `Reading '${sym}' resets partial match back to q0.`
              : `Overlap keeps '${pattern.slice(0, nextIdx)}', moving to q${nextIdx}.`,
      });
    }
  }
  for (const sym of alphabet) {
    transitions.push({
      from: `q${k}`,
      symbol: sym,
      to: `q${k}`,
      reason: `Substring '${pattern}' already found; stay in accepting state q${k}.`,
    });
  }

  return {
    id: `dfa-contains-${pattern}`,
    title: `DFA accepting strings over ${formatAlphabet(alphabet)} containing "${pattern}"`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates: [`q${k}`],
    transitions,
    problemStatement:
      problemStatement ||
      `Construct a DFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings containing the substring ${pattern}.`,
    understanding: `Track partial progress toward "${pattern}" with longest-prefix fallback transitions and lock into accepting state q${k} once found.`,
    mathInterpretation: `KMP/overlap automaton over ${k + 1} states where q${k} is an absorbing accepting sink.`,
    constructionRationale: `${k + 1} states track prefix match length 0..${k} of "${pattern}".`,
    requiredCondition: `w ∈ Σ* containing "${pattern}"`,
    acceptingCondition: `Accept if computation reaches absorbing state q${k}.`,
    conclusion: `This ${k + 1}-state DFA accepts every string containing "${pattern}" anywhere.`,
    sampleStrings: buildSuffixSamples(alphabet, pattern, 'contains'),
  };
}

export function buildContainsNFA(
  alphabet: string[],
  pattern: string,
  problemStatement?: string
): AutomatonSpec {
  const k = pattern.length;
  const states: StateNode[] = [];
  for (let i = 0; i <= k; i++) {
    states.push({
      id: `q${i}`,
      label: `q${i}`,
      isInitial: i === 0,
      isAccepting: i === k,
      meaning:
        i === 0
          ? `Initial state: loops over Σ before guessing where '${pattern}' begins.`
          : i === k
            ? `Accepting state: '${pattern}' matched; loops over Σ.`
            : `Matched '${pattern.slice(0, i)}' of '${pattern}'.`,
    });
  }

  const transitions: Transition[] = [];
  for (const sym of alphabet) {
    transitions.push({
      from: 'q0',
      symbol: sym,
      to: 'q0',
      reason: `Loop in q0 on '${sym}' to skip prefix symbols.`,
    });
  }
  for (let i = 0; i < k; i++) {
    transitions.push({
      from: `q${i}`,
      symbol: pattern[i],
      to: `q${i + 1}`,
      reason:
        i === 0
          ? `Non-deterministically start matching '${pattern}' on '${pattern[0]}'.`
          : `Advance along '${pattern}' on '${pattern[i]}' to q${i + 1}.`,
    });
  }
  for (const sym of alphabet) {
    transitions.push({
      from: `q${k}`,
      symbol: sym,
      to: `q${k}`,
      reason: `Substring '${pattern}' matched; absorb '${sym}' in q${k}.`,
    });
  }

  return {
    id: `nfa-contains-${pattern}`,
    title: `NFA accepting strings over ${formatAlphabet(alphabet)} containing "${pattern}"`,
    type: 'NFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates: [`q${k}`],
    transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings containing the substring ${pattern}.`,
    understanding: `Loop in q0 for arbitrary prefix, branch along "${pattern}", and loop in q${k} for arbitrary suffix.`,
    mathInterpretation: `Directly encodes Σ*${pattern}Σ* with ${k + 1} states.`,
    constructionRationale: `${k + 1} states q0..q${k} with non-deterministic entry on '${pattern[0]}'.`,
    requiredCondition: `w ∈ Σ* containing "${pattern}"`,
    acceptingCondition: `At least one computation path reaches q${k}.`,
    conclusion: `The ${k + 1}-state NFA recognizes all strings containing "${pattern}".`,
    sampleStrings: buildSuffixSamples(alphabet, pattern, 'contains'),
  };
}

export function buildNotContainsDFA(
  alphabet: string[],
  pattern: string,
  problemStatement?: string
): AutomatonSpec {
  const base = buildContainsDFA(alphabet, pattern);
  const k = pattern.length;
  const acceptingStates = base.states.filter((s) => s.id !== `q${k}`).map((s) => s.id);

  const states = base.states.map((s) => ({
    ...s,
    isAccepting: s.id !== `q${k}`,
    meaning:
      s.id === `q${k}`
        ? `Rejecting trap state: forbidden substring '${pattern}' was seen.`
        : `${s.meaning} (Accepts while '${pattern}' has not occurred.)`,
  }));

  return {
    ...base,
    id: `dfa-not-contains-${pattern}`,
    title: `DFA accepting strings over ${formatAlphabet(alphabet)} avoiding "${pattern}"`,
    states,
    acceptingStates,
    problemStatement:
      problemStatement ||
      `Construct a DFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings NOT containing the substring ${pattern}.`,
    understanding: `Complement of containing "${pattern}": accept every state except the absorbing match state q${k}.`,
    mathInterpretation: `Applying DFA complementation F' = Q \\ F flips accepting status on the substring-matcher for "${pattern}".`,
    constructionRationale: `${k + 1} states where q0..q${k - 1} accept and q${k} is a non-accepting trap.`,
    requiredCondition: `w ∈ Σ* avoiding "${pattern}"`,
    acceptingCondition: `Accept when ending in F = {${acceptingStates.join(', ')}}.`,
    conclusion: `Inverting accepting states yields the exact minimal DFA for strings without "${pattern}".`,
    sampleStrings: base.sampleStrings.map((s) => ({
      input: s.input,
      expected: !s.expected,
      note: s.expected ? `Contains '${pattern}', rejected in q${k}.` : `Avoids '${pattern}', accepted.`,
    })),
  };
}

export function buildCountModDFA(
  alphabet: string[],
  targetSymbol: string,
  modulus: number,
  targetRemainder: number,
  problemStatement?: string,
  op: CompOp = '='
): AutomatonSpec {
  const compare = (r: number) => {
    switch (op) {
      case '=':
        return r === targetRemainder;
      case '!=':
        return r !== targetRemainder;
      case '>':
        return r > targetRemainder;
      case '>=':
        return r >= targetRemainder;
      case '<':
        return r < targetRemainder;
      case '<=':
        return r <= targetRemainder;
    }
  };

  const states: StateNode[] = [];
  const acceptingStates: string[] = [];
  for (let r = 0; r < modulus; r++) {
    const acc = compare(r);
    if (acc) acceptingStates.push(`q${r}`);
    const isParity = modulus === 2 && op === '=';
    const desc = isParity
      ? r === 0
        ? `Even number of '${targetSymbol}'s (count ≡ 0 mod 2).`
        : `Odd number of '${targetSymbol}'s (count ≡ 1 mod 2).`
      : `n_${targetSymbol}(w) mod ${modulus} = ${r} (${acc ? 'Accept' : 'Reject'}).`;
    states.push({
      id: `q${r}`,
      label: `q${r}`,
      isInitial: r === 0,
      isAccepting: acc,
      meaning: desc,
    });
  }

  const transitions: Transition[] = [];
  for (let r = 0; r < modulus; r++) {
    for (const sym of alphabet) {
      if (sym === targetSymbol) {
        const nextR = (r + 1) % modulus;
        transitions.push({
          from: `q${r}`,
          symbol: sym,
          to: `q${nextR}`,
          reason: `Reading '${sym}' increments '${targetSymbol}' count mod ${modulus}: ${r} → ${nextR}.`,
        });
      } else {
        transitions.push({
          from: `q${r}`,
          symbol: sym,
          to: `q${r}`,
          reason: `Reading '${sym}' leaves '${targetSymbol}' count unchanged at ${r}.`,
        });
      }
    }
  }

  const expr =
    modulus === 2 && op === '='
      ? `n_${targetSymbol}(w) is ${targetRemainder === 0 ? 'even' : 'odd'}`
      : `n_${targetSymbol}(w) mod ${modulus} ${op} ${targetRemainder}`;

  const otherSym = alphabet.find((s) => s !== targetSymbol) ?? targetSymbol;
  const sampleStrings = [
    { input: '', expected: compare(0), note: `0 '${targetSymbol}'s (0 mod ${modulus} = 0).` },
    {
      input: targetSymbol.repeat(targetRemainder),
      expected: compare(targetRemainder % modulus),
      note: `${targetRemainder} '${targetSymbol}'(s).`,
    },
    {
      input: targetSymbol.repeat(targetRemainder + 1) + otherSym,
      expected: compare((targetRemainder + 1) % modulus),
      note: `${targetRemainder + 1} '${targetSymbol}'(s).`,
    },
  ];

  return {
    id: `dfa-count-${targetSymbol}-mod-${modulus}-${targetRemainder}`,
    title: `DFA for ${expr} over ${formatAlphabet(alphabet)}`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates,
    transitions,
    problemStatement:
      problemStatement ||
      `Construct a DFA over Σ = ${formatAlphabet(alphabet)} accepting strings where ${expr}.`,
    understanding: `Track count('${targetSymbol}') modulo ${modulus} while self-looping on all other symbols in Σ.`,
    mathInterpretation: `${modulus} remainder states q0..q${modulus - 1} cycle on '${targetSymbol}' and loop on non-'${targetSymbol}' symbols.`,
    constructionRationale: `Modulus ${modulus} for '${targetSymbol}' requires ${modulus} states q0..q${modulus - 1}.`,
    requiredCondition: expr,
    acceptingCondition: `Accept when final state is in F = {${acceptingStates.join(', ')}}.`,
    conclusion: `The ${modulus}-state DFA tracks '${targetSymbol}' count mod ${modulus} over Σ.`,
    sampleStrings,
  };
}

export function buildDivisibleByDFA(
  divisor: number,
  alphabet: string[] = ['0', '1'],
  problemStatement?: string,
  targetRemainder: number = 0
): AutomatonSpec {
  const base = alphabet.length;
  const baseName = base === 2 ? 'binary' : base === 10 ? 'decimal' : `base-${base}`;
  const states: StateNode[] = [];
  for (let r = 0; r < divisor; r++) {
    states.push({
      id: `q${r}`,
      label: `q${r}`,
      isInitial: r === 0,
      isAccepting: r === targetRemainder,
      meaning: `Remainder ${r} (current ${baseName} value ≡ ${r} mod ${divisor})${r === targetRemainder ? ' — Accept' : ''}.`,
    });
  }

  const transitions: Transition[] = [];
  for (let r = 0; r < divisor; r++) {
    for (const sym of alphabet) {
      const digit = Number.parseInt(sym, 10);
      const nextR = (r * base + digit) % divisor;
      transitions.push({
        from: `q${r}`,
        symbol: sym,
        to: `q${nextR}`,
        reason: `Appending digit '${sym}' updates remainder: (${base} × ${r} + ${digit}) mod ${divisor} = ${nextR}.`,
      });
    }
  }

  const accVal = targetRemainder === 0 ? divisor : targetRemainder;
  const rejVal = (targetRemainder + 1) % divisor;
  const formatSample = (n: number) =>
    base >= 2 && base <= 36 ? n.toString(base) : String(n);

  return {
    id: `dfa-div-${base}-${divisor}-${targetRemainder}`,
    title: `DFA accepting ${baseName} strings ≡ ${targetRemainder} (mod ${divisor})`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates: [`q${targetRemainder}`],
    transitions,
    problemStatement:
      problemStatement ||
      `Construct a DFA over Σ = ${formatAlphabet(alphabet)} that accepts ${baseName} strings divisible by ${divisor}.`,
    understanding: `Read ${baseName} digits left to right and track the running remainder modulo ${divisor}. Each state q_r represents strings whose ${baseName} value is congruent to r (mod ${divisor}).`,
    mathInterpretation: `Using Horner's rule modulo ${divisor}, appending digit d updates value v to ${base}v + d, so δ(q_r, d) = q_{(${base}r + d) mod ${divisor}}.`,
    constructionRationale: `Dividing by ${divisor} yields ${divisor} possible remainders {0, …, ${divisor - 1}}, corresponding to states q0..q${divisor - 1}.`,
    requiredCondition: `Value(w)_${base} ≡ ${targetRemainder} (mod ${divisor})`,
    acceptingCondition: `Accept when computation finishes in state q${targetRemainder} (remainder ${targetRemainder}).`,
    conclusion: `Using δ(q_r, d) = q_{(${base}r + d) mod ${divisor}} with initial and accepting state q${targetRemainder}, this ${divisor}-state DFA recognizes all ${baseName} strings ≡ ${targetRemainder} (mod ${divisor}).`,
    sampleStrings: [
      { input: '0', expected: targetRemainder === 0, note: `Value 0 mod ${divisor} = 0.` },
      {
        input: formatSample(accVal),
        expected: true,
        note: `${baseName[0].toUpperCase() + baseName.slice(1)} '${formatSample(accVal)}' equals ${accVal} (${accVal} mod ${divisor} = ${targetRemainder}).`,
      },
      {
        input: formatSample(rejVal),
        expected: false,
        note: `${baseName[0].toUpperCase() + baseName.slice(1)} '${formatSample(rejVal)}' has remainder ${rejVal} ≠ ${targetRemainder}.`,
      },
      {
        input: formatSample(accVal * 2),
        expected: (accVal * 2) % divisor === targetRemainder,
        note: `${baseName[0].toUpperCase() + baseName.slice(1)} '${formatSample(accVal * 2)}' equals ${accVal * 2} (mod ${divisor} = ${(accVal * 2) % divisor}).`,
      },
    ],
  };
}

export function buildEndsWithUnionNFA(
  alphabet: string[],
  patterns: string[],
  useEpsilon: boolean = true,
  problemStatement?: string
): AutomatonSpec {
  const states: StateNode[] = [
    {
      id: 'q0',
      label: 'q0',
      isInitial: true,
      isAccepting: false,
      meaning: `Initial state: consumes arbitrary prefix over Σ and branches toward (${patterns.join(' or ')}).`,
    },
  ];
  const transitions: Transition[] = [];
  for (const sym of alphabet) {
    transitions.push({
      from: 'q0',
      symbol: sym,
      to: 'q0',
      reason: `Self-loop in q0 on '${sym}' absorbs prefix before final suffix begins.`,
    });
  }

  let nextIdx = 1;
  const acceptingStates: string[] = [];

  for (const pat of patterns) {
    let prevState = 'q0';
    if (useEpsilon) {
      const branchStart = `q${nextIdx++}`;
      states.push({
        id: branchStart,
        label: branchStart,
        isInitial: false,
        isAccepting: false,
        meaning: `Branch entry for suffix '${pat}' via ε-transition from q0.`,
      });
      transitions.push({
        from: 'q0',
        symbol: EPSILON,
        to: branchStart,
        reason: `ε-transition enters suffix branch for '${pat}'.`,
      });
      prevState = branchStart;
    }

    for (let i = 0; i < pat.length; i++) {
      const sym = pat[i];
      const targetId = `q${nextIdx++}`;
      const isLast = i === pat.length - 1;
      states.push({
        id: targetId,
        label: targetId,
        isInitial: false,
        isAccepting: isLast,
        meaning: isLast
          ? `Accepting state: matched trailing suffix '${pat}'.`
          : `Matched '${pat.slice(0, i + 1)}' of trailing suffix '${pat}'.`,
      });
      transitions.push({
        from: prevState,
        symbol: sym,
        to: targetId,
        reason: `Reads '${sym}' along suffix branch '${pat}' (${prevState} → ${targetId}).`,
      });
      if (isLast) acceptingStates.push(targetId);
      prevState = targetId;
    }
  }

  const otherSample = alphabet.length >= 2 ? `${alphabet[0]}${alphabet[1]}` : alphabet[0];

  return {
    id: `nfa-ends-union-${patterns.join('-')}`,
    title: `NFA accepting strings ending with ${patterns.join(' or ')}`,
    type: 'NFA',
    alphabet,
    hasEpsilon: useEpsilon,
    states,
    initialState: 'q0',
    acceptingStates,
    transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA over Σ = ${formatAlphabet(alphabet)} that accepts strings ending with ${patterns.join(' or ')}.`,
    understanding: `Loop on q0 for arbitrary prefix symbols and branch non-deterministically via ε-transitions into separate suffix chains for ${patterns.map((p) => `"${p}"`).join(' and ')}.`,
    mathInterpretation: `Models Σ*(${patterns.join(' | ')}) with ${useEpsilon ? 'ε-branching' : 'non-deterministic branches'} into suffix recognizers.`,
    constructionRationale: `${states.length} states: q0 prefix hub plus separate suffix chains ending in {${acceptingStates.join(', ')}}.`,
    requiredCondition: `w ∈ Σ* ending with ${patterns.join(' or ')}`,
    acceptingCondition: `Accept if any active path terminates in {${acceptingStates.join(', ')}}.`,
    conclusion: `Parallel non-deterministic branches accept any string ending in ${patterns.join(' or ')}.`,
    sampleStrings: [
      { input: `${alphabet[1] ?? alphabet[0]}${patterns[0]}`, expected: true, note: `Ends with '${patterns[0]}'.` },
      {
        input: `${alphabet[0]}${patterns[patterns.length - 1]}`,
        expected: true,
        note: `Ends with '${patterns[patterns.length - 1]}'.`,
      },
      { input: `${patterns[0]}${otherSample}`, expected: false, note: `Ends with '${otherSample}'.` },
      { input: otherSample, expected: patterns.includes(otherSample), note: `Checks '${otherSample}'.` },
    ],
  };
}

export function buildLengthConditionDFA(
  alphabet: string[],
  op: 'exact' | 'atleast' | 'atmost' | 'divisible',
  k: number,
  problemStatement?: string
): AutomatonSpec {
  if (op === 'divisible') {
    return buildModularLengthDFA(
      alphabet,
      { kind: 'modConst', modulus: k, op: '=', value: 0 },
      problemStatement
    );
  }
  const mappedOp: CompOp = op === 'exact' ? '=' : op === 'atleast' ? '>=' : '<=';
  return buildLengthComparisonDFA(alphabet, mappedOp, k, problemStatement);
}

export function buildEvenOddBothDFA(
  alphabet: string[],
  symA: string,
  wantEvenA: boolean,
  symB: string,
  wantEvenB: boolean,
  problemStatement?: string
): AutomatonSpec {
  const mA = buildCountModDFA(alphabet, symA, 2, wantEvenA ? 0 : 1);
  const mB = buildCountModDFA(alphabet, symB, 2, wantEvenB ? 0 : 1);
  const prod = buildProductDFA(mA, mB, 'AND', problemStatement);
  prod.id = `dfa-parity-${symA}-${wantEvenA}-${symB}-${wantEvenB}`;
  return prod;
}

export function buildFirstLastRelationDFA(
  alphabet: string[],
  mode: 'same' | 'different',
  problemStatement?: string
): AutomatonSpec {
  const k = alphabet.length;
  const states: StateNode[] = [
    {
      id: 'q0',
      label: 'q0',
      isInitial: true,
      isAccepting: false,
      meaning: 'No symbol read yet (empty string ε).',
    },
  ];
  const acceptingStates: string[] = [];

  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const id = `q${1 + i * k + j}`;
      const isAcc = mode === 'same' ? i === j : i !== j;
      if (isAcc) acceptingStates.push(id);
      states.push({
        id,
        label: id,
        isInitial: false,
        isAccepting: isAcc,
        meaning: `First symbol '${alphabet[i]}', current last symbol '${alphabet[j]}' (${
          isAcc
            ? `Accept: first ${mode === 'same' ? '=' : '≠'} last`
            : `Reject: first ${mode === 'same' ? '≠' : '='} last`
        }).`,
      });
    }
  }

  const transitions: Transition[] = [];
  for (let j = 0; j < k; j++) {
    const sym = alphabet[j];
    const targetId = `q${1 + j * k + j}`;
    transitions.push({
      from: 'q0',
      symbol: sym,
      to: targetId,
      reason: `Reads first symbol '${sym}'; sets both first='${sym}' and current last='${sym}' → ${targetId}.`,
    });
  }
  for (let i = 0; i < k; i++) {
    for (let j = 0; j < k; j++) {
      const fromId = `q${1 + i * k + j}`;
      for (let m = 0; m < k; m++) {
        const nextSym = alphabet[m];
        const toId = `q${1 + i * k + m}`;
        transitions.push({
          from: fromId,
          symbol: nextSym,
          to: toId,
          reason: `Preserves first symbol '${alphabet[i]}' and updates current last symbol to '${nextSym}' → ${toId}.`,
        });
      }
    }
  }

  const s0 = alphabet[0];
  const s1 = alphabet[1] ?? alphabet[0];
  const relationSymbol = mode === 'same' ? '=' : '≠';
  const relationWords =
    mode === 'same'
      ? 'begin and end with the same symbol'
      : 'begin and end with different symbols';

  return {
    id: `dfa-first-last-${mode}-${alphabet.join('')}`,
    title: `DFA accepting strings over ${formatAlphabet(alphabet)} that ${relationWords}`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates,
    transitions,
    problemStatement:
      problemStatement ||
      `Construct a DFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings which ${relationWords}.`,
    understanding: `Track the first symbol read and the most recent symbol read in state pairs (first, last). Strings must be non-empty, and a state accepts iff first ${relationSymbol} last.`,
    mathInterpretation: `For finite alphabet Σ of size ${k}, construct initial state q0 (empty string ε) plus ${k * k} pair states (first, last) ∈ Σ × Σ (${1 + k * k} total states). Transitions preserve the first symbol and update the last symbol; accepting states are F = {${acceptingStates.join(', ')}} where first ${relationSymbol} last.`,
    constructionRationale: `1 start state q0 plus ${k} × ${k} = ${k * k} (first, last) pair states q1..q${k * k}.`,
    requiredCondition: `w ∈ Σ⁺ such that first(w) ${relationSymbol} last(w)`,
    acceptingCondition: `Accept when computation finishes in F = {${acceptingStates.join(', ')}}.`,
    conclusion: `This ${1 + k * k}-state DFA remembers the first and current last symbol simultaneously and accepts exactly all non-empty strings over ${formatAlphabet(alphabet)} whose first and last symbols are ${mode === 'same' ? 'identical' : 'different'}.`,
    sampleStrings: [
      { input: '', expected: false, note: 'Empty string ε has no first or last symbol.' },
      {
        input: s0,
        expected: mode === 'same',
        note: `Single-symbol '${s0}' has first='${s0}' and last='${s0}'.`,
      },
      {
        input: s1,
        expected: mode === 'same',
        note: `Single-symbol '${s1}' has first='${s1}' and last='${s1}'.`,
      },
      {
        input: `${s0}${s1}`,
        expected: mode === 'different',
        note: `'${s0}${s1}' starts with '${s0}' and ends with '${s1}'.`,
      },
      {
        input: `${s0}${s1}${s0}`,
        expected: mode === 'same',
        note: `'${s0}${s1}${s0}' starts with '${s0}' and ends with '${s0}'.`,
      },
      {
        input: `${s1}${s0}${s1}${s0}`,
        expected: mode === 'different',
        note: `'${s1}${s0}${s1}${s0}' starts with '${s1}' and ends with '${s0}'.`,
      },
    ],
  };
}

export function buildFirstLastRelationNFA(
  alphabet: string[],
  mode: 'same' | 'different',
  problemStatement?: string
): AutomatonSpec {
  const k = alphabet.length;
  const accId = `q${k + 1}`;
  const states: StateNode[] = [
    {
      id: 'q0',
      label: 'q0',
      isInitial: true,
      isAccepting: false,
      meaning: 'Initial state: no symbol read yet; non-deterministically records first symbol.',
    },
  ];
  for (let i = 0; i < k; i++) {
    states.push({
      id: `q${i + 1}`,
      label: `q${i + 1}`,
      isInitial: false,
      isAccepting: false,
      meaning: `First symbol is '${alphabet[i]}'; reads middle symbols before guessing the final symbol.`,
    });
  }
  states.push({
    id: accId,
    label: accId,
    isInitial: false,
    isAccepting: true,
    meaning: `Accepting state: first and final symbols ${mode === 'same' ? 'are equal' : 'differ'}.`,
  });

  const transitions: Transition[] = [];
  for (let i = 0; i < k; i++) {
    const firstSym = alphabet[i];
    const branchId = `q${i + 1}`;
    transitions.push({
      from: 'q0',
      symbol: firstSym,
      to: branchId,
      reason: `Record first symbol '${firstSym}' and enter tracking state ${branchId}.`,
    });
    if (mode === 'same') {
      transitions.push({
        from: 'q0',
        symbol: firstSym,
        to: accId,
        reason: `Non-deterministically accept single-symbol string '${firstSym}' where first = last.`,
      });
    }
    for (const sym of alphabet) {
      transitions.push({
        from: branchId,
        symbol: sym,
        to: branchId,
        reason: `Loop in ${branchId} on '${sym}' while preserving first symbol '${firstSym}'.`,
      });
      if ((mode === 'same' && sym === firstSym) || (mode === 'different' && sym !== firstSym)) {
        transitions.push({
          from: branchId,
          symbol: sym,
          to: accId,
          reason: `Non-deterministically guess '${sym}' is the last symbol (${
            mode === 'same' ? `matches '${firstSym}'` : `differs from '${firstSym}'`
          }) → ${accId}.`,
        });
      }
    }
  }

  const s0 = alphabet[0];
  const s1 = alphabet[1] ?? alphabet[0];
  const relationSymbol = mode === 'same' ? '=' : '≠';
  const relationWords =
    mode === 'same'
      ? 'begin and end with the same symbol'
      : 'begin and end with different symbols';

  return {
    id: `nfa-first-last-${mode}-${alphabet.join('')}`,
    title: `NFA accepting strings over ${formatAlphabet(alphabet)} that ${relationWords}`,
    type: 'NFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates: [accId],
    transitions,
    problemStatement:
      problemStatement ||
      `Construct an NFA over Σ = ${formatAlphabet(alphabet)} that accepts all strings which ${relationWords}.`,
    understanding: `Branch by the first symbol into ${k} dedicated tracking states q1..q${k} and non-deterministically jump to accepting state ${accId} on the final symbol when first ${relationSymbol} last.`,
    mathInterpretation: `Uses ${k + 2} states with non-deterministic end-guessing instead of the ${1 + k * k}-state DFA product table.`,
    constructionRationale: `q0 initial hub + ${k} first-symbol loop states + 1 shared accepting state ${accId}.`,
    requiredCondition: `w ∈ Σ⁺ such that first(w) ${relationSymbol} last(w)`,
    acceptingCondition: `Accept if at least one non-deterministic run terminates in ${accId}.`,
    conclusion: `The ${k + 2}-state NFA concisely accepts all non-empty strings with first(w) ${relationSymbol} last(w).`,
    sampleStrings: [
      { input: '', expected: false, note: 'Empty string ε has no first or last symbol.' },
      { input: s0, expected: mode === 'same', note: `Single-symbol '${s0}'.` },
      { input: `${s0}${s1}`, expected: mode === 'different', note: `Two symbols '${s0}${s1}'.` },
      { input: `${s0}${s1}${s0}`, expected: mode === 'same', note: `'${s0}${s1}${s0}'.` },
    ],
  };
}

export function buildSymbolCountComparisonDFA(
  alphabet: string[],
  targetSymbol: string,
  op: CompOp,
  k: number,
  problemStatement?: string
): AutomatonSpec {
  const expr = `n_${targetSymbol}(w) ${opToMathSymbol(op)} ${k}`;
  const otherSym = alphabet.find((s) => s !== targetSymbol) ?? targetSymbol;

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
            ? `Accepting state: at least ${threshold} '${targetSymbol}'(s) seen.`
            : `Seen ${i} '${targetSymbol}'(s) so far (need ${threshold - i} more).`,
      });
    }
    const transitions: Transition[] = [];
    for (let i = 0; i <= threshold; i++) {
      for (const sym of alphabet) {
        if (sym === targetSymbol) {
          const next = i < threshold ? `q${i + 1}` : `q${threshold}`;
          transitions.push({
            from: `q${i}`,
            symbol: sym,
            to: next,
            reason:
              i < threshold
                ? `Reading '${sym}' increments '${targetSymbol}' count from ${i} to ${i + 1}.`
                : `Already at ≥ ${threshold} '${targetSymbol}'(s); stay in accepting state q${threshold}.`,
          });
        } else {
          transitions.push({
            from: `q${i}`,
            symbol: sym,
            to: `q${i}`,
            reason: `Reading '${sym}' keeps '${targetSymbol}' count at ${i}.`,
          });
        }
      }
    }
    return {
      id: `dfa-countcmp-${targetSymbol}-${op}-${k}`,
      title: `DFA for ${expr} over ${formatAlphabet(alphabet)}`,
      type: 'DFA',
      alphabet,
      hasEpsilon: false,
      states,
      initialState: 'q0',
      acceptingStates: [`q${threshold}`],
      transitions,
      problemStatement: problemStatement || `Construct a DFA where ${expr}.`,
      understanding: `Count occurrences of '${targetSymbol}' up to threshold ${threshold} while ignoring all other symbols.`,
      mathInterpretation: `Tracking n_${targetSymbol}(w) ≥ ${threshold} requires ${threshold + 1} states q0..q${threshold} with saturation at q${threshold}.`,
      constructionRationale: `${threshold + 1} states counting 0..≥${threshold} occurrences of '${targetSymbol}'.`,
      requiredCondition: expr,
      acceptingCondition: `Accept when computation finishes in q${threshold}.`,
      conclusion: `The ${threshold + 1}-state DFA accepts strings containing at least ${threshold} '${targetSymbol}'(s).`,
      sampleStrings: [
        { input: targetSymbol.repeat(threshold), expected: true, note: `${threshold} '${targetSymbol}'(s).` },
        {
          input: threshold > 0 ? targetSymbol.repeat(threshold - 1) + otherSym : otherSym,
          expected: threshold === 0,
          note: `${Math.max(0, threshold - 1)} '${targetSymbol}'(s).`,
        },
        {
          input: targetSymbol.repeat(threshold + 1) + otherSym,
          expected: true,
          note: `${threshold + 1} '${targetSymbol}'(s).`,
        },
      ],
    };
  }

  // '=', '!=', '<', '<='
  const limit = op === '<' ? Math.max(0, k - 1) : k;
  const trapId = `q${limit + 1}`;
  const states: StateNode[] = [];
  const acceptingStates: string[] = [];

  for (let i = 0; i <= limit; i++) {
    const acc = compareNum(i, op, k);
    if (acc) acceptingStates.push(`q${i}`);
    states.push({
      id: `q${i}`,
      label: `q${i}`,
      isInitial: i === 0,
      isAccepting: acc,
      meaning: `Exactly ${i} '${targetSymbol}'(s) seen (${i} ${opToMathSymbol(op)} ${k} → ${acc ? 'Accept' : 'Reject'}).`,
    });
  }
  const trapAcc = op === '!=';
  if (trapAcc) acceptingStates.push(trapId);
  states.push({
    id: trapId,
    label: trapId,
    isInitial: false,
    isAccepting: trapAcc,
    meaning: `More than ${limit} '${targetSymbol}'(s) seen (${trapAcc ? 'Accept' : 'Rejecting trap state'}).`,
  });

  const transitions: Transition[] = [];
  for (let i = 0; i <= limit; i++) {
    for (const sym of alphabet) {
      if (sym === targetSymbol) {
        const next = i < limit ? `q${i + 1}` : trapId;
        transitions.push({
          from: `q${i}`,
          symbol: sym,
          to: next,
          reason: `Reading '${sym}' increments '${targetSymbol}' count from ${i} to ${next === trapId ? '>' + limit : i + 1}.`,
        });
      } else {
        transitions.push({
          from: `q${i}`,
          symbol: sym,
          to: `q${i}`,
          reason: `Reading '${sym}' keeps '${targetSymbol}' count at ${i}.`,
        });
      }
    }
  }
  for (const sym of alphabet) {
    transitions.push({
      from: trapId,
      symbol: sym,
      to: trapId,
      reason: `Count stays > ${limit} on '${sym}'.`,
    });
  }

  return {
    id: `dfa-countcmp-${targetSymbol}-${op}-${k}`,
    title: `DFA for ${expr} over ${formatAlphabet(alphabet)}`,
    type: 'DFA',
    alphabet,
    hasEpsilon: false,
    states,
    initialState: 'q0',
    acceptingStates,
    transitions,
    problemStatement: problemStatement || `Construct a DFA where ${expr}.`,
    understanding: `Count occurrences of '${targetSymbol}' exactly up to ${limit} and trap excess counts in ${trapId}.`,
    mathInterpretation: `${limit + 2} states distinguish counts 0..${limit} and > ${limit} for '${targetSymbol}'.`,
    constructionRationale: `Sequential count states q0..q${limit} plus overflow state ${trapId}.`,
    requiredCondition: expr,
    acceptingCondition: `Accept when final state is in F = {${acceptingStates.join(', ')}}.`,
    conclusion: `The ${states.length}-state DFA decides ${expr} over ${formatAlphabet(alphabet)}.`,
    sampleStrings: [
      { input: targetSymbol.repeat(k), expected: compareNum(k, op, k), note: `${k} '${targetSymbol}'(s).` },
      {
        input: k > 0 ? targetSymbol.repeat(k - 1) + otherSym : otherSym,
        expected: compareNum(Math.max(0, k - 1), op, k),
        note: `${Math.max(0, k - 1)} '${targetSymbol}'(s).`,
      },
      {
        input: targetSymbol.repeat(k + 1) + otherSym,
        expected: compareNum(k + 1, op, k),
        note: `${k + 1} '${targetSymbol}'(s).`,
      },
    ],
  };
}

function buildSuffixSamples(
  alphabet: string[],
  pattern: string,
  mode: 'ends' | 'starts' | 'contains'
) {
  const alt = alphabet.find((c) => c !== pattern[0]) ?? alphabet[0];
  const altEnd = alphabet.find((c) => c !== pattern[pattern.length - 1]) ?? alphabet[0];

  if (mode === 'ends') {
    return [
      { input: pattern, expected: true, note: `Exact '${pattern}'.` },
      { input: `${alt}${alphabet[0]}${pattern}`, expected: true, note: `Ends with '${pattern}'.` },
      { input: `${pattern}${altEnd}`, expected: false, note: `Ends with '${altEnd}'.` },
      { input: '', expected: false, note: `Empty string ε.` },
    ];
  }
  if (mode === 'starts') {
    return [
      { input: pattern, expected: true, note: `Starts with '${pattern}'.` },
      { input: `${pattern}${alt}${alphabet[0]}`, expected: true, note: `Starts with '${pattern}'.` },
      { input: `${alt}${pattern}`, expected: false, note: `Starts with '${alt}'.` },
      { input: '', expected: false, note: `Empty string ε.` },
    ];
  }
  return [
    { input: pattern, expected: true, note: `Contains '${pattern}'.` },
    { input: `${alt}${pattern}${altEnd}`, expected: true, note: `Contains '${pattern}' inside.` },
    { input: alt.repeat(pattern.length + 1), expected: false, note: `Never contains '${pattern}'.` },
    { input: '', expected: false, note: `Empty string ε.` },
  ];
}

// ============================================================================
// MATHEMATICAL & NATURAL LANGUAGE COMPILER
// ============================================================================

export interface AlphabetExtraction {
  alphabet: string[];
  isExplicit: boolean;
}

function expandAlphabetTokens(rawInside: string): string[] {
  const trimmed = rawInside.trim();
  const rangeMatch = trimmed.match(/^([0-9])\s*(?:\.\.|,|,\s*\.\.\.\s*,|-)\s*([0-9])$/);
  if (rangeMatch) {
    const start = Number.parseInt(rangeMatch[1], 10);
    const end = Number.parseInt(rangeMatch[2], 10);
    if (end > start) {
      return Array.from({ length: end - start + 1 }, (_, i) => String(start + i));
    }
  }
  if (/0\s*,\s*1\s*,\s*(?:\.\.\.|…)\s*,\s*9/.test(trimmed)) {
    return ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
  }
  return trimmed
    .split(/[,\s]+/)
    .map((s) => s.trim().replace(/^['"]|['"]$/g, ''))
    .filter((s) => s.length > 0 && s !== EPSILON);
}

export function extractAlphabetInfo(prompt: string): AlphabetExtraction {
  const explicitPatterns = [
    /(?:Σ|sigma|alphabet(?:\s+of)?)\s*=?\s*\{([^}]+)\}\s*\*?/i,
    /(?:∈|\bin\b)\s*\{([^}]+)\}\s*\*?/i,
    /\b(?:over|with|using)\s+(?:the\s+)?(?:alphabet\s+)?(?:(?:Σ|sigma)\s*=?\s*)?\{([^}]+)\}\s*\*?/i,
  ];
  for (const re of explicitPatterns) {
    const match = prompt.match(re);
    if (match) {
      const tokens = expandAlphabetTokens(match[1]);
      if (tokens.length > 0) {
        return { alphabet: Array.from(new Set(tokens)), isExplicit: true };
      }
    }
  }

  if (/\b(?:decimal)\b/i.test(prompt)) {
    return { alphabet: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], isExplicit: false };
  }
  if (/\b(?:binary)\b/i.test(prompt)) {
    return { alphabet: ['0', '1'], isExplicit: false };
  }
  if (/\b(?:unary)\b/i.test(prompt)) {
    return { alphabet: ['a'], isExplicit: false };
  }

  const hasBinaryDigitMentions =
    /\b(?:0|1|0s|1s|0's|1's|zeros?|ones?|bits?|01|10|00|11|101|010)\b/i.test(prompt);

  if (
    /\b(a's|b's|ab|ba|aba|aab|abb|baa|bba|a\s+and\s+b)\b/i.test(prompt) ||
    /\bn_[ab]\(w\)|count\s*\(\s*['"]?[ab]['"]?\s*\)/i.test(prompt) ||
    /\b(?:start(?:s|ing)?|begin(?:s|ning)?|end(?:s|ing)?|finish(?:es|ing)?|contain(?:s|ing)?)\s+(?:with\s+|in\s+)?['"`]?[ab]['"`]?(?=$|[.,;!?]|\s+(?:and|or|but|while)\b)/i.test(
      prompt
    ) ||
    /\b(?:symbol|letter|character|char)\s+(?:is\s+)?['"`]?[ab]['"`]?(?=$|[.,;!?]|\s+(?:and|or|but|while)\b)/i.test(
      prompt
    ) ||
    /['"][ab]['"]/.test(prompt) ||
    (/\bletters?\b/i.test(prompt) && !hasBinaryDigitMentions)
  ) {
    return { alphabet: ['a', 'b'], isExplicit: false };
  }
  return { alphabet: ['0', '1'], isExplicit: false };
}

export function extractAlphabet(prompt: string): string[] {
  return extractAlphabetInfo(prompt).alphabet;
}

function cleanPatternToken(raw: string): string {
  return raw.trim().replace(/^['"`]|['"`.,;!?)]+$/g, '');
}

/**
 * Ordinary English descriptive and TOC grammar words that must NEVER be mistaken
 * for literal alphabet symbol strings when scanning natural-language prompts.
 */
const ENGLISH_NON_PATTERN_WORDS = new Set([
  'the', 'a', 'an', 'same', 'different', 'identical', 'equal', 'unequal', 'opposite',
  'distinct', 'similar', 'other', 'another', 'any', 'some', 'all', 'both', 'either',
  'neither', 'each', 'every', 'no', 'none', 'not',
  'first', 'last', 'initial', 'final', 'start', 'starts', 'starting', 'begin', 'begins',
  'beginning', 'end', 'ends', 'ending', 'finish', 'finishes', 'finishing',
  'letter', 'letters', 'symbol', 'symbols', 'character', 'characters', 'char', 'chars',
  'digit', 'digits', 'bit', 'bits', 'number', 'numbers', 'count', 'counts',
  'string', 'strings', 'substring', 'substrings', 'prefix', 'prefixes', 'suffix', 'suffixes',
  'word', 'words', 'language', 'alphabet', 'sigma', 'condition', 'pattern',
  'length', 'even', 'odd', 'divisible', 'multiple', 'multiples', 'greater', 'smaller',
  'less', 'more', 'few', 'fewer', 'at', 'least', 'most', 'modulo', 'mod', 'remainder',
  'consecutive', 'adjacent', 'matching', 'accepted', 'accepts', 'rejected', 'rejects',
  'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
  'zeros', 'zero', 'ones', 'one', 'empty', 'binary', 'decimal', 'unary',
  'which', 'whose', 'that', 'this', 'these', 'those', 'such', 'where', 'when', 'while',
  'having', 'with', 'without', 'from', 'into', 'onto', 'over', 'of', 'in', 'on', 'to', 'by',
  'and', 'or', 'but', 'is', 'are', 'be', 'being', 'been', 'have', 'has', 'had',
]);

function extractPatternToken(
  rawMatchWithQuotes: string,
  restAfterMatch: string,
  alphabet: string[],
  isExplicitAlphabet: boolean
): { kind: 'ok'; pat: string } | { kind: 'mathError'; message: string } | { kind: 'skip' } {
  const isQuoted = /^['"`].+['"`]$/.test(rawMatchWithQuotes.trim());
  const pat = cleanPatternToken(rawMatchWithQuotes);
  if (!pat) return { kind: 'skip' };

  if (!isQuoted) {
    // Unquoted "a" followed by an English noun/adjective (e.g. "a letter", "a symbol") is an article
    if (pat === 'a' && /^\s+(?!and\b|or\b|but\b|while\b)[a-z]/i.test(restAfterMatch)) {
      return { kind: 'skip' };
    }
    if (ENGLISH_NON_PATTERN_WORDS.has(pat) && !(pat.length === 1 && alphabet.includes(pat))) {
      return { kind: 'skip' };
    }
    if (
      /^[a-z]{2,}$/i.test(pat) &&
      !pat.split('').every((c) => alphabet.includes(c)) &&
      /^\s+(?:letter|letters|symbol|symbols|character|characters|digit|digits|bit|bits|number|numbers|substring|string|pattern)\b/i.test(
        restAfterMatch
      )
    ) {
      return { kind: 'skip' };
    }
  }

  const patErr = validatePatternOverAlphabet(pat, alphabet, isExplicitAlphabet);
  if (patErr) {
    return { kind: 'mathError', message: patErr };
  }
  if (pat.length >= 1 && pat.length <= 6 && pat.split('').every((c) => alphabet.includes(c))) {
    return { kind: 'ok', pat };
  }
  return { kind: 'skip' };
}

function parseFirstLastRelation(
  lowerClause: string,
  alphabet: string[],
  preferredType: AutomatonType,
  rawClause: string,
  negatedByWrapper: boolean
): ClauseParseResult | null {
  const checkAlphabetSize = (mode: 'same' | 'different'): ClauseParseResult => {
    if (alphabet.length > 6) {
      return {
        kind: 'mathError',
        message: `Tracking first and last symbols over ${alphabet.length} alphabet symbols requires ${
          1 + alphabet.length * alphabet.length
        } DFA states, exceeding the 37-state visualization limit.`,
      };
    }
    const finalMode: 'same' | 'different' = negatedByWrapper
      ? mode === 'same'
        ? 'different'
        : 'same'
      : mode;
    return {
      kind: 'spec',
      spec:
        preferredType === 'NFA'
          ? buildFirstLastRelationNFA(alphabet, finalMode, rawClause)
          : buildFirstLastRelationDFA(alphabet, finalMode, rawClause),
    };
  };

  // Pattern A: "begin and end with (the) same/different (alphabet) letter/symbol"
  const verbPairMatch = lowerClause.match(
    /\b(?:begin|begins|beginning|start|starts|starting)\s+and\s+(?:end|ends|ending|finish|finishes|finishing)\s+(?:with|on|in)\s+(?:the\s+|a\s+)?(same|identical|equal|different|distinct|opposite|unequal)\b/i
  );
  if (verbPairMatch) {
    const word = verbPairMatch[1];
    const mode = /same|identical|equal/.test(word) && !/unequal/.test(word) ? 'same' : 'different';
    return checkAlphabetSize(mode);
  }

  // Pattern B: "first and last symbols/letters are identical/same/different"
  const nounPairMatch = lowerClause.match(
    /\b(?:first|starting|initial|beginning)\s+(?:and|&)\s+(?:the\s+)?(?:last|ending|final|trailing)\s+(?:alphabet\s+)?(?:symbol|symbols|letter|letters|character|characters|char|chars|digit|digits|bit|bits)\s+(?:are|is|must\s+be|should\s+be)?\s*(not\s+)?(?:the\s+|a\s+)?(same|identical|equal|different|distinct|opposite|unequal)\b/i
  );
  if (nounPairMatch) {
    const hasNot = Boolean(nounPairMatch[1]);
    const word = nounPairMatch[2];
    let mode: 'same' | 'different' =
      /same|identical|equal/.test(word) && !/unequal/.test(word) ? 'same' : 'different';
    if (hasNot) mode = mode === 'same' ? 'different' : 'same';
    return checkAlphabetSize(mode);
  }

  // Pattern C: "starting character is equal to their ending character" / "first symbol != last symbol"
  const relMatch = lowerClause.match(
    /\b(?:first|starting|initial|beginning)\s+(?:alphabet\s+)?(?:symbol|letter|character|char|digit|bit)\s+(?:is\s+|must\s+be\s+|should\s+be\s+)?(not\s+)?(?:(=|!=|≠|equal\s+to|identical\s+to|the\s+same\s+as|equals|matches|differs\s+from|different\s+from))\s+(?:the\s+|their\s+|its\s+|a\s+)?(?:last|ending|final|trailing)\s+(?:alphabet\s+)?(?:symbol|letter|character|char|digit|bit)\b/i
  );
  if (relMatch) {
    const hasNot = Boolean(relMatch[1]);
    const rel = relMatch[2];
    let mode: 'same' | 'different' =
      /!=|≠|differs|different/.test(rel) ? 'different' : 'same';
    if (hasNot) mode = mode === 'same' ? 'different' : 'same';
    return checkAlphabetSize(mode);
  }

  // Pattern D: formal "first(w) = last(w)" / "first(w) != last(w)"
  const funcMatch = lowerClause.match(
    /\bfirst\s*\(\s*w\s*\)\s*(=|!=|≠)\s*last\s*\(\s*w\s*\)/i
  );
  if (funcMatch) {
    return checkAlphabetSize(funcMatch[1] === '=' ? 'same' : 'different');
  }

  return null;
}

/**
 * Unwraps formal set-builder notation in any standard form:
 * - L = { w ∈ {0,1}* : condition }
 * - L = { w | w ∈ {0,1}* and condition }
 * - { w | condition }
 */
function unwrapSetBuilder(prompt: string): string {
  const startMatch = prompt.match(/(?:[A-Z]\s*=\s*)?\{\s*([a-z])\b/i);
  if (!startMatch || startMatch.index === undefined) return prompt;

  const openBraceIdx = prompt.indexOf('{', startMatch.index);
  if (openBraceIdx === -1) return prompt;

  // Walk to matching closing '}' respecting inner braces like {0,1}*
  let depth = 0;
  let closeBraceIdx = -1;
  for (let i = openBraceIdx; i < prompt.length; i++) {
    if (prompt[i] === '{') depth++;
    else if (prompt[i] === '}') {
      depth--;
      if (depth === 0) {
        closeBraceIdx = i;
        break;
      }
    }
  }
  if (closeBraceIdx === -1) return prompt;

  const inner = prompt.slice(openBraceIdx + 1, closeBraceIdx).trim();
  // Find top-level separator ':' or '|' or 'such that' inside outer set braces
  let sepIdx = -1;
  let sepLen = 0;
  let innerDepth = 0;
  for (let i = 0; i < inner.length; i++) {
    if (inner[i] === '{') innerDepth++;
    else if (inner[i] === '}') innerDepth = Math.max(0, innerDepth - 1);
    else if (innerDepth === 0) {
      if (inner[i] === ':' || inner[i] === '|') {
        sepIdx = i;
        sepLen = 1;
        break;
      }
      const st = inner.slice(i).match(/^such\s+that\b/i);
      if (st) {
        sepIdx = i;
        sepLen = st[0].length;
        break;
      }
    }
  }
  if (sepIdx === -1) return prompt;

  let predicate = inner.slice(sepIdx + sepLen).trim();
  // Strip membership preamble like "w ∈ {0,1}* and " or "w in Σ*, "
  predicate = predicate
    .replace(
      /^[a-z]\s*(?:∈|\bin\b)\s*(?:Σ|sigma|\{[^}]+\})\s*\*?\s*(?:,|and\b|such\s+that\b|:|\|)?\s*/i,
      ''
    )
    .replace(/^[a-z]\s+(?:is|represents)\s+(?:a|an)?\s*/i, '')
    .trim();

  const before = prompt.slice(0, startMatch.index).trim();
  const after = prompt.slice(closeBraceIdx + 1).trim().replace(/^[.]+$/, '');
  return [before, predicate, after].filter(Boolean).join(' ').trim();
}

export function normalizeMathPhrase(text: string): string {
  return text
    .replace(/[∣|]\s*w\s*[∣|]/gi, '|w|')
    .replace(/\b(?:len|length)\s*\(\s*w\s*\)/gi, '|w|')
    .replace(/≥/g, ' >= ')
    .replace(/≤/g, ' <= ')
    .replace(/≠/g, ' != ')
    .replace(/≡/g, ' = ')
    .replace(/∧/g, ' and ')
    .replace(/∨/g, ' or ')
    .replace(/¬/g, ' not ')
    .replace(/!(?!=)/g, ' not ')
    .replace(
      /(\|w\||\)|\b[a-z]\b|\bcount\s*\([^)]+\)|n_[a-z0-9]\(w\))\s*%/gi,
      '$1 mod '
    )
    .replace(/\bmodulo\b/gi, 'mod')
    // Remainder-of-division phrasings -> `|w| mod N`
    .replace(
      /\b(?:the\s+|its\s+|their\s+)?remainder\s+(?:obtained\s+)?(?:by|when|of|on|from)?\s*dividing\s+(?:(?:the\s+)?length(?:\s+of\s+(?:the\s+)?(?:string|input|word|w))?|it|that)\s+by\s+(-?\d+)\b/gi,
      '|w| mod $1'
    )
    .replace(
      /\b(?:the\s+|its\s+|their\s+)?remainder\s+(?:when\s+)?(?:(?:the\s+)?length(?:\s+of\s+(?:the\s+)?(?:string|input|word|w))?|it)\s+is\s+divided\s+by\s+(-?\d+)\b/gi,
      '|w| mod $1'
    )
    .replace(
      /\b(?:the\s+|its\s+|their\s+)?remainder\s+(?:of\s+)?(?:(?:the\s+)?(?:string\s+)?length|\|\s*w\s*\|)?\s*mod\s+(-?\d+)\b/gi,
      '|w| mod $1'
    )
    .replace(
      /\b(?:the\s+|its\s+|their\s+)?(?:string\s+)?length\s+(?:of\s+(?:the\s+)?(?:string|input|word|w)\s+)?mod\s+(-?\d+)\b/gi,
      '|w| mod $1'
    )
    .replace(/\b(?:the\s+|its\s+|their\s+)?length\s+mod\s+(-?\d+)\b/gi, '|w| mod $1')
    // English comparison operators
    .replace(
      /\b(?:is\s+)?greater\s+than\s+or\s+equal\s+to\b|\b(?:is\s+)?at\s+least\b|\b(?:is\s+)?no\s+less\s+than\b|\b(?:is\s+)?not\s+less\s+than\b/gi,
      ' >= '
    )
    .replace(
      /\b(?:is\s+)?less\s+than\s+or\s+equal\s+to\b|\b(?:is\s+)?at\s+most\b|\bdoes\s+not\s+exceed\b|\b(?:is\s+)?no\s+more\s+than\b|\b(?:is\s+)?not\s+greater\s+than\b/gi,
      ' <= '
    )
    .replace(
      /\b(?:is\s+)?(?:strictly\s+)?greater\s+than\b|\bexceeds\b|\b(?:is\s+)?more\s+than\b/gi,
      ' > '
    )
    .replace(/\b(?:is\s+)?(?:strictly\s+)?less\s+than\b|\bfewer\s+than\b/gi, ' < ')
    .replace(/\b(?:is\s+)?not\s+equal\s+to\b|\bdiffers\s+from\b|\b!=\b/gi, ' != ')
    .replace(/\b(?:is\s+)?equal\s+to\b|\bequals\b/gi, ' = ')
    .replace(/\blength\s+of\s*(>=|<=|>|<|=|!=)/gi, 'length $1')
    .replace(/(mod\s+-?\d+)\s+is\s+not\s+(-?\d+)/gi, '$1 != $2')
    .replace(/(mod\s+-?\d+)\s+is\s+(-?\d+)/gi, '$1 = $2')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseOp(raw: string): CompOp {
  const s = raw.trim();
  if (s === '>=' || s === '≥') return '>=';
  if (s === '<=' || s === '≤') return '<=';
  if (s === '!=' || s === '≠') return '!=';
  if (s === '>') return '>';
  if (s === '<') return '<';
  return '=';
}

function stripOuterParens(s: string): string {
  let curr = s.trim();
  while (curr.startsWith('(') && curr.endsWith(')')) {
    let depth = 0;
    let matchesOuter = true;
    for (let i = 0; i < curr.length; i++) {
      if (curr[i] === '(') depth++;
      else if (curr[i] === ')') depth--;
      if (depth === 0 && i < curr.length - 1) {
        matchesOuter = false;
        break;
      }
    }
    if (!matchesOuter || depth !== 0) break;
    curr = curr.slice(1, -1).trim();
  }
  return curr;
}

function checkBalancedParens(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth < 0) return false;
    }
  }
  return depth === 0;
}

type ClauseParseResult =
  | { kind: 'lengthMod'; expr: LengthExprNode }
  | { kind: 'spec'; spec: AutomatonSpec }
  | { kind: 'mathError'; message: string };

function validatePatternOverAlphabet(
  pat: string,
  alphabet: string[],
  isExplicitAlphabet: boolean
): string | null {
  const invalidChars = Array.from(new Set(pat.split('').filter((c) => !alphabet.includes(c))));
  if (invalidChars.length === 0) return null;
  if (isExplicitAlphabet) {
    return `Pattern '${pat}' uses symbol(s) {${invalidChars.join(', ')}} that are not in the specified alphabet Σ = {${alphabet.join(', ')}}.`;
  }
  return null;
}

function parseAtomicClause(
  rawClause: string,
  alphabet: string[],
  preferredType: AutomatonType,
  isExplicitAlphabet: boolean,
  prevClauseContext?: string,
  promptMentionsBinary?: boolean
): ClauseParseResult | null {
  let clause = normalizeMathPhrase(stripOuterParens(rawClause))
    .replace(
      /^(?:the\s+string\s+)?w\s+(?:is\s+(?:a|an)?\s*|represents\s+(?:a|an)?\s*)?(?!mod\b|%|>=|<=|!=|=|>|<)/i,
      ''
    )
    .trim();
  if (!clause) return null;

  // Handle "rejects <condition>" / "that rejects <condition>"
  const rejectPrefix = clause.match(
    /^(?:that\s+)?reject(?:s|ing)?\s+(?:all\s+)?(?:(?:binary|decimal|unary)\s+)?(?:strings?|numbers?)\s*(?:whose|that|which|with|having)?\s*(.+)$/i
  );
  if (rejectPrefix) {
    const innerRaw = rejectPrefix[1].trim();
    const flReject = parseFirstLastRelation(
      innerRaw.toLowerCase(),
      alphabet,
      preferredType,
      rawClause,
      true
    );
    if (flReject) return flReject;

    const inner = parseBooleanExpr(
      innerRaw,
      alphabet,
      preferredType,
      isExplicitAlphabet,
      Boolean(promptMentionsBinary),
      prevClauseContext
    );
    if (inner?.kind === 'mathError') return inner;
    if (inner?.kind === 'lengthMod') {
      return { kind: 'lengthMod', expr: { kind: 'not', child: inner.expr } };
    }
    if (inner?.kind === 'spec' && inner.spec.type === 'DFA') {
      return { kind: 'spec', spec: buildComplementDFA(inner.spec, rawClause) };
    }
  }

  // Handle unary NOT / ¬ prefix
  if (/^not\s+/i.test(clause) && !/^not\s+(?:contain|divisible|a\s+multiple|multiple)/i.test(clause)) {
    const innerRaw = clause.replace(/^not\s+/i, '').trim();
    const flNot = parseFirstLastRelation(
      innerRaw.toLowerCase(),
      alphabet,
      preferredType,
      rawClause,
      true
    );
    if (flNot) return flNot;

    const inner = parseAtomicClause(
      innerRaw,
      alphabet,
      preferredType,
      isExplicitAlphabet,
      prevClauseContext,
      promptMentionsBinary
    );
    if (inner?.kind === 'mathError') return inner;
    if (inner?.kind === 'lengthMod') {
      return { kind: 'lengthMod', expr: { kind: 'not', child: inner.expr } };
    }
    if (inner?.kind === 'spec' && inner.spec.type === 'DFA') {
      return { kind: 'spec', spec: buildComplementDFA(inner.spec) };
    }
  }

  // Carry over "divisible by" / "multiple of" if phrasing was "divisible by 2 but not 3"
  if (
    prevClauseContext &&
    /divisible\s+by/i.test(prevClauseContext) &&
    /^not\s+(?:by\s+)?(-?\d+)$/i.test(clause)
  ) {
    clause = `not divisible by ${clause.match(/^not\s+(?:by\s+)?(-?\d+)$/i)![1]}`;
  }
  if (
    prevClauseContext &&
    /multiple\s+of/i.test(prevClauseContext) &&
    /^not\s+(?:of\s+)?(-?\d+)$/i.test(clause)
  ) {
    clause = `not multiple of ${clause.match(/^not\s+(?:of\s+)?(-?\d+)$/i)![1]}`;
  }

  const lower = clause.toLowerCase();

  // 1. Modular comparison between two |w| mod expressions: |w| mod A >= |w| mod B
  const modCmpMatch = lower.match(
    /(?:\|\s*w\s*\||length(?:\s+of\s+(?:the\s+)?string)?)\s*(?:mod|%)\s*(-?\d+)\s*(>=|<=|!=|=|>|<)\s*(?:\|\s*w\s*\||length(?:\s+of\s+(?:the\s+)?string)?)?\s*(?:mod|%)\s*(-?\d+)/i
  );
  if (modCmpMatch) {
    const modA = Number.parseInt(modCmpMatch[1], 10);
    const op = parseOp(modCmpMatch[2]);
    const modB = Number.parseInt(modCmpMatch[3], 10);
    if (modA < 2 || modB < 2) {
      return {
        kind: 'mathError',
        message: `Invalid modulo (${modA < 2 ? modA : modB}): modular arithmetic for finite automata requires modulus n ≥ 2.`,
      };
    }
    if (lcm(modA, modB) > 40) {
      return {
        kind: 'mathError',
        message: `LCM(${modA}, ${modB}) = ${lcm(modA, modB)} states exceeds the interactive diagram cap (40 states).`,
      };
    }
    return {
      kind: 'lengthMod',
      expr: { kind: 'modCompare', modA, op, modB },
    };
  }

  // 2. Modular expression vs constant: |w| mod M <op> C   OR   |w| = C (mod M)
  const modConstA = lower.match(
    /(?:\|\s*w\s*\||length(?:\s+of\s+(?:the\s+)?string)?)\s*(?:mod|%)\s*(-?\d+)\s*(>=|<=|!=|=|>|<)\s*(-?\d+)/i
  );
  if (modConstA) {
    const modulus = Number.parseInt(modConstA[1], 10);
    const op = parseOp(modConstA[2]);
    const value = Number.parseInt(modConstA[3], 10);
    if (modulus < 2) {
      return {
        kind: 'mathError',
        message: `Invalid modulus ${modulus}: modulus n must be an integer ≥ 2.`,
      };
    }
    if (value < 0 || ((op === '=' || op === '>=') && value >= modulus)) {
      return {
        kind: 'mathError',
        message: `Invalid modular comparison: dividing by ${modulus} only produces remainders in {0, …, ${modulus - 1}}, so remainder ${value} is out of range.`,
      };
    }
    if (modulus > 36) {
      return {
        kind: 'mathError',
        message: `Modulus ${modulus} requires ${modulus} states, exceeding the 36-state display limit.`,
      };
    }
    return {
      kind: 'lengthMod',
      expr: { kind: 'modConst', modulus, op, value },
    };
  }

  const modConstB = lower.match(
    /(?:\|\s*w\s*\||length(?:\s+of\s+(?:the\s+)?string)?)\s*(>=|<=|!=|=|>|<)\s*(-?\d+)\s*\(\s*mod\s*(-?\d+)\s*\)/i
  );
  if (modConstB) {
    const op = parseOp(modConstB[1]);
    const value = Number.parseInt(modConstB[2], 10);
    const modulus = Number.parseInt(modConstB[3], 10);
    if (modulus < 2) {
      return {
        kind: 'mathError',
        message: `Invalid modulus ${modulus}: modulus n must be an integer ≥ 2.`,
      };
    }
    if (value < 0 || ((op === '=' || op === '>=') && value >= modulus)) {
      return {
        kind: 'mathError',
        message: `Invalid modular congruence: ${value} is outside remainder range {0, …, ${modulus - 1}}.`,
      };
    }
    if (modulus > 36) {
      return {
        kind: 'mathError',
        message: `Modulus ${modulus} requires ${modulus} states, exceeding the 36-state display limit.`,
      };
    }
    return {
      kind: 'lengthMod',
      expr: { kind: 'modConst', modulus, op, value },
    };
  }

  // Detect incomplete modular comparison such as "|w| mod 3 >" or "|w| mod 3 ="
  if (/(?:\|\s*w\s*\||length)\s*(?:mod|%)\s*\d+\s*(?:>=|<=|!=|=|>|<)?\s*$/i.test(lower)) {
    return {
      kind: 'mathError',
      message:
        'Incomplete modular expression: expected a comparison value or expression after the operator (for example, |w| mod 3 > |w| mod 2 or |w| mod 3 = 0).',
    };
  }

  // 3. Not divisible by M / divisible by M (on length)
  const notDivLen = lower.match(
    /(?:not\s+(?:is\s+)?(?:divisible\s+by|a\s+multiple\s+of|multiple\s+of)|doesn'?t\s+divide|cannot\s+be\s+divided\s+by)\s+(-?\d+)/i
  );
  if (notDivLen && (lower.includes('length') || prevClauseContext || !promptMentionsBinary)) {
    const m = Number.parseInt(notDivLen[1], 10);
    if (m <= 1) {
      return {
        kind: 'mathError',
        message: `Divisibility by ${m} is invalid for modular DFA construction; use divisor ≥ 2.`,
      };
    }
    if (m > 36) {
      return {
        kind: 'mathError',
        message: `Divisor ${m} requires ${m} states, exceeding the 36-state display limit.`,
      };
    }
    return {
      kind: 'lengthMod',
      expr: { kind: 'modConst', modulus: m, op: '!=', value: 0 },
    };
  }

  const divLen = lower.match(/(?:divisible\s+by|a?\s*multiple\s+of)\s+(-?\d+)/i);
  if (
    divLen &&
    (/length|\|\s*w\s*\||string\s+is\s+(?:divisible|a\s+multiple)/i.test(lower) ||
      Boolean(prevClauseContext && /length|even|odd|\|\s*w\s*\|/i.test(prevClauseContext)))
  ) {
    const m = Number.parseInt(divLen[1], 10);
    if (m <= 1) {
      return {
        kind: 'mathError',
        message: `Divisibility by ${m} is invalid; specify an integer divisor ≥ 2.`,
      };
    }
    if (m > 36) {
      return {
        kind: 'mathError',
        message: `Divisor ${m} requires ${m} states, exceeding the 36-state display limit.`,
      };
    }
    return {
      kind: 'lengthMod',
      expr: { kind: 'modConst', modulus: m, op: '=', value: 0 },
    };
  }

  // 4. Even / odd length
  if (
    /(?:even\s+length|(?:the\s+)?length(?:\s+of\s+(?:the\s+)?string)?\s+is\s+even|even\s+number\s+of\s+(?:symbols|characters|bits))/i.test(
      lower
    )
  ) {
    return { kind: 'lengthMod', expr: { kind: 'modConst', modulus: 2, op: '=', value: 0 } };
  }
  if (
    /(?:odd\s+length|(?:the\s+)?length(?:\s+of\s+(?:the\s+)?string)?\s+is\s+odd|odd\s+number\s+of\s+(?:symbols|characters|bits))/i.test(
      lower
    )
  ) {
    return { kind: 'lengthMod', expr: { kind: 'modConst', modulus: 2, op: '=', value: 1 } };
  }

  // 5. Length comparison against constant: |w| >= 3, length < 4, |w| = 2, "of length 3"
  const lenCmp = lower.match(
    /(?:\|\s*w\s*\||length(?:\s+of\s+(?:the\s+)?(?:string|w))?(?:\s+is)?)\s*(>=|<=|!=|=|>|<)\s*(-?\d+)/i
  );
  if (lenCmp) {
    const op = parseOp(lenCmp[1]);
    const k = Number.parseInt(lenCmp[2], 10);
    if (k < 0) {
      return {
        kind: 'mathError',
        message: `String length |w| cannot be negative (${k}). Use a non-negative integer k ≥ 0.`,
      };
    }
    if (k <= 12) {
      return { kind: 'spec', spec: buildLengthComparisonDFA(alphabet, op, k, rawClause) };
    }
    return {
      kind: 'mathError',
      message: `Exact length bound ${k} requires > 13 sequential states; please use k ≤ 12.`,
    };
  }

  const exactLenWordMatch = lower.match(
    /^(?:all\s+)?(?:strings?\s+)?(?:of\s+|with\s+)?(?:exact\s+)?length\s+(?:of\s+|is\s+)?(zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)$/i
  );
  if (exactLenWordMatch) {
    const wordMap: Record<string, number> = {
      zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5,
      six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    };
    const rawK = exactLenWordMatch[1].toLowerCase();
    const k = rawK in wordMap ? wordMap[rawK] : Number.parseInt(rawK, 10);
    if (k <= 12) {
      return { kind: 'spec', spec: buildLengthComparisonDFA(alphabet, '=', k, rawClause) };
    }
  }

  // 6. Symbol count modular comparison: n_0(w) mod 2 = n_1(w) mod 2
  const symModCmp = lower.match(
    /(?:n_([a-z0-9])\(w\)|count\s*\(\s*['"]?([a-z0-9])['"]?\s*\)|number\s+of\s+['"]?(zeros?|ones?|[a-z0-9])['"]?(?:'?s)?\b)\s*(?:mod|%)\s*(\d+)\s*(>=|<=|!=|=|>|<)\s*(?:n_([a-z0-9])\(w\)|count\s*\(\s*['"]?([a-z0-9])['"]?\s*\)|number\s+of\s+['"]?(zeros?|ones?|[a-z0-9])['"]?(?:'?s)?\b)\s*(?:mod|%)\s*(\d+)/i
  );
  if (symModCmp) {
    const normSym = (s?: string) =>
      !s ? '' : s.startsWith('zero') ? '0' : s.startsWith('one') ? '1' : s;
    const symA = normSym(symModCmp[1] || symModCmp[2] || symModCmp[3]);
    const modA = Number.parseInt(symModCmp[4], 10);
    const op = parseOp(symModCmp[5]);
    const symB = normSym(symModCmp[6] || symModCmp[7] || symModCmp[8]);
    const modB = Number.parseInt(symModCmp[9], 10);
    if (modA < 2 || modB < 2) {
      return {
        kind: 'mathError',
        message: 'Symbol count moduli must be integers ≥ 2.',
      };
    }
    if (symA && symB) {
      const symErr =
        validatePatternOverAlphabet(symA, alphabet, isExplicitAlphabet) ||
        validatePatternOverAlphabet(symB, alphabet, isExplicitAlphabet);
      if (symErr) return { kind: 'mathError', message: symErr };
    }
    if (
      symA &&
      symB &&
      alphabet.includes(symA) &&
      alphabet.includes(symB) &&
      modA * modB <= 36
    ) {
      return {
        kind: 'spec',
        spec: buildSymbolModCompareDFA(alphabet, symA, modA, op, symB, modB, rawClause),
      };
    }
  }

  // 7. Single symbol count modular condition
  const symModSingle = lower.match(
    /(?:n_([a-z0-9])\(w\)|count\s*(?:of\s*)?\(?\s*['"]?(zeros?|ones?|[a-z0-9])['"]?\s*\)?|number\s+of\s+['"]?(zeros?|ones?|[a-z0-9])['"]?(?:'?s)?\b)\s*(?:mod|%)\s*(-?\d+)\s*(>=|<=|!=|=|>|<)\s*(-?\d+)/i
  );
  if (symModSingle) {
    const rawS = symModSingle[1] || symModSingle[2] || symModSingle[3];
    const sym = rawS.startsWith('zero') ? '0' : rawS.startsWith('one') ? '1' : rawS;
    const modulus = Number.parseInt(symModSingle[4], 10);
    const op = parseOp(symModSingle[5]);
    const val = Number.parseInt(symModSingle[6], 10);
    if (modulus < 2) {
      return { kind: 'mathError', message: `Invalid modulus ${modulus}: must be ≥ 2.` };
    }
    if (val < 0 || ((op === '=' || op === '>=') && val >= modulus)) {
      return {
        kind: 'mathError',
        message: `Remainder ${val} is outside range {0, …, ${modulus - 1}} for mod ${modulus}.`,
      };
    }
    const symErr = validatePatternOverAlphabet(sym, alphabet, isExplicitAlphabet);
    if (symErr) return { kind: 'mathError', message: symErr };
    if (alphabet.includes(sym) && modulus <= 24) {
      return {
        kind: 'spec',
        spec: buildCountModDFA(alphabet, sym, modulus, val, rawClause, op),
      };
    }
  }

  const parityMatch = lower.match(
    /(even|odd)\s+(?:number|numbers|count)\s+of\s+['"`]?(zeros?|ones?|[a-z0-9])['"`]?(?:'?s)?\b/i
  );
  if (parityMatch) {
    const rawS = parityMatch[2];
    const sym = rawS.startsWith('zero') ? '0' : rawS.startsWith('one') ? '1' : rawS;
    const symErr = validatePatternOverAlphabet(sym, alphabet, isExplicitAlphabet);
    if (symErr) return { kind: 'mathError', message: symErr };
    if (alphabet.includes(sym)) {
      return {
        kind: 'spec',
        spec: buildCountModDFA(
          alphabet,
          sym,
          2,
          parityMatch[1] === 'even' ? 0 : 1,
          rawClause,
          '='
        ),
      };
    }
  }

  // 7b. Exact or threshold symbol count comparison (e.g. "contains at least 2 zeros", "exactly 3 a's", "n_0(w) >= 2")
  const symCmpFormal = lower.match(
    /(?:n_([a-z0-9])\(w\)|count\s*\(\s*['"]?([a-z0-9])['"]?\s*\))\s*(>=|<=|!=|=|>|<)\s*(-?\d+)/i
  );
  if (symCmpFormal && !/(?:mod|%)/i.test(lower)) {
    const sym = symCmpFormal[1] || symCmpFormal[2];
    const op = parseOp(symCmpFormal[3]);
    const k = Number.parseInt(symCmpFormal[4], 10);
    if (k < 0 || (op === '<' && k === 0)) {
      return { kind: 'mathError', message: `Symbol count cannot be negative (${k}).` };
    }
    const symErr = validatePatternOverAlphabet(sym, alphabet, isExplicitAlphabet);
    if (symErr) return { kind: 'mathError', message: symErr };
    if (alphabet.includes(sym) && k <= 12) {
      return {
        kind: 'spec',
        spec: buildSymbolCountComparisonDFA(alphabet, sym, op, k, rawClause),
      };
    }
  }

  const symCountPhrase = lower.match(
    /(?:contains?|has|have|having|with)?\s*(>=|<=|!=|=|>|<|at\s+least|at\s+most|exactly|more\s+than|greater\s+than|fewer\s+than|less\s+than)?\s*(zero|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\s+(zeros?|ones?|['"`]?[a-z0-9]['"`]?(?:'?s)?)\b/i
  );
  if (
    symCountPhrase &&
    !/\b(?:every|each)\b.+\bfollowed\s+by\b/i.test(lower) &&
    !/^(?:is|as|us|in|on|of|to|by|or|at|no|so|if|it|do|be|we|he|me)$/i.test(
      symCountPhrase[3].trim()
    )
  ) {
    const opWord = (symCountPhrase[1] ?? 'exactly').toLowerCase().trim();
    const numRaw = symCountPhrase[2].toLowerCase();
    const wordToNum: Record<string, number> = {
      zero: 0,
      one: 1,
      two: 2,
      three: 3,
      four: 4,
      five: 5,
      six: 6,
      seven: 7,
      eight: 8,
      nine: 9,
      ten: 10,
    };
    const k = numRaw in wordToNum ? wordToNum[numRaw] : Number.parseInt(numRaw, 10);
    let rawSym = symCountPhrase[3].replace(/^['"`]|['"`]$/g, '');
    if (rawSym.endsWith("'s")) rawSym = rawSym.slice(0, -2);
    else if (rawSym.length === 2 && rawSym.endsWith('s') && !/zeros?|ones?/.test(rawSym)) {
      rawSym = rawSym.slice(0, 1);
    }
    const sym = /^zeros?$/.test(rawSym) ? '0' : /^ones?$/.test(rawSym) ? '1' : rawSym;
    if (sym.length === 1 && (alphabet.includes(sym) || /^[0-9a-z]$/.test(sym))) {
      const symErr = validatePatternOverAlphabet(sym, alphabet, isExplicitAlphabet);
      if (symErr) return { kind: 'mathError', message: symErr };
      if (alphabet.includes(sym) && k >= 0 && k <= 12) {
        const op: CompOp =
          opWord === '>=' || opWord.includes('least')
            ? '>='
            : opWord === '<=' || opWord.includes('most')
              ? '<='
              : opWord === '>' || opWord.includes('more') || opWord.includes('greater')
                ? '>'
                : opWord === '<' || opWord.includes('fewer') || opWord.includes('less')
                  ? '<'
                  : opWord === '!='
                    ? '!='
                    : '=';
        if (op === '<' && k === 0) {
          return { kind: 'mathError', message: 'Symbol count cannot be negative (< 0).' };
        }
        return {
          kind: 'spec',
          spec: buildSymbolCountComparisonDFA(alphabet, sym, op, k, rawClause),
        };
      }
    }
  }

  // 8. Semantic First-and-Last Symbol Relation (MUST precede literal starts/ends matching!)
  const firstLastResult = parseFirstLastRelation(lower, alphabet, preferredType, rawClause, false);
  if (firstLastResult) {
    return firstLastResult;
  }

  // 9. Base-B numerical divisibility (binary / decimal / digit alphabets)
  const isDigitAlphabet = alphabet.length >= 2 && alphabet.every((s, idx) => s === String(idx));
  const valueModMatch = lower.match(
    /(?:value(?:\s+of\s+w)?|val\(w\)|\bw\b)\s*(?:mod|%)\s*(-?\d+)\s*(>=|<=|!=|=|>|<)\s*(-?\d+)/i
  );
  if (valueModMatch && !/\|\s*w\s*\||length/i.test(lower)) {
    const k = Number.parseInt(valueModMatch[1], 10);
    const op = parseOp(valueModMatch[2]);
    const rem = Number.parseInt(valueModMatch[3], 10);
    if (k <= 1) {
      return {
        kind: 'mathError',
        message: `Divisibility by ${k} is invalid; specify an integer divisor ≥ 2.`,
      };
    }
    if (rem < 0 || rem >= k) {
      return {
        kind: 'mathError',
        message: `Remainder ${rem} is outside {0, …, ${k - 1}} for modulo ${k}.`,
      };
    }
    if (op === '=' && isDigitAlphabet && k <= 25) {
      return { kind: 'spec', spec: buildDivisibleByDFA(k, alphabet, rawClause, rem) };
    }
  }

  const divNum = lower.match(
    /(?:divisible\s+by|multiple(?:s)?\s+(?:of|by)|congruent\s+to\s+0\s*\(\s*mod)\s+(-?\d+)/i
  );
  if (divNum && !/length|\|\s*w\s*\|/i.test(lower)) {
    const k = Number.parseInt(divNum[1], 10);
    if (k <= 1) {
      return {
        kind: 'mathError',
        message: `Divisibility by ${k} is invalid; specify an integer divisor ≥ 2.`,
      };
    }
    if (isDigitAlphabet) {
      if (k <= 25) {
        return { kind: 'spec', spec: buildDivisibleByDFA(k, alphabet, rawClause) };
      }
      return {
        kind: 'mathError',
        message: `Divisor ${k} requires ${k} remainder states; please use divisor ≤ 25.`,
      };
    }
    if (!promptMentionsBinary && isExplicitAlphabet) {
      return null; // Ambiguous over non-digit alphabet -> let clarification handle
    }
    if (promptMentionsBinary) {
      if (k <= 25) {
        return { kind: 'spec', spec: buildDivisibleByDFA(k, ['0', '1'], rawClause) };
      }
      return {
        kind: 'mathError',
        message: `Divisor ${k} requires ${k} remainder states; please use divisor ≤ 25.`,
      };
    }
  }

  // 10. Positional single-symbol phrasings ("first symbol is a", "last character is b")
  const firstPosMatch = lower.match(
    /\b(?:first|starting|initial)\s+(?:alphabet\s+)?(?:symbol|letter|character|char|digit|bit)\s+(?:is|=)\s+(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (firstPosMatch) {
    const rest = lower.slice((firstPosMatch.index ?? 0) + firstPosMatch[0].length);
    const tok = extractPatternToken(firstPosMatch[1], rest, alphabet, isExplicitAlphabet);
    if (tok.kind === 'mathError') return tok;
    if (tok.kind === 'ok') {
      return {
        kind: 'spec',
        spec:
          preferredType === 'NFA'
            ? buildStartsWithNFA(alphabet, tok.pat, rawClause)
            : buildStartsWithDFA(alphabet, tok.pat, rawClause),
      };
    }
  }

  const lastPosMatch = lower.match(
    /\b(?:last|ending|final|trailing)\s+(?:alphabet\s+)?(?:symbol|letter|character|char|digit|bit)\s+(?:is|=)\s+(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (lastPosMatch) {
    const rest = lower.slice((lastPosMatch.index ?? 0) + lastPosMatch[0].length);
    const tok = extractPatternToken(lastPosMatch[1], rest, alphabet, isExplicitAlphabet);
    if (tok.kind === 'mathError') return tok;
    if (tok.kind === 'ok') {
      return {
        kind: 'spec',
        spec:
          preferredType === 'NFA'
            ? buildEndsWithNFA(alphabet, tok.pat, rawClause)
            : buildEndsWithDFA(alphabet, tok.pat, rawClause),
      };
    }
  }

  // 10b. "every X is (immediately) followed by Y" -> (other | X Y)*
  const everyFollowedMatch = lower.match(
    /\b(?:every|each)\s+['"`]?([a-z0-9])['"`]?\s+is\s+(?:immediately\s+)?followed\s+by\s+['"`]?([a-z0-9]+)['"`]?/i
  );
  if (everyFollowedMatch) {
    const symX = everyFollowedMatch[1];
    const patY = everyFollowedMatch[2];
    const err =
      validatePatternOverAlphabet(symX, alphabet, isExplicitAlphabet) ||
      validatePatternOverAlphabet(patY, alphabet, isExplicitAlphabet);
    if (err) return { kind: 'mathError', message: err };
    if (alphabet.includes(symX) && patY.split('').every((c) => alphabet.includes(c))) {
      const others = alphabet.filter((s) => s !== symX);
      const regexExpr =
        others.length > 0 ? `(${others.join('|')}|${symX}${patY})*` : `(${symX}${patY})*`;
      const nfa = buildRegexNFA(regexExpr, alphabet, rawClause);
      if (nfa) {
        if (preferredType === 'DFA') {
          const dfa = convertNFAToDFA(nfa, rawClause);
          if (dfa) return { kind: 'spec', spec: dfa };
        }
        return { kind: 'spec', spec: nfa };
      }
    }
  }

  // 10c. N-th symbol from right/end or left/start
  const ordinalToNum = (raw: string): number | null => {
    const m: Record<string, number> = {
      first: 1, '1st': 1, second: 2, '2nd': 2, third: 3, '3rd': 3,
      fourth: 4, '4th': 4, fifth: 5, '5th': 5, sixth: 6, '6th': 6,
    };
    const key = raw.toLowerCase();
    if (key in m) return m[key];
    const numMatch = key.match(/^(\d+)(?:st|nd|rd|th)?$/);
    return numMatch ? Number.parseInt(numMatch[1], 10) : null;
  };
  const nthFromEndMatch = lower.match(
    /\b(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|sixth|6th|\d+(?:st|nd|rd|th))\s+(?:last\s+)?(?:symbol|letter|character|char|digit|bit)?\s*(?:from\s+(?:the\s+)?(?:right|end)\s+)?(?:is|=)\s+['"`]?([a-z0-9])['"`]?/i
  );
  if (
    nthFromEndMatch &&
    (/from\s+(?:the\s+)?(?:right|end)/i.test(lower) || /\blast\b/i.test(lower))
  ) {
    const posK = ordinalToNum(nthFromEndMatch[1]);
    const sym = nthFromEndMatch[2];
    const err = validatePatternOverAlphabet(sym, alphabet, isExplicitAlphabet);
    if (err) return { kind: 'mathError', message: err };
    if (posK && posK >= 1 && posK <= 5 && alphabet.includes(sym)) {
      const anySym = `(${alphabet.join('|')})`;
      const tail = posK > 1 ? anySym.repeat(posK - 1) : '';
      const regexExpr = `${anySym}*${sym}${tail}`;
      const nfa = buildRegexNFA(regexExpr, alphabet, rawClause);
      if (nfa) {
        if (preferredType === 'DFA') {
          const dfa = convertNFAToDFA(nfa, rawClause);
          if (dfa) return { kind: 'spec', spec: dfa };
        }
        return { kind: 'spec', spec: nfa };
      }
    }
  }
  const nthFromStartMatch = lower.match(
    /\b(first|1st|second|2nd|third|3rd|fourth|4th|fifth|5th|sixth|6th|\d+(?:st|nd|rd|th))\s+(?:symbol|letter|character|char|digit|bit)\s*(?:from\s+(?:the\s+)?(?:left|start|beginning)\s+)?(?:is|=)\s+['"`]?([a-z0-9])['"`]?/i
  );
  if (nthFromStartMatch && !/from\s+(?:the\s+)?(?:right|end)|\blast\b/i.test(lower)) {
    const posK = ordinalToNum(nthFromStartMatch[1]);
    const sym = nthFromStartMatch[2];
    const err = validatePatternOverAlphabet(sym, alphabet, isExplicitAlphabet);
    if (err) return { kind: 'mathError', message: err };
    if (posK && posK >= 1 && posK <= 6 && alphabet.includes(sym)) {
      const anySym = `(${alphabet.join('|')})`;
      const head = posK > 1 ? anySym.repeat(posK - 1) : '';
      const regexExpr = `${head}${sym}${anySym}*`;
      const nfa = buildRegexNFA(regexExpr, alphabet, rawClause);
      if (nfa) {
        if (preferredType === 'DFA') {
          const dfa = convertNFAToDFA(nfa, rawClause);
          if (dfa) return { kind: 'spec', spec: dfa };
        }
        return { kind: 'spec', spec: nfa };
      }
    }
  }

  // 11. Pattern constraints (guarded by extractPatternToken so English words never become symbols)
  const noConsec = lower.match(
    /no\s+(?:two\s+)?consecutive\s+['"`]?(zeros?|ones?|[01ab])['"`]?(?:'?s)?\b/i
  );
  if (noConsec) {
    const rawS = noConsec[1];
    const ch = rawS.startsWith('zero') ? '0' : rawS.startsWith('one') ? '1' : rawS;
    const patErr = validatePatternOverAlphabet(ch, alphabet, isExplicitAlphabet);
    if (patErr) return { kind: 'mathError', message: patErr };
    if (alphabet.includes(ch)) {
      return { kind: 'spec', spec: buildNotContainsDFA(alphabet, `${ch}${ch}`, rawClause) };
    }
  }

  const notStartsMatch = lower.match(
    /(?:does\s+not|doesn'?t|do\s+not|not)\s+(?:start|starts|starting|begin|begins|beginning)\s+(?:with|in|on)\s+(?:(?:the\s+)?(?:prefix|substring|pattern|symbol|letter|character|string)\s+)?(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (notStartsMatch) {
    const rest = lower.slice((notStartsMatch.index ?? 0) + notStartsMatch[0].length);
    const tok = extractPatternToken(notStartsMatch[1], rest, alphabet, isExplicitAlphabet);
    if (tok.kind === 'mathError') return tok;
    if (tok.kind === 'ok') {
      return {
        kind: 'spec',
        spec: buildComplementDFA(buildStartsWithDFA(alphabet, tok.pat), rawClause),
      };
    }
  }

  const notEndsMatch = lower.match(
    /(?:does\s+not|doesn'?t|do\s+not|not)\s+(?:end|ends|ending|finish|finishes|finishing)\s+(?:with|in|on)\s+(?:(?:the\s+)?(?:suffix|substring|pattern|symbol|letter|character|string)\s+)?(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (notEndsMatch) {
    const rest = lower.slice((notEndsMatch.index ?? 0) + notEndsMatch[0].length);
    const tok = extractPatternToken(notEndsMatch[1], rest, alphabet, isExplicitAlphabet);
    if (tok.kind === 'mathError') return tok;
    if (tok.kind === 'ok') {
      return {
        kind: 'spec',
        spec: buildComplementDFA(buildEndsWithDFA(alphabet, tok.pat), rawClause),
      };
    }
  }

  const notContainsMatch = lower.match(
    /(?:not\s+contain(?:s|ing)?|avoid(?:s|ing)?|without|does\s+not\s+contain|never\s+contains?)\s+(?:(?:the\s+)?(?:substring|pattern|symbol|letter|character|string)\s+)?(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (notContainsMatch) {
    const rest = lower.slice((notContainsMatch.index ?? 0) + notContainsMatch[0].length);
    const tok = extractPatternToken(notContainsMatch[1], rest, alphabet, isExplicitAlphabet);
    if (tok.kind === 'mathError') return tok;
    if (tok.kind === 'ok') {
      return { kind: 'spec', spec: buildNotContainsDFA(alphabet, tok.pat, rawClause) };
    }
  }

  const endsMatch = lower.match(
    /(?:end(?:s|ing)?|finish(?:es|ing)?)\s+(?:with|in|on)\s+(?:(?:the\s+)?(?:substring|suffix|pattern|symbol|letter|character|string)\s+)?(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (endsMatch) {
    const rest = lower.slice((endsMatch.index ?? 0) + endsMatch[0].length);
    const tok = extractPatternToken(endsMatch[1], rest, alphabet, isExplicitAlphabet);
    if (tok.kind === 'mathError') return tok;
    if (tok.kind === 'ok') {
      return {
        kind: 'spec',
        spec:
          preferredType === 'NFA'
            ? buildEndsWithNFA(alphabet, tok.pat, rawClause)
            : buildEndsWithDFA(alphabet, tok.pat, rawClause),
      };
    }
  }

  const startsMatch = lower.match(
    /(?:start(?:s|ing)?|begin(?:s|ning)?)\s+(?:with|in|on)\s+(?:(?:the\s+)?(?:prefix|substring|pattern|symbol|letter|character|string)\s+)?(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (startsMatch) {
    const rest = lower.slice((startsMatch.index ?? 0) + startsMatch[0].length);
    const tok = extractPatternToken(startsMatch[1], rest, alphabet, isExplicitAlphabet);
    if (tok.kind === 'mathError') return tok;
    if (tok.kind === 'ok') {
      return {
        kind: 'spec',
        spec:
          preferredType === 'NFA'
            ? buildStartsWithNFA(alphabet, tok.pat, rawClause)
            : buildStartsWithDFA(alphabet, tok.pat, rawClause),
      };
    }
  }

  const containsMatch = lower.match(
    /(?:contain(?:s|ing)?|has|having)\s+(?:(?:the\s+)?(?:substring|pattern|symbol|letter|character|string)\s+)?(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (containsMatch) {
    const rest = lower.slice((containsMatch.index ?? 0) + containsMatch[0].length);
    const tok = extractPatternToken(containsMatch[1], rest, alphabet, isExplicitAlphabet);
    if (tok.kind === 'mathError') return tok;
    if (tok.kind === 'ok') {
      return {
        kind: 'spec',
        spec:
          preferredType === 'NFA'
            ? buildContainsNFA(alphabet, tok.pat, rawClause)
            : buildContainsDFA(alphabet, tok.pat, rawClause),
      };
    }
  }

  // 12. Regular expression literal in clause
  const regexCandidate = clause
    .replace(/^(?:strings?\s+matching|language(?:\s+of)?|regular\s+expression|regex|l\s*=\s*)/i, '')
    .trim();
  if (/^[a-zA-Z0-9()|*+?·.εϵλ\s]+$/.test(regexCandidate) && /[()*+|?]/.test(regexCandidate)) {
    const nfa = buildRegexNFA(regexCandidate, alphabet, rawClause);
    if (nfa) {
      if (preferredType === 'DFA') {
        const dfa = convertNFAToDFA(nfa, rawClause);
        if (dfa) return { kind: 'spec', spec: dfa };
      }
      return { kind: 'spec', spec: nfa };
    }
  }

  return null;
}

function stripBoilerplate(prompt: string): string {
  return unwrapSetBuilder(prompt)
    .replace(
      /^(?:construct|build|design|make|create|draw|find|give)\s+(?:a|an|the)?\s*(?:minimal\s+)?(?:finite\s+automaton|automaton|ε-nfa|epsilon-nfa|dfa|nfa)\b\s*/i,
      ''
    )
    .replace(/\bover\s+(?:the\s+alphabet\s+)?(?:(?:Σ|sigma)\s*=?\s*)?\{[^}]+\}\s*/gi, '')
    .replace(/^(?:for(?:\s+the\s+language(?:\s+of)?)?|that\s+accepts|accepting|recognizing|matching)\s+/i, '')
    .replace(
      /\b(?:that\s+accepts|accepting|for\s+the\s+language|for(?=\s+(?:all\s+)?(?:(?:binary|decimal|unary)\s+)?(?:strings?|numbers?))|recognizing|such\s+that|so\s+that|where)\b\s*/gi,
      ''
    )
    .replace(
      /^(?:all\s+)?(?:(?:binary|decimal|unary)\s+)?(?:strings?|numbers?)\s+(?:in\s+(?:Σ|\{[^}]+\})\s*\*?\s*)?(?:whose\s+(?:length|numerical\s+value|value)\s+satisfies\s+the\s+condition\s+that\s+|that\s+satisfy\s+the\s+condition\s+that\s+|whose\s+(?:numerical\s+value|value)\s+(?:is\s+)?|whose\s+|that\s+|which\s+|representing\s+|having\s+|with\s+|of\s+)?/i,
      ''
    )
    .replace(/^(?:the\s+)?(?:binary|decimal)\s+(?:string|number|value)\s+(?:is\s+)?/i, '')
    .replace(/\s+in\s+(?:binary|decimal)\s*$/i, '')
    .replace(/[.]+$/g, '')
    .trim();
}

/**
 * Splits text at top-level (parenthesis depth 0) occurrences of a list of regex delimiters.
 */
function splitTopLevel(
  text: string,
  opKind: 'OR' | 'AND'
): { parts: string[]; ops: ('AND' | 'OR')[] } | null {
  const regex =
    opKind === 'OR'
      ? /(?:,\s*|\s+)or\s+/gi
      : /\s+(?:and|but|while)\s+|,\s*(?:and\s+)?/gi;

  const splitPoints: { start: number; end: number }[] = [];
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(') depth++;
    else if (text[i] === ')') depth = Math.max(0, depth - 1);
    else if (depth === 0) {
      regex.lastIndex = i;
      const m = regex.exec(text);
      if (m && m.index === i) {
        if (opKind === 'AND') {
          const before = text.slice(0, i).trim();
          const after = text.slice(i + m[0].length).trim();
          // Do not split atomic relational phrases like "begin and end" or "first and last"
          if (
            /\b(?:begin|begins|beginning|start|starts|starting|first|initial)$/i.test(before) &&
            /^(?:the\s+)?(?:end|ends|ending|finish|finishes|finishing|last|final)\b/i.test(after)
          ) {
            i = i + m[0].length - 1;
            continue;
          }
        }
        splitPoints.push({ start: i, end: i + m[0].length });
        i = i + m[0].length - 1;
      }
    }
  }

  if (splitPoints.length === 0) return null;

  const parts: string[] = [];
  const ops: ('AND' | 'OR')[] = [];
  let cursor = 0;
  for (const pt of splitPoints) {
    parts.push(text.slice(cursor, pt.start).trim());
    ops.push(opKind);
    cursor = pt.end;
  }
  parts.push(text.slice(cursor).trim());
  if (parts.some((p) => p.length === 0)) return null;
  return { parts, ops };
}

function tryCollapseOrToFirstLast(
  parts: string[],
  alphabet: string[],
  preferredType: AutomatonType,
  rawExpr: string
): AutomatonSpec | null {
  if (alphabet.length < 2 || alphabet.length > 6) return null;
  const pairs: { first: string; last: string }[] = [];
  for (const p of parts) {
    const m = p.match(
      /^(?:both\s+)?(?:start(?:s|ing)?|begin(?:s|ning)?)\s+(?:with|in|on)\s+['"`]?([a-z0-9]+)['"`]?\s+and\s+(?:end(?:s|ing)?|finish(?:es|ing)?)\s+(?:with|in|on)\s+['"`]?([a-z0-9]+)['"`]?$/i
    );
    if (!m) return null;
    pairs.push({ first: cleanPatternToken(m[1]), last: cleanPatternToken(m[2]) });
  }
  // Check if pairs cover exactly all (s, s) across Σ
  if (
    pairs.length === alphabet.length &&
    alphabet.every((sym) => pairs.some((pr) => pr.first === sym && pr.last === sym))
  ) {
    return preferredType === 'NFA'
      ? buildFirstLastRelationNFA(alphabet, 'same', rawExpr)
      : buildFirstLastRelationDFA(alphabet, 'same', rawExpr);
  }
  // Check if pairs cover all (s_i, s_j) with i !== j across Σ
  const expectedDiffCount = alphabet.length * (alphabet.length - 1);
  if (
    pairs.length === expectedDiffCount &&
    alphabet.every((s1) =>
      alphabet.every((s2) => s1 === s2 || pairs.some((pr) => pr.first === s1 && pr.last === s2))
    )
  ) {
    return preferredType === 'NFA'
      ? buildFirstLastRelationNFA(alphabet, 'different', rawExpr)
      : buildFirstLastRelationDFA(alphabet, 'different', rawExpr);
  }
  return null;
}

function parseBooleanExpr(
  rawExpr: string,
  alphabet: string[],
  preferredType: AutomatonType,
  isExplicitAlphabet: boolean,
  promptMentionsBinary: boolean,
  prevContext?: string
): ClauseParseResult | null {
  const expr = stripOuterParens(rawExpr);
  if (!expr) return null;

  // Unary NOT around parenthesized group: not (...)
  if (/^not\s*\(/i.test(expr)) {
    const rest = expr.replace(/^not\s*/i, '').trim();
    if (rest.startsWith('(') && stripOuterParens(rest) !== rest) {
      const inner = parseBooleanExpr(
        stripOuterParens(rest),
        alphabet,
        preferredType,
        isExplicitAlphabet,
        promptMentionsBinary,
        prevContext
      );
      if (inner?.kind === 'mathError') return inner;
      if (inner?.kind === 'lengthMod') {
        return { kind: 'lengthMod', expr: { kind: 'not', child: inner.expr } };
      }
      if (inner?.kind === 'spec' && inner.spec.type === 'DFA') {
        return { kind: 'spec', spec: buildComplementDFA(inner.spec) };
      }
    }
  }

  // Try top-level OR first (lower precedence)
  const orSplit = splitTopLevel(expr, 'OR');
  if (orSplit) {
    const collapsed = tryCollapseOrToFirstLast(orSplit.parts, alphabet, preferredType, rawExpr);
    if (collapsed) {
      return { kind: 'spec', spec: collapsed };
    }
    const parsed: ClauseParseResult[] = [];
    for (let i = 0; i < orSplit.parts.length; i++) {
      const r = parseBooleanExpr(
        orSplit.parts[i],
        alphabet,
        preferredType,
        isExplicitAlphabet,
        promptMentionsBinary,
        i > 0 ? orSplit.parts[i - 1] : prevContext
      );
      if (!r) return null;
      if (r.kind === 'mathError') return r;
      parsed.push(r);
    }
    return combineClauseResults(parsed, orSplit.ops, alphabet, preferredType);
  }

  // Try top-level AND / BUT / WHILE / comma
  const andSplit = splitTopLevel(expr, 'AND');
  if (andSplit) {
    const parsed: ClauseParseResult[] = [];
    for (let i = 0; i < andSplit.parts.length; i++) {
      const r = parseBooleanExpr(
        andSplit.parts[i],
        alphabet,
        preferredType,
        isExplicitAlphabet,
        promptMentionsBinary,
        i > 0 ? andSplit.parts[i - 1] : prevContext
      );
      if (!r) return null;
      if (r.kind === 'mathError') return r;
      parsed.push(r);
    }
    return combineClauseResults(parsed, andSplit.ops, alphabet, preferredType);
  }

  return parseAtomicClause(
    expr,
    alphabet,
    preferredType,
    isExplicitAlphabet,
    prevContext,
    promptMentionsBinary
  );
}

function combineClauseResults(
  parsedParts: ClauseParseResult[],
  ops: ('AND' | 'OR')[],
  alphabet: string[],
  preferredType: AutomatonType
): ClauseParseResult {
  if (parsedParts.every((p) => p.kind === 'lengthMod')) {
    const exprs = parsedParts.map((p) => (p as { kind: 'lengthMod'; expr: LengthExprNode }).expr);
    let combined = exprs[0];
    for (let i = 1; i < exprs.length; i++) {
      combined = {
        kind: ops[i - 1] === 'OR' ? 'or' : 'and',
        left: combined,
        right: exprs[i],
      };
    }
    const totalLcm = lcmAll(collectModuli(combined));
    if (totalLcm > 40) {
      return {
        kind: 'mathError',
        message: `Combined modular expression requires LCM = ${totalLcm} states, exceeding the 40-state visualization limit.`,
      };
    }
    return { kind: 'lengthMod', expr: combined };
  }

  const specs: AutomatonSpec[] = parsedParts.map((p) => {
    if (p.kind === 'lengthMod') {
      return buildModularLengthDFA(alphabet, p.expr);
    }
    const spec = (p as { kind: 'spec'; spec: AutomatonSpec }).spec;
    if (preferredType === 'DFA' && spec.type === 'NFA') {
      return convertNFAToDFA(spec) ?? spec;
    }
    return spec;
  });

  let combinedSpec = specs[0];
  for (let i = 1; i < specs.length; i++) {
    const op = ops[i - 1];
    if (preferredType === 'NFA') {
      combinedSpec =
        op === 'OR'
          ? buildUnionNFA(combinedSpec, specs[i])
          : buildProductNFA(combinedSpec, specs[i]);
    } else {
      combinedSpec = buildProductDFA(combinedSpec, specs[i], op);
    }
  }
  return { kind: 'spec', spec: combinedSpec };
}

function inferProblemInterpretation(spec: AutomatonSpec): ProblemInterpretation {
  let category: ProblemCategory = 'Substring / Prefix / Suffix Pattern';
  const operations: string[] = [];
  let constructionMethod = 'State-Tracking Automaton Construction';

  if (spec.remainderDerivation) {
    category = 'Length Condition';
    for (const m of spec.remainderDerivation.moduli) {
      operations.push(`|w| mod ${m}`);
    }
    if (spec.remainderDerivation.moduli.length > 1) {
      operations.push(`LCM(${spec.remainderDerivation.moduli.join(', ')}) = ${spec.remainderDerivation.lcm}`);
    }
    if (/>=|<=|!=|>|<|=/.test(spec.requiredCondition)) {
      operations.push(`Condition: ${spec.requiredCondition}`);
    }
    constructionMethod =
      spec.remainderDerivation.moduli.length > 1
        ? 'LCM Modular Remainder Construction'
        : 'Modular Length Remainder Construction';
  } else if (spec.productDerivation) {
    category = 'Combined Condition';
    operations.push(`Operator: ${spec.productDerivation.operator}`);
    for (const comp of spec.productDerivation.components) {
      operations.push(comp);
    }
    constructionMethod = spec.productDerivation.wasMinimized
      ? 'Product Automaton + Hopcroft Minimization'
      : spec.type === 'NFA'
        ? 'NFA Product / Union / ε-Bridge Construction'
        : 'Cartesian Product DFA Construction';
  } else if (spec.id.includes('regex') || spec.title.includes('Regular Expression')) {
    category = 'Regular Expression';
    operations.push('Union / Concatenation / Kleene Closure');
    constructionMethod = "Thompson's ε-NFA Construction";
  } else if (spec.id.startsWith('dfa-div-')) {
    category = 'Numerical Divisibility';
    operations.push(`Horner Base-${spec.alphabet.length} Remainder Update`);
    constructionMethod = 'Modular Arithmetic Residue Construction';
  } else if (spec.id.startsWith('dfa-first-last-') || spec.id.startsWith('nfa-first-last-')) {
    category = 'First & Last Symbol Relation';
    operations.push(spec.requiredCondition);
    constructionMethod =
      spec.type === 'NFA'
        ? 'Non-Deterministic First-Last Branching'
        : 'First & Last Symbol Pair-State Construction';
  } else if (spec.id.startsWith('dfa-countcmp-')) {
    category = 'Symbol Count Condition';
    operations.push(spec.requiredCondition);
    constructionMethod = 'Sequential Symbol Count Threshold Construction';
  } else if (spec.id.startsWith('dfa-count-') || spec.id.startsWith('dfa-symmod-')) {
    category = 'Symbol Count Condition';
    operations.push(spec.requiredCondition);
    constructionMethod = 'Modular Symbol Counter Construction';
  } else if (spec.id.startsWith('dfa-len-')) {
    category = 'Length Condition';
    operations.push(spec.requiredCondition);
    constructionMethod = 'Sequential Length Threshold Construction';
  } else if (spec.id.includes('ends') || spec.id.includes('starts') || spec.id.includes('contains')) {
    category = 'Substring / Prefix / Suffix Pattern';
    operations.push(spec.requiredCondition);
    constructionMethod =
      spec.type === 'NFA'
        ? 'Non-Deterministic Branching Construction'
        : spec.id.includes('not-contains')
          ? 'Substring Overlap + DFA Complementation'
          : 'KMP Prefix-Overlap Construction';
  }

  return {
    automatonType: spec.type,
    alphabet: spec.alphabet,
    category,
    operations: operations.length > 0 ? operations : [spec.requiredCondition],
    constructionMethod,
    plainEnglish: spec.understanding,
  };
}

export function attachProblemInterpretation(spec: AutomatonSpec): AutomatonSpec {
  if (!spec.problemInterpretation) {
    spec.problemInterpretation = inferProblemInterpretation(spec);
  }
  return spec;
}

export function tryParseAndSolveDeterministic(
  rawPrompt: string,
  preferredType?: AutomatonType
): SolveOutcome | null {
  const prompt = rawPrompt.trim();
  if (!prompt || prompt.length < 4) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: 'Please provide a complete finite automaton problem statement.',
      questions: [
        'What is the input alphabet Σ (for example {0, 1} or {a, b})?',
        'What mathematical or pattern acceptance condition should accepted strings satisfy?',
      ],
      suggestions: [
        'Construct a DFA over Σ = {a,b} that accepts all strings whose length modulo 3 is greater than their length modulo 2.',
        'Construct a DFA where the length is odd but not divisible by 3.',
        'Construct an NFA that accepts strings ending with 00 or 11.',
      ],
    };
  }

  const lower = prompt.toLowerCase();

  // Detect non-regular languages (Mathematical Input Error per Pumping Lemma)
  if (
    /equal\s+number\s+of\s+(?:0|zero|a)s?\s+and\s+(?:1|one|b)s?/i.test(lower) ||
    /\b(?:a\^n\s*b\^n|0\^n\s*1\^n|anbn|0n1n)\b/i.test(lower) ||
    /\bpalindrome/i.test(lower) ||
    /\bbalanced\s+parenthes/i.test(lower) ||
    /\b(?:prime\s+length|length\s+is\s+(?:a\s+)?prime|perfect\s+square)\b/i.test(lower) ||
    /\bn_0\(w\)\s*=\s*n_1\(w\)\b|\bn_a\(w\)\s*=\s*n_b\(w\)\b/i.test(lower)
  ) {
    return {
      status: 'error',
      errorCategory: 'math_input',
      message:
        'Non-regular language error: By the Pumping Lemma, unbounded matching (such as 0ⁿ1ⁿ, equal counts of 0s and 1s, palindromes, or prime lengths) cannot be recognized by any DFA or NFA because finite automata only have bounded memory. Try a modular condition instead (e.g. n₀(w) mod 2 = n₁(w) mod 2 or |w| mod 3 > |w| mod 2).',
    };
  }

  // Check unbalanced parentheses in formal expressions
  const withoutBraces = prompt.replace(/\{[^}]*\}/g, '');
  if (!checkBalancedParens(withoutBraces)) {
    return {
      status: 'error',
      errorCategory: 'math_input',
      message:
        'Mathematical syntax error: Unbalanced parentheses detected in your expression. Please verify that every "(" has a matching ")".',
    };
  }

  // Detect too-vague requests (Ambiguous Question)
  if (
    /^(construct|build|design|make|create|draw)\s+(a|an)?\s*(finite\s+automaton|automaton|dfa|nfa)(\s+that\s+accepts\s+strings?)?\.?$/i.test(
      prompt
    ) ||
    /^(dfa|nfa)$/i.test(prompt)
  ) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: 'Your question specifies the automaton type, but not the language acceptance rule.',
      questions: [
        'What pattern, modular length condition, or symbol parity property must accepted strings satisfy?',
        'What is the alphabet Σ (for example {0, 1} or {a, b})?',
      ],
      suggestions: [
        'Construct a DFA over Σ = {a,b} that accepts all strings whose length modulo 3 is greater than their length modulo 2.',
        'Construct a DFA that accepts all binary strings ending with 01.',
        'Construct an NFA that accepts strings ending with 00 or 11.',
      ],
    };
  }

  const mentionsNFA = /\b(nfa|non-deterministic|nondeterministic|ε-nfa|epsilon-nfa)\b/i.test(lower);
  const mentionsDFA = /\b(dfa|deterministic)\b/i.test(lower);
  const type: AutomatonType = mentionsNFA
    ? 'NFA'
    : mentionsDFA
      ? 'DFA'
      : preferredType ?? 'DFA';

  const { alphabet, isExplicit: isExplicitAlphabet } = extractAlphabetInfo(prompt);
  const promptMentionsBinary = /\bbinary\b/i.test(lower);
  const isDigitAlpha =
    alphabet.length >= 2 && alphabet.every((s, idx) => s === String(idx));

  // Ambiguous divisibility over non-digit alphabet without specifying "length"
  if (
    /(?:divisible|multiple)\s+(?:by|of)\s+\d+/i.test(lower) &&
    !/length|\|\s*w\s*\||len\s*\(/i.test(lower) &&
    !promptMentionsBinary &&
    isExplicitAlphabet &&
    !isDigitAlpha
  ) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: `Ambiguous divisibility rule over Σ = {${alphabet.join(', ')}}: did you mean string length |w| divisible by n, or a different property?`,
      questions: [
        `For alphabet Σ = {${alphabet.join(', ')}}, clarify whether the string length |w| should be divisible by the number (e.g., "|w| mod 3 = 0").`,
      ],
      suggestions: [
        `Construct a DFA over Σ = {${alphabet.join(', ')}} where the length of the string is divisible by 3.`,
        'Construct a DFA that accepts binary strings divisible by 3.',
      ],
    };
  }

  // Special check: explicit regular expression problem (e.g. L = (0|1)*01 or L((a|b)*abb))
  const explicitRegexMatch = prompt.match(
    /(?:L\s*\(\s*|L\s*=\s*|regular\s+expression\s*[:=]?\s*|regex\s*[:=]?\s*|matching\s+)(['"`]?)([a-zA-Z0-9()|*+?·.εϵλ\s]+)\1(?:\s*\))?/i
  );
  if (explicitRegexMatch && /[()*+|?]/.test(explicitRegexMatch[2])) {
    const regexStr = explicitRegexMatch[2].trim();
    const regexNfa = buildRegexNFA(regexStr, alphabet, prompt);
    if (regexNfa) {
      if (type === 'NFA') {
        return {
          status: 'solved',
          source: 'deterministic',
          automaton: attachProblemInterpretation(regexNfa),
        };
      }
      const dfa = convertNFAToDFA(regexNfa, prompt);
      if (dfa) {
        return {
          status: 'solved',
          source: 'deterministic',
          automaton: attachProblemInterpretation(dfa),
        };
      }
    }
  }

  // Direct standalone regex or Kleene star descriptions
  const kleeneStarPhrase = prompt.match(
    /(?:kleene\s+star\s+of|zero\s+or\s+more\s+(?:repetitions|copies)\s+of)\s+['"`]?([a-zA-Z0-9()|+]+)['"`]?/i
  );
  if (kleeneStarPhrase) {
    const innerToken = kleeneStarPhrase[1].trim();
    const innerNfa = buildRegexNFA(innerToken, alphabet);
    if (innerNfa) {
      const starNfa = buildKleeneStarNFA(innerNfa, false, prompt);
      if (type === 'NFA') {
        return {
          status: 'solved',
          source: 'deterministic',
          automaton: attachProblemInterpretation(starNfa),
        };
      }
      const dfa = convertNFAToDFA(starNfa, prompt);
      if (dfa) {
        return {
          status: 'solved',
          source: 'deterministic',
          automaton: attachProblemInterpretation(dfa),
        };
      }
    }
  }

  // Ending with X or Y (classic NFA union suffix / DFA union)
  const endsUnionMatch = lower.match(
    /end(?:s|ing)?\s+(?:with|in)\s+(?:the\s+substring\s+|substring\s+)?(['"`]?[a-z0-9]+['"`]?)\s+or\s+(?:the\s+substring\s+|substring\s+)?(['"`]?[a-z0-9]+['"`]?)/i
  );
  if (endsUnionMatch) {
    const t1 = extractPatternToken(endsUnionMatch[1], ' or', alphabet, isExplicitAlphabet);
    const t2 = extractPatternToken(
      endsUnionMatch[2],
      lower.slice((endsUnionMatch.index ?? 0) + endsUnionMatch[0].length),
      alphabet,
      isExplicitAlphabet
    );
    if (t1.kind === 'mathError') {
      return { status: 'error', errorCategory: 'math_input', message: t1.message };
    }
    if (t2.kind === 'mathError') {
      return { status: 'error', errorCategory: 'math_input', message: t2.message };
    }
    if (t1.kind === 'ok' && t2.kind === 'ok') {
      if (type === 'NFA') {
        return {
          status: 'solved',
          source: 'deterministic',
          automaton: attachProblemInterpretation(
            buildEndsWithUnionNFA(alphabet, [t1.pat, t2.pat], true, prompt)
          ),
        };
      }
      const d1 = buildEndsWithDFA(alphabet, t1.pat);
      const d2 = buildEndsWithDFA(alphabet, t2.pat);
      return {
        status: 'solved',
        source: 'deterministic',
        automaton: attachProblemInterpretation(buildProductDFA(d1, d2, 'OR', prompt)),
      };
    }
  }

  // Concatenation of L1 followed by L2
  const concatMatch = stripBoilerplate(prompt).match(
    /^(.+?)\s+(?:followed\s+by|concatenated\s+with)\s+(.+)$/i
  );
  if (
    concatMatch &&
    !/\b(?:every|each)\b.+\bfollowed\s+by\b/i.test(prompt) &&
    !/\bis\s+(?:immediately\s+)?followed\s+by\b/i.test(prompt)
  ) {
    const leftClause = parseAtomicClause(
      concatMatch[1],
      alphabet,
      'NFA',
      isExplicitAlphabet,
      undefined,
      promptMentionsBinary
    );
    const rightClause = parseAtomicClause(
      concatMatch[2],
      alphabet,
      'NFA',
      isExplicitAlphabet,
      undefined,
      promptMentionsBinary
    );
    if (leftClause?.kind === 'mathError') {
      return { status: 'error', errorCategory: 'math_input', message: leftClause.message };
    }
    if (rightClause?.kind === 'mathError') {
      return { status: 'error', errorCategory: 'math_input', message: rightClause.message };
    }
    if (leftClause?.kind === 'spec' && rightClause?.kind === 'spec') {
      const concatNfa = buildConcatNFA(leftClause.spec, rightClause.spec, prompt);
      if (type === 'NFA') {
        return {
          status: 'solved',
          source: 'deterministic',
          automaton: attachProblemInterpretation(concatNfa),
        };
      }
      const dfa = convertNFAToDFA(concatNfa, prompt);
      if (dfa) {
        return {
          status: 'solved',
          source: 'deterministic',
          automaton: attachProblemInterpretation(dfa),
        };
      }
    }
  }

  // Normalize full predicate and evaluate with recursive boolean parser
  const core = normalizeMathPhrase(stripBoilerplate(prompt));
  const parsed = parseBooleanExpr(
    core,
    alphabet,
    type,
    isExplicitAlphabet,
    promptMentionsBinary
  );

  if (parsed) {
    if (parsed.kind === 'mathError') {
      return {
        status: 'error',
        errorCategory: 'math_input',
        message: parsed.message,
      };
    }
    if (parsed.kind === 'lengthMod') {
      const spec = buildModularLengthDFA(alphabet, parsed.expr, prompt);
      if (type === 'NFA') spec.type = 'NFA';
      return {
        status: 'solved',
        source: 'deterministic',
        automaton: attachProblemInterpretation(spec),
      };
    }
    let finalSpec = parsed.spec;
    finalSpec.problemStatement = prompt;
    if (type === 'DFA' && finalSpec.type === 'NFA') {
      finalSpec = convertNFAToDFA(finalSpec, prompt) ?? finalSpec;
    } else if (type === 'NFA' && finalSpec.type === 'DFA') {
      finalSpec.type = 'NFA';
    }
    return {
      status: 'solved',
      source: 'deterministic',
      automaton: attachProblemInterpretation(finalSpec),
    };
  }

  return null;
}
