import {
  buildContainsDFA,
  buildContainsNFA,
  buildCountModDFA,
  buildDivisibleByDFA,
  buildEndsWithDFA,
  buildEndsWithUnionNFA,
  buildEvenOddBothDFA,
  buildLengthConditionDFA,
  buildNotContainsDFA,
  buildStartsWithDFA,
} from './deterministicConstructors';
import { ExampleProblem } from './types';

export const TOC_EXAMPLES: ExampleProblem[] = [
  // Beginner
  {
    id: 'ex-dfa-ends-01',
    difficulty: 'Beginner',
    type: 'DFA',
    title: 'Binary strings ending with 01',
    prompt: 'Construct a DFA over Σ = {0, 1} that accepts all strings ending with 01.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildEndsWithDFA(
      ['0', '1'],
      '01',
      'Construct a DFA over Σ = {0, 1} that accepts all strings ending with 01.'
    ),
  },
  {
    id: 'ex-dfa-starts-1',
    difficulty: 'Beginner',
    type: 'DFA',
    title: 'Binary strings starting with 1',
    prompt: 'Construct a DFA over Σ = {0, 1} that accepts strings starting with 1.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildStartsWithDFA(
      ['0', '1'],
      '1',
      'Construct a DFA over Σ = {0, 1} that accepts strings starting with 1.'
    ),
  },
  {
    id: 'ex-dfa-even-zeros',
    difficulty: 'Beginner',
    type: 'DFA',
    title: 'Even number of zeros',
    prompt: 'Construct a DFA that accepts strings containing an even number of zeros over Σ = {0, 1}.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildCountModDFA(
      ['0', '1'],
      '0',
      2,
      0,
      'Construct a DFA that accepts strings containing an even number of zeros over Σ = {0, 1}.'
    ),
  },
  {
    id: 'ex-dfa-odd-ones',
    difficulty: 'Beginner',
    type: 'DFA',
    title: 'Odd number of 1s',
    prompt: 'Construct a DFA that accepts strings having an odd number of 1s over Σ = {0, 1}.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildCountModDFA(
      ['0', '1'],
      '1',
      2,
      1,
      'Construct a DFA that accepts strings having an odd number of 1s over Σ = {0, 1}.'
    ),
  },

  // Intermediate
  {
    id: 'ex-nfa-contains-101',
    difficulty: 'Intermediate',
    type: 'NFA',
    title: 'Strings containing substring 101',
    prompt: 'Construct an NFA that accepts strings containing the substring 101 over Σ = {0, 1}.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildContainsNFA(
      ['0', '1'],
      '101',
      'Construct an NFA that accepts strings containing the substring 101 over Σ = {0, 1}.'
    ),
  },
  {
    id: 'ex-nfa-ends-00-11',
    difficulty: 'Intermediate',
    type: 'NFA',
    title: 'Strings ending with 00 or 11 (ε-NFA)',
    prompt: 'Construct an NFA that accepts strings ending with 00 or 11 over Σ = {0, 1}.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildEndsWithUnionNFA(
      ['0', '1'],
      ['00', '11'],
      true,
      'Construct an NFA that accepts strings ending with 00 or 11 over Σ = {0, 1}.'
    ),
  },
  {
    id: 'ex-dfa-avoid-00',
    difficulty: 'Intermediate',
    type: 'DFA',
    title: 'Strings avoiding substring 00',
    prompt: 'Construct a DFA over Σ = {0, 1} that accepts all strings not containing the substring 00.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildNotContainsDFA(
      ['0', '1'],
      '00',
      'Construct a DFA over Σ = {0, 1} that accepts all strings not containing the substring 00.'
    ),
  },
  {
    id: 'ex-dfa-contains-aba',
    difficulty: 'Intermediate',
    type: 'DFA',
    title: 'Strings over {a, b} containing aba',
    prompt: 'Construct a DFA over Σ = {a, b} that accepts all strings containing the substring aba.',
    alphabetLabel: 'Σ = {a, b}',
    automaton: buildContainsDFA(
      ['a', 'b'],
      'aba',
      'Construct a DFA over Σ = {a, b} that accepts all strings containing the substring aba.'
    ),
  },

  // Advanced
  {
    id: 'ex-dfa-div-3',
    difficulty: 'Advanced',
    type: 'DFA',
    title: 'Binary strings divisible by 3',
    prompt: 'Construct a DFA that accepts binary strings divisible by 3.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildDivisibleByDFA(
      3,
      ['0', '1'],
      'Construct a DFA that accepts binary strings divisible by 3.'
    ),
  },
  {
    id: 'ex-dfa-div-5',
    difficulty: 'Advanced',
    type: 'DFA',
    title: 'Binary strings divisible by 5',
    prompt: 'Construct a DFA that accepts binary strings divisible by 5.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildDivisibleByDFA(
      5,
      ['0', '1'],
      'Construct a DFA that accepts binary strings divisible by 5.'
    ),
  },
  {
    id: 'ex-dfa-even0-odd1',
    difficulty: 'Advanced',
    type: 'DFA',
    title: 'Even number of 0s and odd number of 1s',
    prompt:
      'Construct a DFA over Σ = {0, 1} that accepts strings with an even number of 0s and an odd number of 1s.',
    alphabetLabel: 'Σ = {0, 1}',
    automaton: buildEvenOddBothDFA(
      ['0', '1'],
      '0',
      true,
      '1',
      false,
      'Construct a DFA over Σ = {0, 1} that accepts strings with an even number of 0s and an odd number of 1s.'
    ),
  },
  {
    id: 'ex-dfa-len-div-3',
    difficulty: 'Advanced',
    type: 'DFA',
    title: 'Strings of length divisible by 3',
    prompt: 'Construct a DFA over Σ = {a, b} that accepts strings whose length is divisible by 3.',
    alphabetLabel: 'Σ = {a, b}',
    automaton: buildLengthConditionDFA(
      ['a', 'b'],
      'divisible',
      3,
      'Construct a DFA over Σ = {a, b} that accepts strings whose length is divisible by 3.'
    ),
  },
];
