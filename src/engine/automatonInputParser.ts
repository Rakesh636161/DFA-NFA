import { solveAutomatonLocally } from './localSolver';
import {
  AutomatonSpec,
  AutomatonType,
  EPSILON,
  ErrorCategory,
  StateNode,
  Transition,
} from './types';

export type ParsedInputKind =
  | 'formal-definition'
  | 'transition-table'
  | 'state-diagram'
  | 'interactive-builder'
  | 'natural-language';

export interface StructuredAutomatonDraft {
  title?: string;
  states: string[];
  alphabet: string[];
  initialState: string;
  acceptingStates: string[];
  transitions: { from: string; symbol: string; to: string }[];
}

export type ParseAutomatonOutcome =
  | {
      status: 'parsed';
      automaton: AutomatonSpec;
      inputKind: ParsedInputKind;
      isPartialDfa?: boolean;
      notes: string[];
    }
  | {
      status: 'clarification';
      errorCategory: ErrorCategory;
      message: string;
      questions: string[];
      suggestions: string[];
    }
  | {
      status: 'error';
      errorCategory: ErrorCategory;
      message: string;
    };

function normalizeEpsilonToken(sym: string): string {
  const cleaned = sym.trim();
  const lower = cleaned.toLowerCase();
  if (
    cleaned === EPSILON ||
    cleaned === 'ϵ' ||
    cleaned === 'λ' ||
    lower === 'eps' ||
    lower === 'epsilon' ||
    lower === 'lambda' ||
    cleaned === '^'
  ) {
    return EPSILON;
  }
  return cleaned;
}

function isEmptyTargetToken(tok: string): boolean {
  const t = tok.trim().toLowerCase();
  return (
    t === '' ||
    t === '∅' ||
    t === '{}' ||
    t === 'empty' ||
    t === 'phi' ||
    t === 'none' ||
    t === 'null' ||
    t === 'nil' ||
    t === 'undefined' ||
    t === 'n/a' ||
    t === '-' ||
    t === '—' ||
    t === '–'
  );
}

function splitBracedList(raw: string): string[] {
  const trimmed = raw.trim().replace(/^\{|\}$/g, '').replace(/^\[|\]$/g, '').trim();
  if (isEmptyTargetToken(trimmed)) return [];
  return trimmed
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !isEmptyTargetToken(s));
}

function splitTargetStates(raw: string): string[] {
  const trimmed = raw.trim();
  if (isEmptyTargetToken(trimmed)) return [];
  const inner = trimmed.replace(/^\{|\}$/g, '').replace(/^\[|\]$/g, '').trim();
  if (isEmptyTargetToken(inner)) return [];
  return inner
    .split(/[\s,;]+/)
    .map((s) => cleanStateToken(s).id)
    .filter((s) => s.length > 0 && !isEmptyTargetToken(s));
}

function cleanStateToken(raw: string): { id: string; isInitial: boolean; isAccepting: boolean } {
  let s = raw.trim();
  let isInitial = false;
  let isAccepting = false;

  // Handle prefixes like -> *q0, → q0, *q0, (start)
  let changed = true;
  while (changed) {
    changed = false;
    if (s.startsWith('->') || s.startsWith('→')) {
      isInitial = true;
      s = s.replace(/^(?:->|→)\s*/, '').trim();
      changed = true;
    }
    if (s.startsWith('*')) {
      isAccepting = true;
      s = s.slice(1).trim();
      changed = true;
    }
  }

  if (/\*\s*$/.test(s)) {
    isAccepting = true;
    s = s.replace(/\*\s*$/, '').trim();
  }
  if (/\((?:start|initial)[^)]*\)/i.test(s)) {
    isInitial = true;
    s = s.replace(/\((?:start|initial)[^)]*\)/gi, '').trim();
  }
  if (/\((?:final|accept(?:ing)?)[^)]*\)/i.test(s)) {
    isAccepting = true;
    s = s.replace(/\((?:final|accept(?:ing)?)[^)]*\)/gi, '').trim();
  }

  if (isEmptyTargetToken(s)) {
    return { id: '', isInitial, isAccepting };
  }

  return { id: s, isInitial, isAccepting };
}

