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
    const key = `${t.from}-->${t.to}`;
    const existing = edgeGroupMap.get(key);
    if (existing) {
      if (!existing.symbols.includes(t.symbol)) {
        existing.symbols.push(t.symbol);
      }
    } else {
      edgeGroupMap.set(key, { from: t.from, to: t.to, symbols: [t.symbol] });
    }
  }

  const edges: GroupedEdge[] = [];

  for (const group of edgeGroupMap.values()) {
    const fromPos = nodes.get(group.from);
    const toPos = nodes.get(group.to);
    if (!fromPos || !toPos) continue;

    const label = group.symbols.join(', ');
    const isEpsilonOnly = group.symbols.every((s) => s === 'ε');

    if (group.from === group.to) {
      const placeBelow = fromPos.y > height * 0.56;
      const dir = placeBelow ? 1 : -1;

      const x1 = fromPos.x - 13;
      const y1 = fromPos.y + dir * (nodeRadius - 2);
      const x2 = fromPos.x + 13;
      const y2 = fromPos.y + dir * (nodeRadius - 2);

      const ctrl1x = fromPos.x - 38;
      const ctrl1y = fromPos.y + dir * (nodeRadius + 56);
      const ctrl2x = fromPos.x + 38;
      const ctrl2y = fromPos.y + dir * (nodeRadius + 56);

      edges.push({
        from: group.from,
        to: group.to,
        symbols: group.symbols,
        label,
        isSelfLoop: true,
        isBidirectional: false,
        pathD: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${ctrl1x.toFixed(1)} ${ctrl1y.toFixed(1)}, ${ctrl2x.toFixed(1)} ${ctrl2y.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
        labelX: fromPos.x,
        labelY: fromPos.y + dir * (nodeRadius + 54),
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

    const layerDiff = Math.abs(toPos.layer - fromPos.layer);
    let curveOffset = 0;
    if (reverseExists) {
      curveOffset = 34;
    } else if (layerDiff > 1 && Math.abs(dy) < 12) {
      curveOffset = toPos.layer > fromPos.layer ? -56 : Math.min(118, 60 + layerDiff * 10);
    } else if (toPos.layer < fromPos.layer && Math.abs(dy) < 25) {
      curveOffset = Math.min(118, 56 + layerDiff * 10);
    } else if (toPos.layer < fromPos.layer && layerDiff > 2 && dist > 220) {
      curveOffset = -64;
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
    const ex = toPos.x - (eDx / eLen) * (nodeRadius + 4);
    const ey = toPos.y - (eDy / eLen) * (nodeRadius + 4);

    const quadMidX = 0.25 * sx + 0.5 * midX + 0.25 * ex;
    const quadMidY = 0.25 * sy + 0.5 * midY + 0.25 * ey;
    const labelPush = curveOffset === 0 ? -14 : Math.sign(curveOffset) * 14;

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

  return edges;
}

export function computeDiagramLayout(
  spec: AutomatonSpec,
  visibleStates?: string[],
  visibleTransitions?: ActiveTransitionRef[]
): DiagramLayout {
  const nodeRadius = 28;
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

  const leftPadding = 115;
  const rightPadding = 95;
  const topPadding = 112;
  const bottomPadding = 108;

  const fullNodes = new Map<string, NodePosition>();
  let width: number;
  let height: number;

  if (numLayers > 7 && maxRowsInAnyLayer === 1) {
    // Wrap long chains (e.g. LCM = 15 modular DFAs) into clean multi-row layout
    const cols = Math.min(6, Math.ceil(numLayers / Math.ceil(numLayers / 6)));
    const rows = Math.ceil(numLayers / cols);
    const horizontalGap = 155;
    const verticalGap = 135;

    width = Math.max(760, leftPadding + (cols - 1) * horizontalGap + rightPadding);
    height = Math.max(300, topPadding + (rows - 1) * verticalGap + bottomPadding);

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
    const horizontalGap = numLayers <= 3 ? 210 : numLayers <= 5 ? 175 : 150;
    const verticalGap = maxRowsInAnyLayer <= 2 ? 128 : 115;

    width = Math.max(
      760,
      leftPadding + Math.max(1, numLayers - 1) * horizontalGap + rightPadding
    );
    height = Math.max(
      290,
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
              ? -14
              : 14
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
