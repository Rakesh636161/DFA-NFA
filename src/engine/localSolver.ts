import { validateAutomaton } from './automataValidator';
import { tryParseAndSolveDeterministic } from './deterministicConstructors';
import { simulateAutomaton } from './simulator';
import { AutomatonType, SolveOutcome } from './types';

export function solveAutomatonLocally(
  rawPrompt: string,
  preferredType?: AutomatonType
): SolveOutcome {
  const prompt = (rawPrompt ?? '').trim();
  if (!prompt) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: 'Please enter a formal language description or problem statement.',
      questions: [
        'Describe the alphabet Σ and acceptance condition (for example: strings ending with 01, |w| mod 3 > |w| mod 2, or regular expression (0|1)*101).',
      ],
      suggestions:
        preferredType === 'NFA'
          ? [
              'Construct an NFA over Σ = {0,1} that accepts strings ending with 00 or 11.',
              'Construct an NFA over Σ = {0,1} matching (0|1)*101.',
              'Construct an NFA over Σ = {a,b} that accepts strings beginning and ending with the same letter.',
            ]
          : [
              'Construct a DFA over Σ = {0,1} that accepts all strings ending with 01.',
              'Construct a DFA over Σ = {a,b} where |w| mod 3 > |w| mod 2.',
              'Construct a DFA for binary strings divisible by 3.',
            ],
    };
  }

  const outcome = tryParseAndSolveDeterministic(prompt, preferredType);
  if (outcome) {
    if (outcome.status === 'solved') {
      const check = validateAutomaton(outcome.automaton);
      if (!check.valid) {
        return {
          status: 'error',
          errorCategory: 'math_input',
          message: `Mathematical validation failure: ${check.errors.join('; ')}`,
        };
      }
      for (const sample of outcome.automaton.sampleStrings) {
        const sim = simulateAutomaton(outcome.automaton, sample.input);
        if (!sim.validInput || sim.accepted !== sample.expected) {
          return {
            status: 'error',
            errorCategory: 'math_input',
            message: `Internal simulation check mismatch on sample "${sample.input}".`,
          };
        }
      }
    }
    return outcome;
  }

  return {
    status: 'clarification',
    errorCategory: 'ambiguous',
    message:
      'Could not automatically interpret that phrasing with the built-in formal language algorithms. Please rephrase using standard Theory of Computation notation or click one of the supported formats below.',
    questions: [
      'Supported rules: prefix/suffix/substring (starts with, ends with, contains, avoids), first & last symbol relations, divisibility (binary or decimal divisible by k), symbol counts (even/odd, at least/exactly k), modular length inequalities (|w| mod 3 > |w| mod 2), boolean combinations (and, or, not), and regular expressions like (0|1)*101.',
    ],
    suggestions:
      preferredType === 'NFA'
        ? [
            'Construct an NFA over Σ = {0,1} that accepts strings ending with 00 or 11.',
            'Construct an NFA over Σ = {0,1} matching (0|1)*101.',
            'Construct an NFA over Σ = {a,b} that accepts strings beginning and ending with the same letter.',
          ]
        : [
            'Construct a DFA over Σ = {a,b} that accepts all strings whose length modulo 3 is greater than their length modulo 2.',
            'Construct a DFA over Σ = {a,b} that accepts strings beginning and ending with the same letter.',
            'Construct a DFA for binary strings divisible by 3.',
            'Construct a DFA over Σ = {0,1} matching (0|1)*01.',
          ],
  };
}