function buildValidatedAutomaton(params: {
  targetType: AutomatonType;
  states: string[];
  alphabet: string[];
  initialState: string | null;
  acceptingStates: string[] | null;
  transitions: { from: string; symbol: string; to: string }[];
  problemStatement: string;
  inputKind: ParsedInputKind;
  notes?: string[];
}): ParseAutomatonOutcome {
  const { targetType, problemStatement, inputKind } = params;
  const notes = [...(params.notes ?? [])];

  // Collect all referenced states (stripping any empty/null placeholder tokens)
  const cleanStateIds = (arr: string[]) =>
    arr.map((s) => s.trim()).filter((s) => s.length > 0 && !isEmptyTargetToken(s));

  const cleanInitial =
    params.initialState && !isEmptyTargetToken(params.initialState)
      ? params.initialState.trim()
      : null;

  const cleanAccepting =
    params.acceptingStates !== null
      ? cleanStateIds(params.acceptingStates)
      : null;

  const cleanTransitions = params.transitions.filter(
    (t) =>
      !isEmptyTargetToken(t.from) &&
      !isEmptyTargetToken(t.to) &&
      !isEmptyTargetToken(t.symbol)
  );

  const stateList = Array.from(
    new Set([
      ...cleanStateIds(params.states),
      ...(cleanInitial ? [cleanInitial] : []),
      ...(cleanAccepting ?? []),
      ...cleanTransitions.flatMap((t) => [t.from.trim(), t.to.trim()]),
    ])
  );

  if (stateList.length === 0) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: `No states could be identified for this ${targetType}. Please specify the state set Q, alphabet Σ, initial state, final states F, and transitions δ.`,
      questions: [
        'What are the states Q (for example: Q = {q0, q1, q2})?',
        'What is the input alphabet Σ (for example: Σ = {0, 1})?',
        'Which state is the initial state and which states are in F?',
      ],
      suggestions:
        targetType === 'NFA'
          ? [
              'Q = {q0, q1, q2}, Σ = {0, 1}, q0 = q0, F = {q2}\nδ(q0, 0) = {q0, q1}\nδ(q0, 1) = {q0}\nδ(q1, 1) = {q2}',
              'Construct an NFA over Σ = {0,1} that accepts strings ending with 00 or 11.',
            ]
          : [
              'Q = {q0, q1, q2, q3}, Σ = {0, 1}, q0 = q0, F = {q2}\nδ(q0,0)=q1, δ(q0,1)=q0, δ(q1,0)=q1, δ(q1,1)=q2, δ(q2,0)=q1, δ(q2,1)=q0, δ(q3,0)=q2, δ(q3,1)=q3',
              'Construct a DFA over Σ = {0,1} where |w| mod 4 = 0 or |w| mod 4 = 2.',
            ],
    };
  }

  const normalizedAlphabet = Array.from(
    new Set(
      params.alphabet
        .map(normalizeEpsilonToken)
        .filter((s) => s.length > 0 && s !== EPSILON && !isEmptyTargetToken(s))
    )
  );

  // Infer alphabet from non-epsilon transitions if omitted
  const inferredAlphabet = Array.from(
    new Set(
      cleanTransitions
        .map((t) => normalizeEpsilonToken(t.symbol))
        .filter((s) => s.length > 0 && s !== EPSILON && !isEmptyTargetToken(s))
    )
  );

  const alphabet = normalizedAlphabet.length > 0 ? normalizedAlphabet : inferredAlphabet;
  if (alphabet.length === 0) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: 'Input alphabet Σ could not be identified from your input.',
      questions: [
        'Please specify the alphabet Σ explicitly, e.g. Σ = {0, 1} or Σ = {a, b}.',
      ],
      suggestions: [],
    };
  }

  if (!cleanInitial || !stateList.includes(cleanInitial)) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: cleanInitial
        ? `Initial state '${cleanInitial}' is not in the identified state set Q = {${stateList.join(', ')}}.`
        : `Initial state is missing. Identified states are Q = {${stateList.join(', ')}}. Please specify which state is the start state (e.g. q0 = ${stateList[0]} or prefix with →).`,
      questions: [
        `Which state in {${stateList.join(', ')}} is the initial (start) state?`,
      ],
      suggestions: [],
    };
  }

  if (cleanAccepting === null) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: `Accepting (final) states F were not specified. Identified states are Q = {${stateList.join(', ')}}. Please specify F (e.g. F = {${stateList[stateList.length - 1]}} or mark final states with *).`,
      questions: [
        `Which states in {${stateList.join(', ')}} are accepting states? (Write F = ∅ if none.)`,
      ],
      suggestions: [],
    };
  }

  const invalidFinal = cleanAccepting.filter((f) => !stateList.includes(f));
  if (invalidFinal.length > 0) {
    return {
      status: 'error',
      errorCategory: 'math_input',
      message: `Final state(s) {${invalidFinal.join(', ')}} are not present in Q = {${stateList.join(', ')}}.`,
    };
  }

  // Deduplicate and normalize transitions
  const seenTrans = new Set<string>();
  const normalizedTransitions: Transition[] = [];
  for (const t of cleanTransitions) {
    const sym = normalizeEpsilonToken(t.symbol);
    if (!sym || isEmptyTargetToken(sym)) continue;
    if (sym !== EPSILON && !alphabet.includes(sym)) {
      return {
        status: 'error',
        errorCategory: 'math_input',
        message: `Transition δ(${t.from}, ${sym}) → ${t.to} uses symbol '${sym}' which is outside alphabet Σ = {${alphabet.join(', ')}}.`,
      };
    }
    const key = `${t.from}|${sym}|${t.to}`;
    if (!seenTrans.has(key)) {
      seenTrans.add(key);
      normalizedTransitions.push({
        from: t.from,
        symbol: sym,
        to: t.to,
        reason:
          sym === EPSILON
            ? `ε-transition from ${t.from} to ${t.to}.`
            : `Given transition δ(${t.from}, ${sym}) → ${t.to}.`,
      });
    }
  }

  const hasEpsilon = normalizedTransitions.some((t) => t.symbol === EPSILON);

  if (targetType === 'DFA') {
    if (hasEpsilon) {
      return {
        status: 'error',
        errorCategory: 'math_input',
        message:
          'This automaton contains ε-transitions, so it is an ε-NFA rather than a DFA. Convert it using NFA TO DFA CONVERSION before running DFA Minimization.',
      };
    }

    // Check determinism: at most 1 target per (state, symbol)
    for (const st of stateList) {
      for (const sym of alphabet) {
        const targets = normalizedTransitions
          .filter((t) => t.from === st && t.symbol === sym)
          .map((t) => t.to);
        if (targets.length > 1) {
          return {
            status: 'error',
            errorCategory: 'math_input',
            message: `Non-deterministic transition detected: δ(${st}, ${sym}) maps to {${targets.join(', ')}}. A DFA can have at most one target state per (state, symbol). Use NFA TO DFA CONVERSION first.`,
          };
        }
      }
    }
  }

  // Check if DFA is partial (some (state, symbol) has 0 transitions)
  let isPartialDfa = false;
  if (targetType === 'DFA') {
    for (const st of stateList) {
      for (const sym of alphabet) {
        const count = normalizedTransitions.filter(
          (t) => t.from === st && t.symbol === sym
        ).length;
        if (count === 0) {
          isPartialDfa = true;
          break;
        }
      }
      if (isPartialDfa) break;
    }
    if (isPartialDfa) {
      notes.push(
        'Partial DFA detected (some transitions omitted); a dead/trap state will be added automatically before minimization.'
      );
    }
  }

  const acceptingSet = new Set(cleanAccepting);
  const stateNodes: StateNode[] = stateList.map((id) => ({
    id,
    label: id,
    isInitial: id === cleanInitial,
    isAccepting: acceptingSet.has(id),
    meaning:
      id === cleanInitial && acceptingSet.has(id)
        ? `Initial & accepting state ${id}.`
        : id === cleanInitial
          ? `Initial state ${id}.`
          : acceptingSet.has(id)
            ? `Accepting state ${id}.`
            : `State ${id}.`,
  }));

  const spec: AutomatonSpec = {
    id: `parsed-${targetType.toLowerCase()}-${Date.now()}`,
    title:
      targetType === 'NFA'
        ? `${hasEpsilon ? 'ε-NFA' : 'NFA'} (${stateNodes.length} states, Σ = {${alphabet.join(', ')}})`
        : `DFA (${stateNodes.length} states, Σ = {${alphabet.join(', ')}})`,
    type: targetType,
    alphabet,
    hasEpsilon,
    states: stateNodes,
    initialState: cleanInitial,
    acceptingStates: Array.from(acceptingSet),
    transitions: normalizedTransitions,
    problemStatement,
    understanding: `Parsed ${targetType} with ${stateNodes.length} states Q = {${stateList.join(', ')}}, alphabet Σ = {${alphabet.join(', ')}}, initial state ${cleanInitial}, and final states F = ${acceptingSet.size > 0 ? `{${Array.from(acceptingSet).join(', ')}}` : '∅'}.`,
    requiredCondition: `Input ${targetType} M = (Q, Σ, δ, ${cleanInitial}, F)`,
    acceptingCondition:
      acceptingSet.size > 0
        ? `Accepts when computation ends in F = {${Array.from(acceptingSet).join(', ')}}.`
        : 'F = ∅ (no accepting states).',
    conclusion: `Input ${targetType} validated with ${stateNodes.length} states and ${normalizedTransitions.length} transitions.`,
    sampleStrings: [],
  };

  return {
    status: 'parsed',
    automaton: spec,
    inputKind,
    isPartialDfa,
    notes,
  };
}

