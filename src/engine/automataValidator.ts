import { computeDiagramLayout } from './layoutEngine';
import { simulateAutomaton } from './simulator';
import { AutomatonSpec, EPSILON, ValidationResult } from './types';

export function validateAutomaton(spec: AutomatonSpec): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!spec.alphabet || spec.alphabet.length === 0) {
    errors.push('Input alphabet Σ must contain at least one symbol.');
  } else {
    const seenSymbols = new Set<string>();
    for (const sym of spec.alphabet) {
      if (!sym || sym.trim().length === 0) {
        errors.push('Alphabet Σ cannot contain empty symbols.');
      }
      if (sym === EPSILON) {
        errors.push(`Alphabet Σ cannot explicitly include epsilon (${EPSILON}).`);
      }
      if (seenSymbols.has(sym)) {
        errors.push(`Duplicate symbol '${sym}' in alphabet Σ.`);
      }
      seenSymbols.add(sym);
    }
  }

  if (!spec.states || spec.states.length === 0) {
    errors.push('State set Q must contain at least one state.');
    return { valid: false, errors, warnings };
  }

  const stateIds = new Set<string>();
  const stateMap = new Map(spec.states.map((s) => [s.id, s]));
  for (const s of spec.states) {
    if (!s.id) {
      errors.push('Every state must have a non-empty id.');
      continue;
    }
    if (stateIds.has(s.id)) {
      errors.push(`Duplicate state id '${s.id}' in Q.`);
    }
    stateIds.add(s.id);
  }

  if (!stateIds.has(spec.initialState)) {
    errors.push(`Initial state '${spec.initialState}' is not present in Q.`);
  }

  const initialMarked = spec.states.filter((s) => s.isInitial).map((s) => s.id);
  if (initialMarked.length !== 1 || initialMarked[0] !== spec.initialState) {
    errors.push('Exactly one state in Q must be marked as the initial state.');
  }

  const acceptingSet = new Set(spec.acceptingStates);
  for (const f of spec.acceptingStates) {
    if (!stateIds.has(f)) {
      errors.push(`Accepting state '${f}' is not present in Q.`);
    }
  }
  for (const s of spec.states) {
    if (s.isAccepting !== acceptingSet.has(s.id)) {
      errors.push(
        `Accepting state mismatch for '${s.id}': isAccepting=${s.isAccepting} conflicts with acceptingStates.`
      );
    }
  }

  const alphabetSet = new Set(spec.alphabet);

  for (const t of spec.transitions) {
    if (!stateIds.has(t.from)) {
      errors.push(`Transition source '${t.from}' is not in Q.`);
    }
    if (!stateIds.has(t.to)) {
      errors.push(`Transition target '${t.to}' is not in Q.`);
    }
    if (t.symbol === EPSILON) {
      if (spec.type === 'DFA') {
        errors.push(`DFA cannot contain ε-transition (${t.from} → ${t.to}).`);
      }
    } else if (!alphabetSet.has(t.symbol)) {
      errors.push(`Transition symbol '${t.symbol}' on ${t.from} → ${t.to} is not in Σ.`);
    }
  }

  if (spec.type === 'DFA') {
    for (const state of spec.states) {
      for (const sym of spec.alphabet) {
        const matches = spec.transitions.filter(
          (t) => t.from === state.id && t.symbol === sym
        );
        if (matches.length === 0) {
          errors.push(
            `DFA transition function δ(${state.id}, ${sym}) is missing (must be total).`
          );
        } else if (matches.length > 1) {
          errors.push(
            `DFA transition function δ(${state.id}, ${sym}) has ${matches.length} transitions (must be exactly 1).`
          );
        }
      }
    }
  }

  // Validate remainder truth table consistency when present
  if (spec.remainderDerivation) {
    if (spec.remainderDerivation.rows.length !== spec.remainderDerivation.lcm) {
      errors.push(
        `Remainder truth table has ${spec.remainderDerivation.rows.length} rows, expected LCM=${spec.remainderDerivation.lcm}.`
      );
    }
    for (const row of spec.remainderDerivation.rows) {
      const node = stateMap.get(row.stateId);
      if (!node) {
        errors.push(`Remainder table references unknown state '${row.stateId}'.`);
      } else if (node.isAccepting !== row.accepted) {
        errors.push(
          `Remainder table row '${row.stateId}' has accepted=${row.accepted}, conflicting with state acceptance=${node.isAccepting}.`
        );
      }
    }
  }

  // Validate transition table vs state diagram layout parity
  if (errors.length === 0) {
    const layout = computeDiagramLayout(spec);
    if (layout.nodes.size !== spec.states.length) {
      errors.push(
        `State diagram renders ${layout.nodes.size} nodes, expected ${spec.states.length} states.`
      );
    }
    for (const t of spec.transitions) {
      const matchingEdge = layout.edges.find(
        (e) => e.from === t.from && e.to === t.to && e.symbols.includes(t.symbol)
      );
      if (!matchingEdge) {
        errors.push(
          `Transition δ(${t.from}, ${t.symbol}) → ${t.to} from transition table is missing in state diagram.`
        );
      }
    }
  }

  // Verify sample strings match simulator execution
  if (errors.length === 0 && spec.sampleStrings.length > 0) {
    for (const sample of spec.sampleStrings) {
      const sim = simulateAutomaton(spec, sample.input);
      if (!sim.validInput) {
        errors.push(
          `Sample string '${sample.input}' is invalid over Σ = {${spec.alphabet.join(', ')}}: ${sim.errorMessage}`
        );
      } else if (sim.accepted !== sample.expected) {
        errors.push(
          `Sample string '${sample.input || 'ε'}' simulated to ${sim.accepted ? 'Accept' : 'Reject'}, contradicting expected=${sample.expected}.`
        );
      }
    }
  }

  // Check reachability from q0 as a warning
  const reachable = new Set<string>([spec.initialState]);
  const queue = [spec.initialState];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const t of spec.transitions) {
      if (t.from === curr && !reachable.has(t.to)) {
        reachable.add(t.to);
        queue.push(t.to);
      }
    }
  }
  for (const s of spec.states) {
    if (!reachable.has(s.id)) {
      warnings.push(`State '${s.id}' is unreachable from initial state '${spec.initialState}'.`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
