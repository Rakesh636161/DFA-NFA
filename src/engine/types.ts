export type AutomatonType = 'DFA' | 'NFA';

export const EPSILON = 'ε';

export interface StateNode {
  id: string;
  label: string;
  isInitial: boolean;
  isAccepting: boolean;
  meaning: string;
}

export interface Transition {
  from: string;
  symbol: string; // Element of alphabet, or EPSILON ('ε') for NFA
  to: string;
  reason: string;
}

export interface SampleString {
  input: string;
  expected: boolean;
  note: string;
}

export interface RemainderTableRow {
  stateId: string;
  cells: (string | number)[];
  accepted: boolean;
}

export interface RemainderDerivation {
  moduli: number[];
  lcm: number;
  headers: string[];
  rows: RemainderTableRow[];
}

export interface ProductDerivation {
  operator: 'AND' | 'OR' | 'AND_NOT' | 'COMPLEMENT' | 'UNION' | 'CONCAT' | 'STAR';
  components: string[];
  originalStateCount: number;
  finalStateCount: number;
  wasMinimized: boolean;
  minimizationNote: string;
}

export type ProblemCategory =
  | 'Length Condition'
  | 'Symbol Count Condition'
  | 'Substring / Prefix / Suffix Pattern'
  | 'First & Last Symbol Relation'
  | 'Regular Expression'
  | 'Numerical Divisibility'
  | 'Combined Condition';

export interface ProblemInterpretation {
  automatonType: AutomatonType;
  alphabet: string[];
  category: ProblemCategory;
  operations: string[];
  constructionMethod: string;
  plainEnglish: string;
}

export type ErrorCategory = 'math_input' | 'ambiguous';

export interface AutomatonSpec {
  id: string;
  title: string;
  type: AutomatonType;
  alphabet: string[];
  hasEpsilon: boolean;
  states: StateNode[];
  initialState: string;
  acceptingStates: string[];
  transitions: Transition[];
  problemStatement: string;
  understanding: string;
  problemInterpretation?: ProblemInterpretation;
  mathInterpretation?: string;
  constructionRationale?: string;
  remainderDerivation?: RemainderDerivation;
  productDerivation?: ProductDerivation;
  requiredCondition: string;
  acceptingCondition: string;
  conclusion: string;
  sampleStrings: SampleString[];
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface ActiveTransitionRef {
  from: string;
  symbol: string;
  to: string;
  isEpsilon?: boolean;
}

export interface SimulationStep {
  stepIndex: number;
  symbolConsumed: string | null;
  processedInput: string;
  remainingInput: string;
  activeStates: string[];
  beforeClosureStates?: string[];
  activeTransitions: ActiveTransitionRef[];
  note: string;
}

export interface SimulationResult {
  validInput: boolean;
  errorMessage?: string;
  input: string;
  steps: SimulationStep[];
  accepted: boolean;
  finalStates: string[];
  traceSummary: string;
}

export interface ConstructionStep {
  stepNumber: number;
  visibleStates: string[];
  visibleTransitions: ActiveTransitionRef[];
  newlyAddedStates: string[];
  newlyAddedTransitions: ActiveTransitionRef[];
  explanation: string;
}

export type SolveOutcome =
  | {
      status: 'solved';
      automaton: AutomatonSpec;
      source: 'deterministic';
    }
  | {
      status: 'clarification';
      errorCategory?: ErrorCategory;
      message: string;
      questions: string[];
      suggestions: string[];
    }
  | {
      status: 'error';
      errorCategory?: ErrorCategory;
      message: string;
    };

export interface ExampleProblem {
  id: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  type: AutomatonType;
  title: string;
  prompt: string;
  alphabetLabel: string;
  automaton: AutomatonSpec;
}