/**
 * Parses an SVG state diagram (e.g. exported from AUTOMATA LAB or textbook SVG)
 * into a formal AutomatonSpec when circles, labels, and transition edges are present.
 */
function tryParseSvgDiagram(
  raw: string,
  targetType: AutomatonType
): ParseAutomatonOutcome | null {
  if (!/<svg[\s>]/i.test(raw)) return null;
  if (typeof DOMParser === 'undefined') {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message:
        'SVG diagram parsing requires browser DOM support. Please paste the transition table or 5-tuple definition.',
      questions: [],
      suggestions: [],
    };
  }

  const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg) return null;

  // Detect circles representing states (ignore tiny decorative dots r < 12)
  interface CircleInfo {
    x: number;
    y: number;
    r: number;
    label: string;
    isAccepting: boolean;
    isInitial: boolean;
  }

  const rawCircles = Array.from(svg.querySelectorAll('circle')).map((c) => {
    let tx = 0;
    let ty = 0;
    let el: Element | null = c.parentElement;
    while (el && el.tagName.toLowerCase() !== 'svg') {
      const tr = el.getAttribute('transform') || '';
      const m = tr.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/i);
      if (m) {
        tx += parseFloat(m[1]);
        ty += parseFloat(m[2]);
      }
      el = el.parentElement;
    }
    const cx = parseFloat(c.getAttribute('cx') || '0') + tx;
    const cy = parseFloat(c.getAttribute('cy') || '0') + ty;
    const r = parseFloat(c.getAttribute('r') || '0');
    return { cx, cy, r, el: c };
  });

  const candidateCircles = rawCircles.filter((c) => c.r >= 14 && c.r <= 60);
  if (candidateCircles.length === 0) return null;

  // Cluster concentric circles (double circle = accepting state)
  const nodes: CircleInfo[] = [];
  const used = new Set<number>();
  for (let i = 0; i < candidateCircles.length; i++) {
    if (used.has(i)) continue;
    const a = candidateCircles[i];
    const cluster = [a];
    used.add(i);
    for (let j = i + 1; j < candidateCircles.length; j++) {
      if (used.has(j)) continue;
      const b = candidateCircles[j];
      if (Math.hypot(a.cx - b.cx, a.cy - b.cy) < 10) {
        cluster.push(b);
        used.add(j);
      }
    }
    const maxR = Math.max(...cluster.map((c) => c.r));
    const minR = Math.min(...cluster.map((c) => c.r));
    // Skip halo-only circles if there are 3 circles; double circle has difference ~4-8
    const isAccepting = cluster.length >= 2 && maxR - minR >= 3 && maxR - minR <= 12;
    nodes.push({
      x: a.cx,
      y: a.cy,
      r: maxR,
      label: '',
      isAccepting,
      isInitial: false,
    });
  }

  // Extract all text elements with global coordinates
  const texts = Array.from(svg.querySelectorAll('text')).map((t) => {
    let tx = 0;
    let ty = 0;
    let el: Element | null = t.parentElement;
    while (el && el.tagName.toLowerCase() !== 'svg') {
      const tr = el.getAttribute('transform') || '';
      const m = tr.match(/translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/i);
      if (m) {
        tx += parseFloat(m[1]);
        ty += parseFloat(m[2]);
      }
      el = el.parentElement;
    }
    return {
      x: parseFloat(t.getAttribute('x') || '0') + tx,
      y: parseFloat(t.getAttribute('y') || '0') + ty,
      text: (t.textContent || '').trim(),
    };
  });

  // Match state labels to circles
  const unusedTexts = new Set(texts.map((_, idx) => idx));
  nodes.forEach((node, idx) => {
    let bestIdx = -1;
    let bestDist = Infinity;
    texts.forEach((t, tIdx) => {
      if (!t.text || /^start$/i.test(t.text)) return;
      const d = Math.hypot(t.x - node.x, t.y - node.y);
      if (d <= node.r + 6 && d < bestDist) {
        bestDist = d;
        bestIdx = tIdx;
      }
    });
    if (bestIdx >= 0) {
      node.label = texts[bestIdx].text;
      unusedTexts.delete(bestIdx);
    } else {
      node.label = `q${idx}`;
    }
  });

  // Detect Start label / arrow
  const startText = texts.find((t) => /^start$/i.test(t.text));
  if (startText) {
    let bestNode: CircleInfo | null = null;
    let bestDist = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x - startText.x, n.y - startText.y);
      if (d < bestDist) {
        bestDist = d;
        bestNode = n;
      }
    }
    if (bestNode) bestNode.isInitial = true;
  }
  const initialLine = Array.from(svg.querySelectorAll('line')).find((ln) => {
    const x1 = parseFloat(ln.getAttribute('x1') || '0');
    const y1 = parseFloat(ln.getAttribute('y1') || '0');
    const x2 = parseFloat(ln.getAttribute('x2') || '0');
    const y2 = parseFloat(ln.getAttribute('y2') || '0');
    const startsInCircle = nodes.some((n) => Math.hypot(x1 - n.x, y1 - n.y) <= n.r + 12);
    const endsNearCircle = nodes.find((n) => Math.hypot(x2 - n.x, y2 - n.y) <= n.r + 12);
    return !startsInCircle && endsNearCircle;
  });
  if (initialLine && !nodes.some((n) => n.isInitial)) {
    const x2 = parseFloat(initialLine.getAttribute('x2') || '0');
    const y2 = parseFloat(initialLine.getAttribute('y2') || '0');
    let bestNode: CircleInfo | null = null;
    let bestDist = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x - x2, n.y - y2);
      if (d < bestDist) {
        bestDist = d;
        bestNode = n;
      }
    }
    if (bestNode) bestNode.isInitial = true;
  }

  // Parse edge paths and attach closest unused text label
  const paths = Array.from(svg.querySelectorAll('path')).filter((p) => {
    const d = p.getAttribute('d') || '';
    return /^M\s+[-\d.]+\s+[-\d.]+/i.test(d.trim()) && d.length > 10;
  });

  const transitions: { from: string; symbol: string; to: string }[] = [];
  const nearestNode = (x: number, y: number): CircleInfo | null => {
    let best: CircleInfo | null = null;
    let bestDist = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d <= n.r + 18 && d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  };

  for (const p of paths) {
    const d = (p.getAttribute('d') || '').trim();
    const nums = d.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    if (nums.length < 4) continue;
    const sx = nums[0];
    const sy = nums[1];
    const ex = nums[nums.length - 2];
    const ey = nums[nums.length - 1];
    const fromNode = nearestNode(sx, sy);
    const toNode = nearestNode(ex, ey);
    if (!fromNode || !toNode) continue;

    // Midpoint estimate (for Q or C curve)
    const mx = nums.length >= 6 ? nums[2] : (sx + ex) / 2;
    const my = nums.length >= 6 ? nums[3] : (sy + ey) / 2;
    const estX = 0.25 * sx + 0.5 * mx + 0.25 * ex;
    const estY = 0.25 * sy + 0.5 * my + 0.25 * ey;

    let bestTextIdx = -1;
    let bestTextDist = Infinity;
    unusedTexts.forEach((tIdx) => {
      const t = texts[tIdx];
      if (/^start$/i.test(t.text)) return;
      const dist = Math.hypot(t.x - estX, t.y - estY);
      if (dist < 75 && dist < bestTextDist) {
        bestTextDist = dist;
        bestTextIdx = tIdx;
      }
    });

    if (bestTextIdx >= 0) {
      const label = texts[bestTextIdx].text;
      unusedTexts.delete(bestTextIdx);
      const syms = label
        .split(/[,/]+/)
        .map((s) => normalizeEpsilonToken(s))
        .filter(Boolean);
      for (const sym of syms) {
        transitions.push({ from: fromNode.label, symbol: sym, to: toNode.label });
      }
    }
  }

  const initialNode = nodes.find((n) => n.isInitial) ?? null;
  const acceptingStates = nodes.filter((n) => n.isAccepting).map((n) => n.label);
  const alphabet = Array.from(
    new Set(transitions.map((t) => t.symbol).filter((s) => s !== EPSILON))
  );

  return buildValidatedAutomaton({
    targetType,
    states: nodes.map((n) => n.label),
    alphabet,
    initialState: initialNode?.label ?? null,
    acceptingStates,
    transitions,
    problemStatement: 'Uploaded SVG state diagram',
    inputKind: 'state-diagram',
    notes: ['Extracted states and transitions from the uploaded SVG state diagram.'],
  });
}

