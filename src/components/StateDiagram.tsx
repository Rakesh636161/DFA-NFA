import { Download, Maximize2, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { PointerEvent, useMemo, useRef, useState } from 'react';
import { computeDiagramLayout, wrapStateLabelLines } from '../engine/layoutEngine';
import { ActiveTransitionRef, AutomatonSpec, EPSILON } from '../engine/types';

interface StateDiagramProps {
  spec: AutomatonSpec;
  activeStates?: string[];
  activeTransitions?: ActiveTransitionRef[];
  verdict?: 'accepted' | 'rejected' | null;
  visibleStates?: string[];
  visibleTransitions?: ActiveTransitionRef[];
  newlyAddedStates?: string[];
  newlyAddedTransitions?: ActiveTransitionRef[];
}

export function StateDiagram({
  spec,
  activeStates = [],
  activeTransitions = [],
  verdict = null,
  visibleStates,
  visibleTransitions,
  newlyAddedStates = [],
  newlyAddedTransitions = [],
}: StateDiagramProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragOriginRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [selectedStateId, setSelectedStateId] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const layout = useMemo(
    () => computeDiagramLayout(spec, visibleStates, visibleTransitions),
    [spec, visibleStates, visibleTransitions]
  );

  const activeStateSet = useMemo(() => new Set(activeStates), [activeStates]);
  const newStateSet = useMemo(() => new Set(newlyAddedStates), [newlyAddedStates]);
  const isNfa = spec.type === 'NFA';

  const selectedState = useMemo(
    () => spec.states.find((s) => s.id === selectedStateId) ?? null,
    [spec.states, selectedStateId]
  );

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${spec.id || 'automaton'}-diagram.svg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[role="button"]')) return;
    setIsDragging(true);
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      panX: pan.x,
      panY: pan.y,
    };
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragOriginRef.current) return;
    setPan({
      x: dragOriginRef.current.panX + (e.clientX - dragOriginRef.current.x),
      y: dragOriginRef.current.panY + (e.clientY - dragOriginRef.current.y),
    });
  };

  const handlePointerEnd = () => {
    setIsDragging(false);
    dragOriginRef.current = null;
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleFitView = () => {
    setZoom(layout.width > 950 ? 0.85 : 1);
    setPan({ x: 0, y: 0 });
  };

  const initialPos = layout.nodes.get(spec.initialState);
  const markerSuffix = useMemo(
    () => `${spec.id.replace(/[^a-zA-Z0-9_-]/g, '')}-${visibleStates ? 'prog' : 'full'}`,
    [spec.id, visibleStates]
  );

  return (
    <div className="rounded-xl border border-cyan-500/25 bg-[#071024] overflow-hidden shadow-[0_0_24px_rgba(6,182,212,0.08)]">
      {/* Diagram Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-cyan-500/20 bg-[#0b1530] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-3 w-3 rounded-full border-2 border-cyan-400 bg-[#071024]" />
            <span>State</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-3.5 w-3.5 items-center justify-center rounded-full border border-cyan-400 bg-[#071024]">
              <span className="h-2 w-2 rounded-full border border-cyan-400" />
            </span>
            <span>Accepting State</span>
          </span>
          {activeStates.length > 0 && (
            <span className="inline-flex items-center gap-1.5 font-medium text-white">
              <span
                className={`inline-block h-3 w-3 rounded-full ${
                  verdict === 'accepted'
                    ? 'bg-emerald-400'
                    : verdict === 'rejected'
                      ? 'bg-rose-400'
                      : isNfa
                        ? 'bg-violet-400'
                        : 'bg-cyan-400'
                }`}
              />
              <span>
                Active:{' '}
                <code className="font-mono text-cyan-200">{activeStates.join(', ')}</code>
              </span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="hidden sm:inline-flex items-center gap-1 mr-1 text-[11px] text-slate-400">
            <Move className="h-3 w-3" />
            <span>Drag to pan</span>
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.15).toFixed(2))))}
            aria-label="Zoom out diagram"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#071024] text-slate-300 hover:border-cyan-400/60 hover:text-white cursor-pointer"
          >
            <ZoomOut className="h-4 w-4" />
          </button>
          <span className="w-12 text-center font-mono text-xs text-slate-300 tabular-nums">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.15).toFixed(2))))}
            aria-label="Zoom in diagram"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#071024] text-slate-300 hover:border-cyan-400/60 hover:text-white cursor-pointer"
          >
            <ZoomIn className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleFitView}
            aria-label="Fit diagram to screen"
            title="Fit to screen"
            className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-700 bg-[#071024] px-2 text-xs text-slate-300 hover:border-cyan-400/60 hover:text-white cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Fit</span>
          </button>
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Reset diagram zoom and pan"
            title="Reset zoom and pan"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-700 bg-[#071024] text-slate-300 hover:border-cyan-400/60 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownloadSvg}
            aria-label="Download SVG diagram"
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-slate-700 bg-[#071024] px-2.5 text-xs font-medium text-slate-200 hover:border-cyan-400/60 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export SVG</span>
          </button>
        </div>
      </div>

      {/* SVG Canvas (Zoom + Drag-to-Pan + Responsive Scroll) */}
      <div
        data-testid="automaton-diagram-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerLeave={handlePointerEnd}
        className={`lab-stage-grid relative overflow-auto p-4 ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${layout.width} ${layout.height}`}
          style={{
            width: `${Math.round(layout.width * zoom)}px`,
            maxWidth: zoom <= 1 && pan.x === 0 ? '100%' : 'none',
            height: 'auto',
            transform: `translate(${pan.x}px, ${pan.y}px)`,
          }}
          className="mx-auto block select-none transition-transform duration-75"
          role="img"
          aria-label={`State transition diagram for ${spec.title}`}
        >
          <defs>
            <marker
              id={`arrow-default-${markerSuffix}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#94a3b8" />
            </marker>
            <marker
              id={`arrow-active-cyan-${markerSuffix}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7.5"
              markerHeight="7.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#22d3ee" />
            </marker>
            <marker
              id={`arrow-active-violet-${markerSuffix}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7.5"
              markerHeight="7.5"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#a78bfa" />
            </marker>
            <marker
              id={`arrow-epsilon-${markerSuffix}`}
              viewBox="0 0 10 10"
              refX="8.5"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#a78bfa" />
            </marker>
          </defs>

          {/* Initial State Entry Arrow */}
          {initialPos && (
            <g className="diagram-node-enter">
              <line
                x1={initialPos.x - layout.nodeRadius - 46}
                y1={initialPos.y}
                x2={initialPos.x - layout.nodeRadius - 4}
                y2={initialPos.y}
                stroke="#38bdf8"
                strokeWidth="2.2"
                markerEnd={`url(#arrow-active-cyan-${markerSuffix})`}
              />
              <text
                x={initialPos.x - layout.nodeRadius - 52}
                y={initialPos.y + 4}
                textAnchor="end"
                className="fill-cyan-300 text-[12px] font-semibold"
              >
                Start
              </text>
            </g>
          )}

          {/* Transition Edges (only visible transitions are rendered) */}
          {layout.edges.map((edge) => {
            const isActiveEdge = activeTransitions.some(
              (at) =>
                at.from === edge.from &&
                at.to === edge.to &&
                edge.symbols.includes(at.symbol)
            );
            const isNewlyAddedEdge = newlyAddedTransitions.some(
              (nt) =>
                nt.from === edge.from &&
                nt.to === edge.to &&
                edge.symbols.includes(nt.symbol)
            );

            const highlighted = isActiveEdge || isNewlyAddedEdge;
            const activeStroke = isNfa ? '#a78bfa' : '#22d3ee';
            const strokeColor = highlighted
              ? activeStroke
              : edge.isEpsilonOnly
                ? '#a78bfa'
                : '#64748b';

            const markerId = highlighted
              ? isNfa
                ? `url(#arrow-active-violet-${markerSuffix})`
                : `url(#arrow-active-cyan-${markerSuffix})`
              : edge.isEpsilonOnly
                ? `url(#arrow-epsilon-${markerSuffix})`
                : `url(#arrow-default-${markerSuffix})`;

            const labelWidth = Math.max(24, edge.label.length * 8.5 + 12);

            return (
              <g key={`${edge.from}->${edge.to}`}>
                <path
                  d={edge.pathD}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={highlighted ? 2.8 : 1.85}
                  strokeDasharray={edge.isEpsilonOnly ? '5 4' : undefined}
                  markerEnd={markerId}
                  className={isNewlyAddedEdge && !edge.isEpsilonOnly ? 'diagram-edge-enter' : ''}
                />
                <rect
                  x={edge.labelX - labelWidth / 2}
                  y={edge.labelY - 11}
                  width={labelWidth}
                  height={20}
                  rx={5}
                  fill={highlighted ? (isNfa ? '#2e1065' : '#082f49') : '#0b1530'}
                  stroke={highlighted ? activeStroke : '#334155'}
                  strokeWidth={highlighted ? 1.5 : 1}
                />
                <text
                  x={edge.labelX}
                  y={edge.labelY + 3.5}
                  textAnchor="middle"
                  style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                  className={`text-[12px] font-semibold ${
                    highlighted
                      ? isNfa
                        ? 'fill-violet-200'
                        : 'fill-cyan-200'
                      : edge.label.includes(EPSILON)
                        ? 'fill-violet-300'
                        : 'fill-slate-200'
                  }`}
                >
                  {edge.label}
                </text>
              </g>
            );
          })}

          {/* State Nodes (only visible states are rendered) */}
          {spec.states.map((state) => {
            const pos = layout.nodes.get(state.id);
            if (!pos) return null;

            const isActive = activeStateSet.has(state.id);
            const isNewlyAdded = newStateSet.has(state.id);
            const isSelected = selectedStateId === state.id;

            let fill = '#0b1530';
            let stroke = '#38bdf8';
            let textFill = '#f8fafc';
            let haloStroke: string | null = null;

            if (isActive) {
              if (verdict === 'accepted' && state.isAccepting) {
                fill = '#064e3b';
                stroke = '#34d399';
                textFill = '#ecfdf5';
                haloStroke = '#10b981';
              } else if (verdict === 'rejected') {
                fill = '#4c0519';
                stroke = '#fb7185';
                textFill = '#fff1f2';
                haloStroke = '#f43f5e';
              } else if (isNfa) {
                fill = '#2e1065';
                stroke = '#a78bfa';
                textFill = '#f5f3ff';
                haloStroke = '#8b5cf6';
              } else {
                fill = '#082f49';
                stroke = '#22d3ee';
                textFill = '#ecfeff';
                haloStroke = '#06b6d4';
              }
            } else if (isNewlyAdded) {
              fill = isNfa ? '#2e1065' : '#082f49';
              stroke = isNfa ? '#c4b5fd' : '#22d3ee';
              textFill = '#ffffff';
              haloStroke = isNfa ? '#a78bfa' : '#22d3ee';
            } else if (isSelected) {
              fill = '#172554';
              stroke = '#60a5fa';
            } else {
              stroke = state.isAccepting ? '#22d3ee' : '#64748b';
            }

            return (
              <g
                key={state.id}
                transform={`translate(${pos.x}, ${pos.y})`}
                onClick={() =>
                  setSelectedStateId((prev) => (prev === state.id ? null : state.id))
                }
                className="cursor-pointer"
                role="button"
                tabIndex={0}
                aria-label={`State ${state.label}${state.isInitial ? ', initial state' : ''}${state.isAccepting ? ', accepting state' : ''}`}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedStateId((prev) => (prev === state.id ? null : state.id));
                  }
                }}
              >
                <g className={isNewlyAdded ? 'diagram-node-enter' : ''}>
                  {haloStroke && (
                    <circle
                      r={layout.nodeRadius + 7}
                      fill="none"
                      stroke={haloStroke}
                      strokeWidth="2"
                      strokeOpacity="0.55"
                    />
                  )}
                  <circle
                    r={layout.nodeRadius}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isActive || isNewlyAdded ? 2.6 : 2}
                  />
                  {state.isAccepting && (
                    <circle
                      r={layout.nodeRadius - 5}
                      fill="none"
                      stroke={stroke}
                      strokeWidth="1.75"
                    />
                  )}
                  {(() => {
                    const lines = wrapStateLabelLines(state.label);
                    const fontSizeClass =
                      layout.nodeRadius > 28
                        ? lines.length > 1
                          ? 'text-[11px]'
                          : 'text-[11.5px]'
                        : 'text-[13px]';

                    if (lines.length === 1) {
                      return (
                        <text
                          textAnchor="middle"
                          dy="0.35em"
                          fill={textFill}
                          style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                          className={`${fontSizeClass} font-semibold`}
                        >
                          {lines[0]}
                        </text>
                      );
                    }

                    const lineHeight = 13;
                    const startY = -((lines.length - 1) * lineHeight) / 2;
                    return (
                      <text
                        textAnchor="middle"
                        fill={textFill}
                        style={{ fontFamily: 'IBM Plex Mono, monospace' }}
                        className={`${fontSizeClass} font-semibold`}
                      >
                        {lines.map((line, lIdx) => (
                          <tspan
                            key={lIdx}
                            x="0"
                            y={startY + lIdx * lineHeight}
                            dy="0.35em"
                          >
                            {line}
                          </tspan>
                        ))}
                      </text>
                    );
                  })()}
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* State Role & Transition Inspector Footer */}
      <div className="border-t border-cyan-500/20 bg-[#0b1530] px-4 py-2.5 text-xs text-slate-300">
        {selectedState ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-1">
              <div>
                <span className="font-mono font-semibold text-cyan-300">
                  {selectedState.label}
                </span>
                <span className="mx-2 text-slate-500">·</span>
                <span>{selectedState.meaning}</span>
              </div>
              {(() => {
                const outgoing = spec.transitions.filter(
                  (t) => t.from === selectedState.id
                );
                if (outgoing.length === 0) return null;
                return (
                  <div className="font-mono text-[11px] text-slate-300 flex flex-wrap gap-x-3 gap-y-1">
                    {outgoing.map((t, idx) => (
                      <span key={`${t.symbol}-${t.to}-${idx}`}>
                        δ({selectedState.label}, {t.symbol}) →{' '}
                        <strong className="text-cyan-200">{t.to}</strong>
                      </span>
                    ))}
                  </div>
                );
              })()}
            </div>
            <button
              type="button"
              onClick={() => setSelectedStateId(null)}
              className="text-cyan-300 hover:underline cursor-pointer"
            >
              Clear selection
            </button>
          </div>
        ) : (
          <span>Click any state node to inspect its formal role and transitions.</span>
        )}
      </div>
    </div>
  );
}
