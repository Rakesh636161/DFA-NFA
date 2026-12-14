import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  HelpCircle,
  Loader2,
} from 'lucide-react';
import { ErrorCategory } from '../engine/types';

interface QuestionInputPanelProps {
  label: string;
  placeholder: string;
  accent: 'blue' | 'violet' | 'cyan';
  prompt: string;
  onPromptChange: (value: string) => void;
  loading: boolean;
  onSubmit: (payload: { prompt: string }) => void;
  clarification?: {
    message: string;
    questions: string[];
    suggestions: string[];
  } | null;
  errorMessage?: string | null;
  errorCategory?: ErrorCategory;
  onSelectSuggestion?: (suggestion: string) => void;
}

export function QuestionInputPanel({
  label,
  placeholder,
  accent,
  prompt,
  onPromptChange,
  loading,
  onSubmit,
  clarification,
  errorMessage,
  errorCategory,
  onSelectSuggestion,
}: QuestionInputPanelProps) {
  const handleSolveClick = () => {
    onSubmit({ prompt });
  };

  const borderAccent =
    accent === 'violet'
      ? 'border-violet-500/35 focus:border-violet-400'
      : accent === 'cyan'
        ? 'border-cyan-500/35 focus:border-cyan-400'
        : 'border-blue-500/35 focus:border-blue-400';

  const buttonAccent =
    accent === 'violet'
      ? 'bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-500 hover:to-indigo-500 shadow-[0_0_18px_rgba(139,92,246,0.3)]'
      : accent === 'cyan'
        ? 'bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 shadow-[0_0_18px_rgba(6,182,212,0.3)]'
        : 'bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 shadow-[0_0_18px_rgba(59,130,246,0.3)]';

  return (
    <div className="space-y-4">
      <div className={`rounded-2xl border ${borderAccent} bg-[#0b1530]/90 p-5 sm:p-6 space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="lab-question-input"
            className="text-sm font-semibold text-white"
          >
            {label}
          </label>
          <span className="text-xs text-slate-400">
            Natural language or formal notation
          </span>
        </div>

        <textarea
          id="lab-question-input"
          rows={3}
          value={prompt}
          onChange={(e) => onPromptChange(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              handleSolveClick();
            }
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-slate-700 bg-[#071024] px-4 py-3 text-sm sm:text-base text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/20 resize-y"
        />

        {/* Action Row: Solve Button */}
        <div className="flex items-center justify-end">
          <button
            type="button"
            onClick={handleSolveClick}
            disabled={loading}
            className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold text-white cursor-pointer transition-all whitespace-nowrap shrink-0 disabled:opacity-60 ${buttonAccent}`}
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Analyzing &amp; Solving...</span>
              </>
            ) : (
              <>
                <span>Solve</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Category 2: Ambiguous Question Banner */}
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
                Clarification Needed — Ambiguous Question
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
                      className="rounded-lg border border-amber-400/40 bg-[#071024] px-3 py-1.5 text-xs text-slate-200 hover:border-cyan-400 hover:text-cyan-200 cursor-pointer text-left"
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