/**
 * Parses a transition table (Markdown pipe table, CSV/TSV, or whitespace-aligned table).
 */
function tryParseTransitionTable(
  raw: string,
  targetType: AutomatonType
): ParseAutomatonOutcome | null {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^[-|:+\s]+$/.test(l));

  if (lines.length < 2) return null;

  // Check if metadata lines precede a table
  let explicitInitial: string | null = null;
  let explicitAccepting: string[] | null = null;
  const tableLines: string[] = [];

  for (const line of lines) {
    if (!line.includes('|')) {
      const initMatch = line.match(
        /(?:^|,|;|\s)\s*(?:initial(?:\s+state)?|start(?:\s+state)?|q_?0|q_?init|init(?:ial)?_?state|s_?0)\s*(?:[:=]|is)\s*([a-zA-Z0-9_']+)/i
      );
      const finalMatch = line.match(
        /(?:^|,|;|\s)\s*(?:final(?:\s+states?)?|accept(?:ing)?(?:\s+states?)?|F)\s*(?:[:=]|is)\s*(\{[^}]*\}|∅|none|empty|[^,;]+)/i
      );
      if (initMatch || finalMatch) {
        if (initMatch) explicitInitial = cleanStateToken(initMatch[1]).id;
        if (finalMatch) explicitAccepting = splitBracedList(finalMatch[1]);
        continue;
      }
    }
    tableLines.push(line);
  }

  if (tableLines.length < 2) return null;

  const splitRow = (line: string): string[] => {
    if (line.includes('|')) {
      return line
        .replace(/^\|/, '')
        .replace(/\|$/, '')
        .split('|')
        .map((c) => c.trim());
    }
    if (line.includes('\t')) {
      return line.split('\t').map((c) => c.trim());
    }
    if (/;\s*/.test(line)) {
      return line.split(';').map((c) => c.trim());
    }
    // Whitespace-separated (2+ spaces)
    return line.split(/\s{2,}/).map((c) => c.trim());
  };

  const headerCells = splitRow(tableLines[0]);
  if (headerCells.length < 2) return null;

  const firstHeader = headerCells[0].toLowerCase();
  const looksLikeTableHeader =
    /(?:state|δ|delta|present|current|q\b)/i.test(firstHeader) ||
    tableLines[0].includes('|') ||
    tableLines[0].includes('\t');

  if (!looksLikeTableHeader) return null;

  const rawColSymbols = headerCells.slice(1).map((col) => {
    const stripped = col
      .replace(/^(?:input|symbol|δ|delta)\s*/i, '')
      .replace(/^['"`]|['"`]$/g, '')
      .trim();
    return normalizeEpsilonToken(stripped);
  });

  if (rawColSymbols.some((s) => s.length === 0)) return null;

  const states: string[] = [];
  let initialState: string | null = explicitInitial;
  const acceptingSet = new Set<string>(explicitAccepting ?? []);
  let sawAnyAcceptingMarker = explicitAccepting !== null;
  const transitions: { from: string; symbol: string; to: string }[] = [];

  for (let r = 1; r < tableLines.length; r++) {
    const cells = splitRow(tableLines[r]);
    if (cells.length < 2) continue;
    const stateInfo = cleanStateToken(cells[0]);
    if (!stateInfo.id) continue;

    states.push(stateInfo.id);
    if (stateInfo.isInitial) initialState = stateInfo.id;
    if (stateInfo.isAccepting) {
      acceptingSet.add(stateInfo.id);
      sawAnyAcceptingMarker = true;
    }

    for (let c = 0; c < rawColSymbols.length; c++) {
      const sym = rawColSymbols[c];
      const cell = cells[c + 1] ?? '';
      const targets = splitTargetStates(cell);
      for (const target of targets) {
        transitions.push({ from: stateInfo.id, symbol: sym, to: target });
      }
    }
  }

  if (states.length === 0) return null;

  // If no explicit -> marker was used, check if 'q0' exists? No—only if explicitly marked or named?
  // Wait: if someone writes a table without ->, ask for clarification unless explicitInitial was provided!
  const alphabet = rawColSymbols.filter((s) => s !== EPSILON);

  return buildValidatedAutomaton({
    targetType,
    states,
    alphabet,
    initialState,
    acceptingStates: sawAnyAcceptingMarker ? Array.from(acceptingSet) : null,
    transitions,
    problemStatement: raw.trim(),
    inputKind: 'transition-table',
  });
}

/**
 * Parses formal 5-tuple / mathematical notation and transition lists:
 * Q = {...}, Σ = {...}, q0 = ..., F = {...}, δ(q0, 0) = {q0, q1}, q0 --0--> q1
 */
function tryParseFormalDefinition(
  raw: string,
  targetType: AutomatonType
): ParseAutomatonOutcome | null {
  const hasFormalMarkers =
    /\bQ\s*=|\b(?:Σ|Sigma|alphabet)\s*=|\bF\s*=|δ\s*\(|delta\s*\(|--[^>]+-->|->/i.test(raw) &&
    (/δ\s*\(|delta\s*\(/i.test(raw) || /--[^>]+-->/.test(raw) || /\bQ\s*=/.test(raw) || /M\s*=\s*\(/i.test(raw));

  if (!hasFormalMarkers) return null;

  const states: string[] = [];
  const alphabet: string[] = [];
  let initialState: string | null = null;
  let acceptingStates: string[] | null = null;
  const transitions: { from: string; symbol: string; to: string }[] = [];

  // 1. Check inline 5-tuple: M = ({q0, q1}, {0, 1}, δ, q0, {q1})
  const tupleMatch = raw.match(
    /(?:M\s*=\s*)?\(\s*\{([^}]*)\}\s*,\s*\{([^}]*)\}\s*,\s*(?:δ|delta)\s*,\s*([a-zA-Z0-9_']+|\{[^}]*\})\s*,\s*(\{[^}]*\}|∅)\s*\)/i
  );
  if (tupleMatch) {
    states.push(...splitBracedList(tupleMatch[1]));
    alphabet.push(...splitBracedList(tupleMatch[2]));
    initialState = cleanStateToken(tupleMatch[3].replace(/[{}]/g, '')).id;
    acceptingStates = splitBracedList(tupleMatch[4]);
  }

  // 1b. Symbolic 5-tuple: M = (Q, Σ, δ, q2, F) -> extracts initialState when Q, Σ, F are named below
  const symbolicTupleMatch = raw.match(
    /(?:M\s*=\s*)?\(\s*Q\s*,\s*(?:Σ|Sigma)\s*,\s*(?:δ|delta)\s*,\s*([a-zA-Z0-9_']+)\s*,\s*F\s*\)/i
  );
  if (symbolicTupleMatch) {
    initialState = cleanStateToken(symbolicTupleMatch[1]).id;
  }

  // 2. Named assignments: Q = {...}, Σ = {...}, q0 = ..., F = {...}
  const qMatch = raw.match(/(?:^|\n|,|;)\s*(?:Q|States)\s*[:=]\s*(\{[^}]*\}|[^\n;]+)/im);
  if (qMatch && states.length === 0) {
    for (const tok of splitBracedList(qMatch[1])) {
      const cleaned = cleanStateToken(tok);
      if (cleaned.id) {
        states.push(cleaned.id);
        if (cleaned.isInitial) initialState = cleaned.id;
        if (cleaned.isAccepting) {
          acceptingStates = [...(acceptingStates ?? []), cleaned.id];
        }
      }
    }
  }

  const sigmaMatch = raw.match(
    /(?:^|\n|,|;)\s*(?:Σ|Sigma|Alphabet)\s*[:=]\s*(\{[^}]*\}|[^\n;]+)/im
  );
  if (sigmaMatch && alphabet.length === 0) {
    alphabet.push(...splitBracedList(sigmaMatch[1]));
  }

  const initMatch = raw.match(
    /(?:^|\n|,|;|\s)\s*(?:Initial(?:\s+state)?|Start(?:\s+state)?|q_?0|q_?init|init(?:ial)?_?state|s_?0)\s*(?:[:=]|is)\s*([a-zA-Z0-9_']+)/im
  );
  if (initMatch) {
    initialState = cleanStateToken(initMatch[1]).id;
  }

  const finalMatch = raw.match(
    /(?:^|\n|,|;)\s*(?:F|Final(?:\s+states?)?|Accept(?:ing)?(?:\s+states?)?)\s*[:=]\s*(\{[^}]*\}|∅|none|empty|[^\n;]+)/im
  );
  if (finalMatch) {
    acceptingStates = splitBracedList(finalMatch[1]);
  }

  // 3. Parse transitions:
  // Pattern A: δ(q0, 0) = {q0, q1}  or  delta(q0, eps) -> q1
  const deltaRegex =
    /(?:δ|delta)\s*\(\s*([a-zA-Z0-9_']+)\s*,\s*([^)]+?)\s*\)\s*(?:=|->|→|:)\s*(\{[^}]*\}|∅|[a-zA-Z0-9_']+)/gi;
  let m: RegExpExecArray | null;
  while ((m = deltaRegex.exec(raw)) !== null) {
    const from = cleanStateToken(m[1]).id;
    const rawSyms = m[2].replace(/^\{|\}$/g, '').split(/[,/]/);
    const targets = splitTargetStates(m[3]);
    for (const rawSym of rawSyms) {
      const sym = normalizeEpsilonToken(rawSym.replace(/^['"`]|['"`]$/g, ''));
      if (!sym) continue;
      for (const to of targets) {
        transitions.push({ from, symbol: sym, to });
      }
    }
  }

  // Pattern B: (q0, 0) -> {q0, q1} (without δ prefix)
  const pairRegex =
    /(?<![a-zA-Z0-9_])\(\s*([a-zA-Z0-9_']+)\s*,\s*([^)]+?)\s*\)\s*(?:=|->|→)\s*(\{[^}]*\}|∅|[a-zA-Z0-9_']+)/g;
  while ((m = pairRegex.exec(raw)) !== null) {
    const beforeIdx = m.index;
    const prefix = raw.slice(Math.max(0, beforeIdx - 6), beforeIdx);
    if (/(?:δ|delta)\s*$/i.test(prefix)) continue; // already handled
    const from = cleanStateToken(m[1]).id;
    const rawSyms = m[2].replace(/^\{|\}$/g, '').split(/[,/]/);
    const targets = splitTargetStates(m[3]);
    for (const rawSym of rawSyms) {
      const sym = normalizeEpsilonToken(rawSym.replace(/^['"`]|['"`]$/g, ''));
      if (!sym) continue;
      for (const to of targets) {
        transitions.push({ from, symbol: sym, to });
      }
    }
  }

  // Pattern C: q0 --0--> q1  or  q0 --(0, 1)--> q1  or  q0 -0-> {q1, q2}
  const arrowRegex =
    /\b([a-zA-Z0-9_']+)\s*-{1,2}\s*\(?([^->\n)]+)\)?\s*-{1,2}>\s*(\{[^}]*\}|[a-zA-Z0-9_']+)/g;
  while ((m = arrowRegex.exec(raw)) !== null) {
    const from = cleanStateToken(m[1]).id;
    const rawSyms = m[2].split(/[,/]/);
    const targets = splitTargetStates(m[3]);
    for (const rawSym of rawSyms) {
      const sym = normalizeEpsilonToken(rawSym.replace(/^['"`]|['"`]$/g, ''));
      if (!sym) continue;
      for (const to of targets) {
        transitions.push({ from, symbol: sym, to });
      }
    }
  }

  // Pattern D: q0, 0 -> q1 (line-by-line)
  const lineArrowRegex =
    /^\s*([a-zA-Z0-9_']+)\s*,\s*([^\s->]+)\s*(?:->|→|=)\s*(\{[^}]*\}|∅|[a-zA-Z0-9_']+)\s*$/gm;
  while ((m = lineArrowRegex.exec(raw)) !== null) {
    const from = cleanStateToken(m[1]).id;
    const sym = normalizeEpsilonToken(m[2].replace(/^['"`]|['"`]$/g, ''));
    const targets = splitTargetStates(m[3]);
    for (const to of targets) {
      transitions.push({ from, symbol: sym, to });
    }
  }

  if (transitions.length === 0 && states.length === 0) {
    return null;
  }

  return buildValidatedAutomaton({
    targetType,
    states,
    alphabet,
    initialState,
    acceptingStates,
    transitions,
    problemStatement: raw.trim(),
    inputKind: 'formal-definition',
  });
}

/**
 * Converts a validated AutomatonSpec into an editable StructuredAutomatonDraft
 * so extracted diagrams/tables can be inspected and corrected in the Table Builder.
 */
export function automatonToStructuredDraft(spec: AutomatonSpec): StructuredAutomatonDraft {
  return {
    title: spec.title,
    states: spec.states.map((s) => s.id),
    alphabet: [...spec.alphabet],
    initialState: spec.initialState,
    acceptingStates: [...spec.acceptingStates],
    transitions: spec.transitions.map((t) => ({
      from: t.from,
      symbol: t.symbol,
      to: t.to,
    })),
  };
}

/**
 * Parses a structured draft coming from the Interactive Table / Matrix Builder.
 */
export function parseStructuredAutomatonDraft(
  draft: StructuredAutomatonDraft,
  targetType: AutomatonType
): ParseAutomatonOutcome {
  return buildValidatedAutomaton({
    targetType,
    states: draft.states,
    alphabet: draft.alphabet,
    initialState: draft.initialState || null,
    acceptingStates: draft.acceptingStates,
    transitions: draft.transitions,
    problemStatement:
      draft.title ||
      `Interactive ${targetType} M = ({${draft.states.join(', ')}}, {${draft.alphabet.join(', ')}}, δ, ${draft.initialState}, {${draft.acceptingStates.join(', ')}})`,
    inputKind: 'interactive-builder',
  });
}

/**
 * Main entry point for parsing any NFA (Objective 1) or DFA (Objective 2) input:
 * - SVG state diagram
 * - Transition table
 * - Formal 5-tuple / mathematical definition
 * - Natural language problem (delegating to existing deterministic solver)
 */
export function parseAutomatonInput(
  rawInput: string,
  targetType: AutomatonType
): ParseAutomatonOutcome {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed) {
    return {
      status: 'clarification',
      errorCategory: 'ambiguous',
      message: `Please provide a ${targetType} problem in natural language, a formal 5-tuple definition, or a transition table.`,
      questions: [
        targetType === 'NFA'
          ? 'Provide an NFA (states Q, alphabet Σ, initial state, final states F, and transitions δ with optional ε), or describe the language in natural language.'
          : 'Provide a DFA (states Q, alphabet Σ, initial state, final states F, and transitions δ), or describe the language in natural language.',
      ],
      suggestions:
        targetType === 'NFA'
          ? [
              'Q = {q0, q1, q2}, Σ = {0, 1}, q0 = q0, F = {q2}\nδ(q0, 0) = {q0, q1}\nδ(q0, 1) = {q0}\nδ(q1, 1) = {q2}',
              'Construct an NFA over Σ = {0,1} that accepts strings ending with 00 or 11.',
            ]
          : [
              'Q = {q0, q1, q2, q3}, Σ = {0, 1}, q0 = q0, F = {q2}\nδ(q0,0)=q1, δ(q0,1)=q0, δ(q1,0)=q1, δ(q1,1)=q2, δ(q2,0)=q1, δ(q2,1)=q0, δ(q3,0)=q2, δ(q3,1)=q3',
              'Construct a DFA over Σ = {0,1} where |w| mod 4 = 0 or |w| mod 4 = 2.',
            ],
    };
  }

  // 1. SVG Diagram
  const svgParsed = tryParseSvgDiagram(trimmed, targetType);
  if (svgParsed) return svgParsed;

  // 2. Transition Table
  const tableParsed = tryParseTransitionTable(trimmed, targetType);
  if (tableParsed) return tableParsed;

  // 3. Formal 5-tuple / Mathematical Definition
  const formalParsed = tryParseFormalDefinition(trimmed, targetType);
  if (formalParsed) return formalParsed;

  // 4. Natural-Language Problem -> delegate to existing validated solver
  const nlOutcome = solveAutomatonLocally(trimmed, targetType);
  if (nlOutcome.status === 'solved') {
    return {
      status: 'parsed',
      automaton: nlOutcome.automaton,
      inputKind: 'natural-language',
      isPartialDfa: false,
      notes: [
        `Constructed ${nlOutcome.automaton.type} deterministically from natural-language problem statement.`,
      ],
    };
  }

  if (nlOutcome.status === 'error') {
    return {
      status: 'error',
      errorCategory: nlOutcome.errorCategory ?? 'math_input',
      message: nlOutcome.message,
    };
  }

  return {
    status: 'clarification',
    errorCategory: nlOutcome.errorCategory ?? 'ambiguous',
    message: nlOutcome.message,
    questions: nlOutcome.questions,
    suggestions: nlOutcome.suggestions,
  };
}
