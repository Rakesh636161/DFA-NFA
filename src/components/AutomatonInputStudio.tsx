import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  HelpCircle,
  Loader2,
  Table2,
  Terminal,
} from 'lucide-react';
import { useState } from 'react';
import {
  automatonToStructuredDraft,
  parseAutomatonInput,
  StructuredAutomatonDraft,
} from '../engine/automatonInputParser';
import { AutomatonType, EPSILON, ErrorCategory } from '../engine/types';

export interface InputPreset {
  id: string;
  label: string;
  badge: string;
  text: string;
}

interface AutomatonInputStudioProps {
  mode: AutomatonType;
  title: string;
  subtitle: string;
  submitLabel: string;
  accent: 'violet' | 'cyan';
  prompt: string;
  onPromptChange: (value: string) => void;
  presets: InputPreset[];
  loading: boolean;
  onSubmitText: (text: string) => void;
  onSubmitStructured: (draft: StructuredAutomatonDraft) => void;
  clarification?: {
    message: string;
    questions: string[];
    suggestions: string[];
  } | null;
  errorMessage?: string | null;
  errorCategory?: ErrorCategory;
  onSelectSuggestion?: (suggestion: string) => void;
}

export function AutomatonInputStudio({
  mode,
  title,
  subtitle,
  submitLabel,
  accent,
  prompt,
  onPromptChange,
  presets,
  loading,
  onSubmitText,
  onSubmitStructured,
  clarification,
  errorMessage,
  errorCategory,
  onSelectSuggestion,
}: AutomatonInputStudioProps) {
  const isNfa = mode === 'NFA';
  const [inputTab, setInputTab] = useState<'builder' | 'text'>(
    isNfa ? 'builder' : 'text'
  );

  // Interactive Table Builder state
  const [builderStatesStr, setBuilderStatesStr] = useState(
    isNfa ? 'q0, q1, q2' : 'q0, q1, q2, q3, q4, q5'
  );
  const [builderAlphaStr, setBuilderAlphaStr] = useState('0, 1');
  const [builderIncludeEps, setBuilderIncludeEps] = useState(false);
  const [builderInitial, setBuilderInitial] = useState('q0');
  const [builderAccepting, setBuilderAccepting] = useState<string[]>(
    isNfa ? ['q2'] : ['q2', 'q3', 'q4']
  );
  const [builderCells, setBuilderCells] = useState<Record<string, string>>(
    isNfa
      ? {
          'q0|0': 'q0, q1',
          'q0|1': 'q0',
          'q1|1': 'q2',
        }
      : {
          'q0|0': 'q1',
          'q0|1': 'q2',
          'q1|0': 'q0',
          'q1|1': 'q3',
          'q2|0': 'q4',
          'q2|1': 'q5',
          'q3|0': 'q4',
          'q3|1': 'q5',
          'q4|0': 'q4',
          'q4|1': 'q5',
          'q5|0': 'q5',
          'q5|1': 'q5',
        }
  );

  const loadDraftIntoBuilder = (draft: StructuredAutomatonDraft) => {
    setBuilderStatesStr(draft.states.join(', '));
    setBuilderAlphaStr(draft.alphabet.join(', '));
    setBuilderInitial(draft.initialState);
    setBuilderAccepting(draft.acceptingStates);
    const hasEps = draft.transitions.some((t) => t.symbol === EPSILON);
    setBuilderIncludeEps(isNfa && hasEps);

    const grouped = new Map<string, string[]>();
    for (const t of draft.transitions) {
      const k = `${t.from}|${t.symbol}`;
      const list = grouped.get(k) ?? [];
      if (!list.includes(t.to)) list.push(t.to);
      grouped.set(k, list);
    }
    const cells: Record<string, string> = {};
    grouped.forEach((targets, key) => {
      cells[key] = targets.join(', ');
    });
    setBuilderCells(cells);
  };

  const trySyncTextToBuilder = (rawText: string): boolean => {
    const parsed = parseAutomatonInput(rawText, mode);
    if (parsed.status === 'parsed') {
      loadDraftIntoBuilder(automatonToStructuredDraft(parsed.automaton));
      return true;
    }
    return false;
  };

  const parsedBuilderStates = builderStatesStr
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const parsedBuilderAlpha = builderAlphaStr
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s !== EPSILON);

  const builderColumns =
    isNfa && builderIncludeEps ? [...parsedBuilderAlpha, EPSILON] : parsedBuilderAlpha;

  // Never silently pretend a removed state or q0 is selected when it is not in Q
  const effectiveBuilderInitial = parsedBuilderStates.includes(builderInitial)
    ? builderInitial
    : '';

  const handleStatesChange = (nextVal: string) => {
    setBuilderStatesStr(nextVal);
    const nextList = nextVal
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (!nextList.includes(builderInitial)) {
      setBuilderInitial('');
    }
  };

  const handleToggleAccepting = (st: string) => {
    setBuilderAccepting((prev) =>
      prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
    );
  };

  const handleBuilderSubmit = () => {
    const transitions: { from: string; symbol: string; to: string }[] = [];
    for (const st of parsedBuilderStates) {
      for (const sym of builderColumns) {
        const rawCell = (builderCells[`${st}|${sym}`] || '').trim();
        if (!rawCell || rawCell === '∅' || rawCell === '-' || rawCell === '—') continue;
        const targets = rawCell
          .replace(/^\{|\}$/g, '')
          .split(/[\s,;]+/)
          .map((x) => x.trim())
          .filter(Boolean);
        for (const to of targets) {
          transitions.push({ from: st, symbol: sym, to });
        }
      }
    }

    onSubmitStructured({
      states: parsedBuilderStates,
      alphabet: parsedBuilderAlpha,
      initialState: effectiveBuilderInitial,
      acceptingStates: builderAccepting.filter((s) => parsedBuilderStates.includes(s)),
      transitions,
    });
  };

  const borderClass =
    accent === 'violet'
      ? 'border-violet-500/35'
      : 'border-cyan-500/35';

  const buttonClass =
    accent === 'violet'
      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 shadow-[0_0_18px_rgba(139,92,246,0.3)]'
      : 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 shadow-[0_0_18px_rgba(6,182,212,0.3)]';

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border ${borderClass} bg-[#0b1530]/90 p-5 sm:p-6 space-y-4`}>
        {/* Header + Input Mode Switch */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm sm:text-base font-bold text-white">{title}</h2>
            <p className="text-xs text-slate-400 mt-0.5">{subtitle}</p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl border border-slate-700/80 bg-[#071024] p-1 gap-1">
            <button
              type="button"
              onClick={() => setInputTab('builder')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                inputTab === 'builder'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              <span>Transition Table</span>
            </button>

            <button
              type="button"
              onClick={() => setInputTab('text')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors ${
                inputTab === 'text'
                  ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-500/40'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
              <span>{isNfa ? '5-Tuple / Paste' : 'Math Definition / NL'}</span>
            </button>
          </div>
        </div>

        {/* Quick Example Presets */}
        {presets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Load Example:
            </span>
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  onPromptChange(preset.text);
                  const synced = trySyncTextToBuilder(preset.text);
                  if (synced && isNfa) {
                    setInputTab('builder');
                  } else if (!synced) {
                    setInputTab('text');
                  }
                  onSubmitText(preset.text);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700/90 bg-[#071024] px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-400/60 hover:text-cyan-200 cursor-pointer transition-colors"
              >
                <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-300">
                  {preset.badge}
                </span>
                <span>{preset.label}</span>
              </button>
            ))}
          </div>
        )}

        {inputTab === 'builder' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">
                  States Q (comma-separated)
                </label>
                <input
                  type="text"
                  value={builderStatesStr}
                  onChange={(e) => handleStatesChange(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#071024] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-300">
                  Input Alphabet Σ (comma-separated)
                </label>
                <input
                  type="text"
                  value={builderAlphaStr}
                  onChange={(e) => setBuilderAlphaStr(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#071024] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={`builder-initial-${mode.toLowerCase()}`}
                  className="text-xs font-semibold text-slate-300"
                >
                  Initial State
                </label>
                <select
                  id={`builder-initial-${mode.toLowerCase()}`}
                  value={effectiveBuilderInitial}
                  onChange={(e) => setBuilderInitial(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#071024] px-3 py-2 font-mono text-xs text-white focus:border-cyan-400 focus:outline-none"
                >
                  <option value="" disabled>
                    -- Select initial state --
                  </option>
                  {parsedBuilderStates.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {isNfa && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs text-violet-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={builderIncludeEps}
                    onChange={(e) => setBuilderIncludeEps(e.target.checked)}
                    className="rounded border-slate-600 bg-[#071024] text-violet-500"
                  />
                  <span>Include ε-transitions column (ε-NFA)</span>
                </label>
                <span className="text-[11px] text-slate-400">
                  For multiple destinations, separate states with commas (e.g. <code className="font-mono text-cyan-200">q0, q1</code>). Leave blank or write <code className="font-mono">∅</code> for no transition.
                </span>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#071024]">
              <table className="w-full border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-slate-800 bg-[#0b1530] text-slate-300">
                    <th className="px-3.5 py-2.5 font-semibold">State</th>
                    <th className="px-3.5 py-2.5 font-semibold">Final?</th>
                    {builderColumns.map((sym) => (
                      <th key={sym} className="px-3.5 py-2.5 font-semibold font-mono text-cyan-300">
                        δ(q, {sym})
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {parsedBuilderStates.map((st) => (
                    <tr key={st}>
                      <td className="px-3.5 py-2 font-mono font-semibold text-white whitespace-nowrap">
                        {st === effectiveBuilderInitial ? '→ ' : ''}
                        {st}
                      </td>
                      <td className="px-3.5 py-2">
                        <input
                          type="checkbox"
                          checked={builderAccepting.includes(st)}
                          onChange={() => handleToggleAccepting(st)}
                          aria-label={`Mark ${st} as accepting`}
                          className="h-4 w-4 rounded border-slate-600 bg-[#050a18] text-cyan-400 cursor-pointer"
                        />
                      </td>
                      {builderColumns.map((sym) => {
                        const key = `${st}|${sym}`;
                        return (
                          <td key={key} className="px-2.5 py-2">
                            <input
                              type="text"
                              value={builderCells[key] ?? ''}
                              onChange={(e) =>
                                setBuilderCells((prev) => ({
                                  ...prev,
                                  [key]: e.target.value,
                                }))
                              }
                              placeholder={isNfa ? '∅ or q0, q1' : 'q0'}
                              className="w-full min-w-[84px] rounded-lg border border-slate-700/80 bg-[#0b1530] px-2.5 py-1.5 font-mono text-xs text-white placeholder:text-slate-600 focus:border-cyan-400 focus:outline-none"
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={handleBuilderSubmit}
                disabled={loading}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer transition-all whitespace-nowrap shrink-0 disabled:opacity-60 ${buttonClass}`}
              >
                <span>{submitLabel}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {inputTab === 'text' && (
          <>
            <textarea
              id={`studio-input-${mode.toLowerCase()}`}
              rows={5}
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  onSubmitText(prompt);
                }
              }}
              placeholder={
                isNfa
                  ? 'Paste an NFA 5-tuple (Q, Σ, δ, initial, F) or a Markdown/CSV transition table...'
                  : 'Paste a DFA 5-tuple (Q, Σ, δ, initial, F), a transition table, or a natural-language DFA problem (e.g. "Construct a DFA for binary strings divisible by 3")...'
              }
              className="w-full rounded-xl border border-slate-700 bg-[#071024] px-4 py-3 font-mono text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20 resize-y"
            />

            <div className="flex items-center justify-end">
              <button
                type="button"
                onClick={() => {
                  trySyncTextToBuilder(prompt);
                  onSubmitText(prompt);
                }}
                disabled={loading}
                className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer transition-all whitespace-nowrap shrink-0 disabled:opacity-60 ${buttonClass}`}
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Computing...</span>
                  </>
                ) : (
                  <>
                    <span>{submitLabel}</span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </div>
          </>
        )}
      </div>

      {/* Ambiguous / Missing Info Clarification Banner */}
      {clarification && (
        <div
          role="status"
          data-error-category="ambiguous"
          className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-5 space-y-2.5"
        >
          <div className="flex items-start gap-2.5">
            <HelpCircle className="h-5 w-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-2">
              <h3 className="text-sm font-bold text-amber-200">
                Clarification Needed — Incomplete or Ambiguous Input
              </h3>
              <p className="text-sm text-amber-100">{clarification.message}</p>
              {clarification.questions.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-amber-100/90 space-y-1">
                  {clarification.questions.map((q, i) => (
                    <li key={i}>{q}</li>
                  ))}
                </ul>
              )}
              {clarification.suggestions.length > 0 && onSelectSuggestion && (
                <div className="pt-1 flex flex-wrap gap-2">
                  {clarification.suggestions.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onSelectSuggestion(s)}
                      className="rounded-lg border border-amber-400/40 bg-[#071024] px-3 py-1.5 font-mono text-xs text-slate-200 hover:border-cyan-400 hover:text-cyan-200 cursor-pointer text-left"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mathematical Input Error Banner */}
      {errorMessage && (
        <div
          role="alert"
          data-error-category={errorCategory || 'math_input'}
          className="rounded-xl border p-4 sm:p-5 flex items-start gap-3 text-sm border-rose-500/40 bg-rose-500/10 text-rose-100"
        >
          {errorCategory === 'math_input' ? (
            <AlertTriangle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="h-5 w-5 text-rose-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-rose-200">
              Mathematical Input Error
            </h3>
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        </div>
      )}
    </div>
  );
}
