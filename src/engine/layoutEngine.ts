import { ActiveTransitionRef, AutomatonSpec } from './types';

export interface NodePosition {
  id: string;
  x: number;
  y: number;
  layer: number;
}

export interface GroupedEdge {
  from: string;
  to: string;
  symbols: string[];
  label: string;
  isSelfLoop: boolean;
  isBidirectional: boolean;
  pathD: string;
  labelX: number;
  labelY: number;
  isEpsilonOnly: boolean;
}

export interface DiagramLayout {
  width: number;
  height: number;
  nodeRadius: number;
  nodes: Map<string, NodePosition>;
  edges: GroupedEdge[];
}

export function wrapStateLabelLines(label: string): string[] {
  const trimmed = (label ?? '').trim();
  if (!trimmed || trimmed.toLowerCase() === 'null' || trimmed.toLowerCase() === 'undefined') {
    return ['∅'];
  }
  if (trimmed.length <= 9) return [trimmed];

  // Wrap braced subset labels like {q0, q1, q2} cleanly after commas
  const parts = trimmed.split(/,\s*/);
  if (parts.length <= 1) return [trimmed];

  const lines: string[] = [];
  let current = '';
  for (let i = 0; i < parts.length; i++) {
    const token = i < parts.length - 1 ? `${parts[i]},` : parts[i];
    const candidate = current ? `${current} ${token}` : token;
    if (current && candidate.length > 10) {
      lines.push(current);
      current = token;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function pointToSegmentDistance(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number
): number {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function buildGroupedEdges(
  transitions: { from: string; symbol: string; to: string }[],
  nodes: Map<string, NodePosition>,
  nodeRadius: number,
  height: number,
  allGraphTransitions: { from: string; to: string }[]
): GroupedEdge[] {
  const fullEdgePairs = new Set(allGraphTransitions.map((t) => `${t.from}-->${t.to}`));

  const edgeGroupMap = new Map<string, { from: string; to: string; symbols: string[] }>();
  for (const t of transitions) {
    const sym = (t.symbol ?? '').trim();
    if (!sym || sym.toLowerCase() === 'null' || sym.toLowerCase() === 'undefined') continue;
    const key = `${t.from}-->${t.to}`;
    const existing = edgeGroupMap.get(key);
    if (existing) {
      if (!existing.symbols.includes(sym)) {
        existing.symbols.push(sym);
      }
    } else {
      edgeGroupMap.set(key, { from: t.from, to: t.to, symbols: [sym] });
    }
  }

  // Precompute incident vertical bias per node so self-loops open away from crowded arrows
  const incidentDySum = new Map<string, number>();
  for (const group of edgeGroupMap.values()) {
    if (group.from === group.to) continue;
    const fPos = nodes.get(group.from);
    const tPos = nodes.get(group.to);
    if (!fPos || !tPos) continue;
    incidentDySum.set(group.from, (incidentDySum.get(group.from) ?? 0) + (tPos.y - fPos.y));
    incidentDySum.set(group.to, (incidentDySum.get(group.to) ?? 0) + (fPos.y - tPos.y));
  }

  const allNodePositions = Array.from(nodes.values());
  const edges: GroupedEdge[] = [];
  let longArcCounter = 0;

  for (const group of edgeGroupMap.values()) {
    const fromPos = nodes.get(group.from);
    const toPos = nodes.get(group.to);
    if (!fromPos || !toPos) continue;

    const label = group.symbols.join(', ');
    const isEpsilonOnly = group.symbols.every((s) => s === 'ε');

    if (group.from === group.to) {
      const bias = incidentDySum.get(group.from) ?? 0;
      const dir =
        Math.abs(bias) > 12
          ? bias > 0
            ? -1
            : 1
          : fromPos.y > height * 0.56
            ? 1
            : -1;

      const spreadX = nodeRadius > 28 ? Math.round(nodeRadius * 0.45) : 14;
      const loopReachX = nodeRadius > 28 ? nodeRadius + 22 : 42;
      const loopReachY = nodeRadius + 62;

      const x1 = fromPos.x - spreadX;
      const y1 = fromPos.y + dir * (nodeRadius - 2);
      const x2 = fromPos.x + spreadX;
      const y2 = fromPos.y + dir * (nodeRadius - 2);

      const ctrl1x = fromPos.x - loopReachX;
      const ctrl1y = fromPos.y + dir * loopReachY;
      const ctrl2x = fromPos.x + loopReachX;
      const ctrl2y = fromPos.y + dir * loopReachY;

      edges.push({
        from: group.from,
        to: group.to,
        symbols: group.symbols,
        label,
        isSelfLoop: true,
        isBidirectional: false,
        pathD: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${ctrl1x.toFixed(1)} ${ctrl1y.toFixed(1)}, ${ctrl2x.toFixed(1)} ${ctrl2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        labelX: fromPos.x,
        labelY: fromPos.y + dir * (nodeRadius + 58),
        isEpsilonOnly,
      });
      continue;
    }

    // Use full graph knowledge for bidirectional curve stability across progressive steps
    const reverseExists = fullEdgePairs.has(`${group.to}-->${group.from}`);
    const dx = toPos.x - fromPos.x;
    const dy = toPos.y - fromPos.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;
    const px = -uy;
    const py = ux;

    // Detect if straight segment passes close to any intermediate node circle
    const hasObstacleNode = allNodePositions.some((other) => {
      if (other.id === group.from || other.id === group.to) return false;
      const d = pointToSegmentDistance(other.x, other.y, fromPos.x, fromPos.y, toPos.x, toPos.y);
      return d < nodeRadius + 24;
    });

    const layerDiff = Math.abs(toPos.layer - fromPos.layer);
    let curveOffset = 0;
    if (reverseExists) {
      curveOffset = Math.max(48, Math.round(nodeRadius * 1.25));
    } else if (hasObstacleNode || (layerDiff > 1 && Math.abs(dy) < 18)) {
      const stagger = (longArcCounter % 3) * 26;
      longArcCounter += 1;
      const baseArc = Math.min(138, 66 + layerDiff * 14 + stagger);
      // Forward skip edges curve above (-baseArc since py > 0); backward edges also use -baseArc
      // because py < 0 on leftward chords, bending them smoothly BELOW the main row so corridors never collide.
      curveOffset = -baseArc;
    } else if (toPos.layer < fromPos.layer && Math.abs(dy) < 28) {
      const stagger = (longArcCounter % 3) * 24;
      longArcCounter += 1;
      curveOffset = -Math.min(138, 64 + layerDiff * 12 + stagger);
    } else if (toPos.layer < fromPos.layer && layerDiff > 2 && dist > 220) {
      curveOffset = -74;
    }

    const midX = (fromPos.x + toPos.x) / 2 + px * curveOffset;
    const midY = (fromPos.y + toPos.y) / 2 + py * curveOffset;

    const sDx = midX - fromPos.x;
    const sDy = midY - fromPos.y;
    const sLen = Math.hypot(sDx, sDy) || 1;
    const sx = fromPos.x + (sDx / sLen) * nodeRadius;
    const sy = fromPos.y + (sDy / sLen) * nodeRadius;

    const eDx = toPos.x - midX;
    const eDy = toPos.y - midY;
    const eLen = Math.hypot(eDx, eDy) || 1;
    const ex = toPos.x - (eDx / eLen) * (nodeRadius + 5);
    const ey = toPos.y - (eDy / eLen) * (nodeRadius + 5);

    const quadMidX = 0.25 * sx + 0.5 * midX + 0.25 * ex;
    const quadMidY = 0.25 * sy + 0.5 * midY + 0.25 * ey;
    const labelPush = curveOffset === 0 ? -16 : Math.sign(curveOffset) * 16;

    edges.push({
      from: group.from,
      to: group.to,
      symbols: group.symbols,
      label,
      isSelfLoop: false,
      isBidirectional: reverseExists,
      pathD: `M ${sx.toFixed(1)} ${sy.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
      labelX: quadMidX + px * labelPush,
      labelY: quadMidY + py * labelPush,
      isEpsilonOnly,
    });
  }

  // De-conflict edge label rectangles against node circles and other edge labels
  const placedBoxes: { x: number; y: number; w: number; h: number }[] = [];
  for (const edge of edges) {
    const w = Math.max(26, edge.label.length * 8.5 + 14);
    const h = 22;
    let lx = edge.labelX;
    let ly = edge.labelY;

    const collides = (cx: number, cy: number) => {
      for (const nPos of allNodePositions) {
        if (Math.hypot(cx - nPos.x, cy - nPos.y) < nodeRadius + 16) return true;
      }
      for (const box of placedBoxes) {
        if (Math.abs(cx - box.x) < (w + box.w) / 2 + 6 && Math.abs(cy - box.y) < (h + box.h) / 2 + 4) {
          return true;
        }
      }
      return false;
    };

    if (collides(lx, ly)) {
      const offsets = [22, -22, 40, -40, 58, -58];
      for (const dyOff of offsets) {
        if (!collides(lx, ly + dyOff)) {
          ly += dyOff;
          break;
        }
      }
    }

    edge.labelX = lx;
    edge.labelY = ly;
    placedBoxes.push({ x: lx, y: ly, w, h });
  }

  return edges;
}

export function computeDiagramLayout(
  spec: AutomatonSpec,
  visibleStates?: string[],
  visibleTransitions?: ActiveTransitionRef[]
): DiagramLayout {
  const maxLineLength = spec.states.reduce((maxLen, s) => {
    const lines = wrapStateLabelLines(s.label);
    const localMax = lines.reduce((m, l) => Math.max(m, l.length), 0);
    return Math.max(maxLen, localMax);
  }, 0);
  const maxLineCount = spec.states.reduce(
    (maxC, s) => Math.max(maxC, wrapStateLabelLines(s.label).length),
    1
  );

  // Preserve 28px radius for standard short labels (q0..q14, M0..M9),
  // and expand cleanly when subset labels like {q0, q1, q2} are rendered inside circles.
  const nodeRadius =
    maxLineLength <= 5 && maxLineCount === 1
      ? 28
      : Math.max(36, Math.min(50, Math.round(22 + maxLineLength * 2.1 + (maxLineCount - 1) * 5)));
  const extraRadius = nodeRadius - 28;
  const n = spec.states.length;

  // Assign BFS layers from initialState on the full spec so positions stay 100% stable during animation
  const layerMap = new Map<string, number>();
  layerMap.set(spec.initialState, 0);
  const queue = [spec.initialState];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    const currLayer = layerMap.get(curr)!;
    for (const t of spec.transitions) {
      if (t.from === curr && !layerMap.has(t.to)) {
        layerMap.set(t.to, currLayer + 1);
        queue.push(t.to);
      }
    }
  }

  let maxLayer = 0;
  for (const val of layerMap.values()) maxLayer = Math.max(maxLayer, val);
  for (const s of spec.states) {
    if (!layerMap.has(s.id)) {
      maxLayer += 1;
      layerMap.set(s.id, maxLayer);
    }
  }

  const layers = new Map<number, string[]>();
  for (const s of spec.states) {
    const l = layerMap.get(s.id) ?? 0;
    const arr = layers.get(l) ?? [];
    arr.push(s.id);
    layers.set(l, arr);
  }

  const numLayers = Math.max(...Array.from(layers.keys()), 0) + 1;
  const maxRowsInAnyLayer = Math.max(...Array.from(layers.values()).map((a) => a.length), 1);

  const leftPadding = 130 + extraRadius;
  const rightPadding = 115 + extraRadius;
  const topPadding = 130 + extraRadius;
  const bottomPadding = 130 + extraRadius;

  const fullNodes = new Map<string, NodePosition>();
  let width: number;
  let height: number;

  if (numLayers > 7 && maxRowsInAnyLayer === 1) {
    // Wrap long chains (e.g. LCM = 15 modular DFAs) into clean multi-row layout
    const cols = Math.min(6, Math.ceil(numLayers / Math.ceil(numLayers / 6)));
    const rows = Math.ceil(numLayers / cols);
    const horizontalGap = 175 + extraRadius * 2.2;
    const verticalGap = 155 + extraRadius * 2.2;

    width = Math.max(820, leftPadding + (cols - 1) * horizontalGap + rightPadding);
    height = Math.max(340, topPadding + (rows - 1) * verticalGap + bottomPadding);

    const sortedLayerIndices = Array.from(layers.keys()).sort((a, b) => a - b);
    sortedLayerIndices.forEach((layerIdx, idx) => {
      const id = layers.get(layerIdx)![0];
      const row = Math.floor(idx / cols);
      const colInRow = idx % cols;
      // Serpentine order keeps consecutive q_i -> q_{i+1} transitions short without crossing back across the whole canvas
      const col = row % 2 === 0 ? colInRow : cols - 1 - colInRow;
      fullNodes.set(id, {
        id,
        x: leftPadding + col * horizontalGap,
        y: topPadding + row * verticalGap,
        layer: layerIdx,
      });
    });
  } else {
    const horizontalGap =
      (numLayers <= 3 ? 235 : numLayers <= 5 ? 205 : 185) + extraRadius * 2.4;
    const verticalGap =
      (maxRowsInAnyLayer <= 2 ? 156 : 144) + extraRadius * 2.2;

    width = Math.max(
      800,
      leftPadding + Math.max(1, numLayers - 1) * horizontalGap + rightPadding
    );
    height = Math.max(
      340,
      topPadding + Math.max(0, maxRowsInAnyLayer - 1) * verticalGap + bottomPadding
    );

    const sortedLayerIndices = Array.from(layers.keys()).sort((a, b) => a - b);

    for (const layerIdx of sortedLayerIndices) {
      const ids = layers.get(layerIdx)!;
      const x =
        numLayers === 1
          ? width / 2
          : leftPadding + (layerIdx / (numLayers - 1)) * (width - leftPadding - rightPadding);

      const totalLayerHeight = (ids.length - 1) * verticalGap;
      const startY = height / 2 - totalLayerHeight / 2;

      ids.forEach((id, rowIdx) => {
        const staggerY =
          maxRowsInAnyLayer === 1 && n >= 4 && layerIdx > 0 && layerIdx < numLayers - 1
            ? layerIdx % 2 === 1
              ? -18
              : 18
            : 0;
        fullNodes.set(id, {
          id,
          x,
          y: startY + rowIdx * verticalGap + staggerY,
          layer: layerIdx,
        });
      });
    }
  }

  const nodes = visibleStates
    ? new Map(
        Array.from(fullNodes.entries()).filter(([id]) => visibleStates.includes(id))
      )
    : fullNodes;

  const activeTransList = visibleTransitions ?? spec.transitions;
  const edges = buildGroupedEdges(
    activeTransList,
    nodes,
    nodeRadius,
    height,
    spec.transitions
  );

  return {
    width,
    height,
    nodeRadius,
    nodes,
    edges,
  };
}
