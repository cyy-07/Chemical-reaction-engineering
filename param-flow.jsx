/* ============================================================
   param-flow.jsx — 参数影响流向图
   - 显示 R, D, T, k₁, k₂ 如何驱动 φ → η → Y_B
   - 拖动哪个滑块,对应箭头/节点高亮发光
   ============================================================ */

const { useState: _pfUseS } = React;

function ParamFlow({ params, snap, activeKey }) {
  // VB layout
  const W = 280, H = 180;

  // node positions
  const inputs = [
    { key: 'R',    x: 22,  y: 26,  label: 'R',     val: params.R.toFixed(2) + ' mm', drives: ['phi'] },
    { key: 'Deff', x: 22,  y: 60,  label: <>D<tspan baselineShift="sub" fontSize="0.65em">eff</tspan></>, val: params.Deff.toFixed(1), drives: ['phi'] },
    { key: 'T',    x: 22,  y: 94,  label: 'T',     val: params.T.toFixed(0) + '°C',  drives: ['k1', 'k2'] },
    { key: 'k1',   x: 22,  y: 128, label: 'k₁',    val: snap.k1.toFixed(3),          drives: ['phi'] },
    { key: 'k2',   x: 22,  y: 162, label: 'k₂',    val: snap.k2.toFixed(3),          drives: ['phi2'] },
  ];

  const mid = [
    { key: 'phi',  x: 138, y: 60,  label: 'φ',     val: snap.phi.toFixed(2) },
    { key: 'phi2', x: 138, y: 130, label: <>φ<tspan baselineShift="sub" fontSize="0.65em">2</tspan></>, val: snap.phi2.toFixed(2) },
  ];

  const out = [
    { key: 'eta',  x: 240, y: 60,  label: 'η',     val: snap.eta.toFixed(3) },
    { key: 'YB',   x: 240, y: 130, label: <>Y<tspan baselineShift="sub" fontSize="0.65em">B</tspan></>, val: (snap.Y_B_local * 100).toFixed(0) + '%' },
  ];

  // edges defined as (fromKey -> toKey)
  const edges = [
    // T -> k1, T -> k2
    { from: 'T', to: 'k1', driver: 'T' },
    { from: 'T', to: 'k2', driver: 'T' },
    // R, D, k1 -> phi
    { from: 'R',    to: 'phi', driver: 'R' },
    { from: 'Deff', to: 'phi', driver: 'Deff' },
    { from: 'k1',   to: 'phi', driver: 'k1' },
    // k2 -> phi2
    { from: 'k2',   to: 'phi2', driver: 'k2' },
    // R -> phi2 (also), D -> phi2 (also) -- but visually crowded, skip
    // phi -> eta
    { from: 'phi',  to: 'eta',  driver: null },
    // eta + phi2 -> YB
    { from: 'eta',  to: 'YB',  driver: null },
    { from: 'phi2', to: 'YB',  driver: null },
  ];

  // resolve node by key
  const nodeMap = {};
  [...inputs, ...mid, ...out].forEach(n => nodeMap[n.key] = n);

  // Drawing helpers
  function isActive(key) {
    if (!activeKey) return false;
    if (activeKey === key) return true;
    // mid/out activate when any of their drivers are touched
    if (key === 'phi'  && ['R', 'Deff', 'k1'].includes(activeKey)) return true;
    if (key === 'phi2' && ['R', 'Deff', 'k2'].includes(activeKey)) return true;
    if (key === 'k1' && activeKey === 'T') return true;
    if (key === 'k2' && activeKey === 'T') return true;
    if (key === 'eta' && ['R', 'Deff', 'k1', 'T'].includes(activeKey)) return true;
    if (key === 'YB'  && ['R', 'Deff', 'k1', 'k2', 'T'].includes(activeKey)) return true;
    return false;
  }

  function isEdgeActive(edge) {
    if (!activeKey) return false;
    if (edge.driver === activeKey) return true;
    // downstream propagation
    if (edge.from === 'phi'  && isActive('phi')  && activeKey !== 'k2') return true;
    if (edge.from === 'phi2' && isActive('phi2'))  return true;
    if (edge.from === 'eta'  && isActive('eta')) return true;
    return false;
  }

  function renderNode(n, role) {
    const active = isActive(n.key);
    const fill = active ? 'var(--gold)' : role === 'in' ? 'var(--surface)' : role === 'mid' ? 'var(--bg-2)' : 'var(--gold-tint)';
    const stroke = active ? 'var(--gold)' : 'var(--border-hi)';
    const txtFill = active ? 'white' : 'var(--text-0)';
    const valFill = active ? 'rgba(255,255,255,0.9)' : 'var(--text-3)';
    return (
      <g key={n.key} style={{ transition: 'all 200ms ease' }}>
        <rect x={n.x - 20} y={n.y - 12} width={role === 'in' ? 88 : 56} height={24}
          rx={12} ry={12} fill={fill} stroke={stroke} strokeWidth={active ? 1.5 : 1}
          style={{ filter: active ? 'drop-shadow(0 2px 8px rgba(180,140,40,0.4))' : 'none' }} />
        <text x={n.x - 12} y={n.y + 4} fontFamily="IBM Plex Mono" fontSize="11.5"
          fontStyle="italic" fontWeight="600" fill={txtFill}>{n.label}</text>
        <text x={n.x - 12 + 22} y={n.y + 4} fontFamily="IBM Plex Mono" fontSize="10"
          fill={valFill} style={{ fontFeatureSettings: '"tnum"' }}>
          {n.val}
        </text>
      </g>
    );
  }

  return (
    <div style={{
      background: 'var(--surface)',
      border: '1px solid var(--border)',
      borderRadius: 12,
      padding: '12px 14px 6px',
      marginBottom: 18,
    }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between',
        marginBottom: 6, alignItems: 'baseline',
      }}>
        <div style={{
          fontFamily: 'var(--font-mono)', fontSize: 10.5,
          letterSpacing: '0.16em', color: 'var(--text-3)',
          textTransform: 'uppercase', fontWeight: 600,
        }}>参数 → 结果 流向图</div>
        <div style={{ fontSize: 10, color: 'var(--text-4)' }}>实时</div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {/* edges */}
        {edges.map((e, i) => {
          const a = nodeMap[e.from];
          const b = nodeMap[e.to];
          if (!a || !b) return null;
          const ax = a.x + ([...inputs].includes(a) ? 68 : 36); // right edge of node
          const ay = a.y;
          const bx = b.x - 20; // left edge of node
          const by = b.y;
          const midX = (ax + bx) / 2;
          const active = isEdgeActive(e);
          return (
            <path key={i}
              d={`M ${ax} ${ay} C ${midX} ${ay} ${midX} ${by} ${bx} ${by}`}
              fill="none"
              stroke={active ? 'var(--gold)' : 'rgba(28,32,48,0.18)'}
              strokeWidth={active ? 2 : 1}
              strokeLinecap="round"
              style={{ transition: 'all 250ms ease' }}
              markerEnd={active ? 'url(#flow-arrow-on)' : 'url(#flow-arrow-off)'}
            />
          );
        })}
        <defs>
          <marker id="flow-arrow-off" viewBox="0 0 8 8" refX="7" refY="4"
            markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L 8 4 L 0 8 z" fill="rgba(28,32,48,0.3)" />
          </marker>
          <marker id="flow-arrow-on" viewBox="0 0 8 8" refX="7" refY="4"
            markerWidth="5" markerHeight="5" orient="auto">
            <path d="M0 0 L 8 4 L 0 8 z" fill="var(--gold)" />
          </marker>
        </defs>

        {/* nodes */}
        {inputs.map(n => renderNode(n, 'in'))}
        {mid.map(n => renderNode(n, 'mid'))}
        {out.map(n => renderNode(n, 'out'))}
      </svg>
      <div style={{
        fontSize: 11, color: 'var(--text-3)', padding: '4px 4px 4px',
        lineHeight: 1.5,
      }}>
        滑动左侧任意滑块,本图实时高亮其影响路径。<br />
        <span style={{ color: 'var(--text-4)' }}>
          注:D<sub>eff</sub> 在本教学模型中独立可调(实际物理上它与 T、孔结构耦合)。
        </span>
      </div>
    </div>
  );
}

Object.assign(window, { ParamFlow });
