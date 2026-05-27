/* ============================================================
   sphere-viz.jsx — 中心可视化 (论文图风格 / SVG)
   - 球面浓度场: 多色叠加径向渐变 (SVG defs)
   - 反应壳层 / B 峰位 / 贫化核心: 标注 + 引线
   - 流线: 曲线箭头表示扩散方向 (CSS dash animation)
   - 径向浓度曲线 (内嵌 SVG)
   ============================================================ */

const { useRef, useEffect, useMemo, useState } = React;

// ---- helper: build a multi-stop radial gradient from snap arrays ----
function buildGradientStops(snap, nStops = 24) {
  const N = snap.cA.length;
  // Species colours on white bg (sRGB)
  const BG = [253, 250, 244];
  const COL = {
    A: [70, 120, 215],    // deep blue
    B: [50, 165, 145],    // teal
    C: [225, 130, 60],    // burnt amber
  };
  // sphere centre = stop offset 0 (xi=0), edge = offset 1 (xi=1)
  // But SVG <radialGradient> with default cx/cy=50% renders from center outward.
  // We want centre colour at offset 0, edge at offset 1.
  const stops = [];
  for (let i = 0; i < nStops; i++) {
    const xi = i / (nStops - 1);
    const fi = xi * (N - 1);
    const i0 = Math.floor(fi);
    const i1 = Math.min(N - 1, i0 + 1);
    const t = fi - i0;
    const cA = snap.cA[i0] * (1 - t) + snap.cA[i1] * t;
    const cB = snap.cB[i0] * (1 - t) + snap.cB[i1] * t;
    const cC = snap.cC[i0] * (1 - t) + snap.cC[i1] * t;

    const wA = Math.max(0, Math.min(1, cA)) * 0.95;
    const wB = Math.max(0, Math.min(1, cB)) * 1.15;
    const wC = Math.max(0, Math.min(1, cC)) * 0.95;

    let r = BG[0] + (COL.A[0] - BG[0]) * wA + (COL.B[0] - BG[0]) * wB + (COL.C[0] - BG[0]) * wC;
    let g = BG[1] + (COL.A[1] - BG[1]) * wA + (COL.B[1] - BG[1]) * wB + (COL.C[1] - BG[1]) * wC;
    let b = BG[2] + (COL.A[2] - BG[2]) * wA + (COL.B[2] - BG[2]) * wB + (COL.C[2] - BG[2]) * wC;

    r = Math.max(0, Math.min(255, Math.round(r)));
    g = Math.max(0, Math.min(255, Math.round(g)));
    b = Math.max(0, Math.min(255, Math.round(b)));
    stops.push({ offset: xi, color: `rgb(${r}, ${g}, ${b})` });
  }
  return stops;
}

// ---- find B peak radius ----
function findBPeak(snap) {
  let peakI = 0, peakV = 0;
  for (let i = 0; i < snap.cB.length; i++) {
    if (snap.cB[i] > peakV) { peakV = snap.cB[i]; peakI = i; }
  }
  return { xi: peakI / (snap.cB.length - 1), value: peakV };
}

// ============================================================
// SphereSvg — single SVG element holding the whole hero figure
// ============================================================
function SphereSvg({ snap, params, playing, size }) {
  // Use a viewBox bigger than the sphere so annotations fit outside.
  const VB = 720;
  const cx = VB / 2;
  const cy = VB / 2 - 6;
  // === sphere radius VISIBLY scales with R (sqrt mapping for dramatic feel) ===
  // R ∈ [0.05, 5] mm  →  radius ∈ [70, 290] (SVG units)
  const R_MIN = 0.05, R_MAX = 5;
  const t = Math.max(0, Math.min(1, (params.R - R_MIN) / (R_MAX - R_MIN)));
  const radius = 70 + Math.sqrt(t) * 220;

  const stops = useMemo(() => buildGradientStops(snap), [snap]);
  const peak = useMemo(() => findBPeak(snap), [snap]);
  const regime = useMemo(() => window.RxnMath.regimeOf(snap.phi), [snap.phi]);

  // streamline angles (8 paths)
  const STREAM_ANGLES = useMemo(() => {
    const out = [];
    const n = 10;
    for (let i = 0; i < n; i++) out.push((i / n) * Math.PI * 2 + 0.13);
    return out;
  }, []);

  // diffusion-driven dash speed: large Deff → fast moving dashes
  const streamSpeed = 4 + Math.min(20, params.Deff * 0.8);

  // Concentration-aware label values
  const cA_surf = 1.0;
  const cA_center = snap.cA[0].toFixed(2);
  const cB_peak = peak.value.toFixed(2);

  return (
    <svg viewBox={`0 0 ${VB} ${VB}`}
      style={{ width: '100%', height: '100%', maxWidth: size + 200, maxHeight: size + 100, display: 'block' }}>
      <defs>
        {/* main concentration gradient (centre -> edge of sphere) */}
        <radialGradient id="conc-grad" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
          {stops.map((s, i) => (
            <stop key={i} offset={s.offset} stopColor={s.color} />
          ))}
        </radialGradient>

        {/* outer soft shadow */}
        <radialGradient id="sphere-shadow" cx="50%" cy="60%" r="55%">
          <stop offset="0.85" stopColor="rgba(28, 32, 48, 0)" />
          <stop offset="1" stopColor="rgba(28, 32, 48, 0.15)" />
        </radialGradient>

        {/* 3D shading on top */}
        <radialGradient id="sphere-shade" cx="35%" cy="32%" r="80%">
          <stop offset="0" stopColor="rgba(255,255,255,0.55)" />
          <stop offset="0.4" stopColor="rgba(255,255,255,0.08)" />
          <stop offset="1" stopColor="rgba(20, 26, 48, 0.18)" />
        </radialGradient>

        {/* streamline arrowhead */}
        <marker id="arrow-A" viewBox="0 0 10 10" refX="8" refY="5"
          markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M0 0 L 10 5 L 0 10 z" fill="oklch(0.55 0.16 245)" />
        </marker>

        {/* clip to sphere (for inner highlights) */}
        <clipPath id="sphere-clip">
          <circle cx={cx} cy={cy} r={radius} />
        </clipPath>

        {/* B-peak highlight gradient (radial, narrow ring) */}
        <radialGradient id="b-peak-glow" cx="50%" cy="50%" r="50%">
          <stop offset={Math.max(0, peak.xi - 0.05)} stopColor="rgba(255,255,255,0)" />
          <stop offset={peak.xi} stopColor={`rgba(255,255,255,${0.18 + peak.value * 0.35})`} />
          <stop offset={Math.min(1, peak.xi + 0.05)} stopColor="rgba(255,255,255,0)" />
        </radialGradient>
      </defs>

      {/* outer atmospheric halo */}
      <radialGradient id="atmo-halo" cx="50%" cy="50%" r="60%">
        <stop offset="0.6" stopColor="rgba(120, 160, 220, 0)" />
        <stop offset="0.85" stopColor="rgba(120, 160, 220, 0.08)" />
        <stop offset="1" stopColor="rgba(120, 160, 220, 0)" />
      </radialGradient>

      <circle cx={cx} cy={cy} r={radius * 1.4} fill="url(#atmo-halo)" />

      {/* outer drop shadow */}
      <ellipse cx={cx} cy={cy + radius + 20} rx={radius * 0.85} ry={radius * 0.12}
        fill="rgba(28, 32, 48, 0.10)" />

      {/* concentration field */}
      <circle cx={cx} cy={cy} r={radius} fill="url(#conc-grad)" />

      {/* B-peak shell highlight */}
      <circle cx={cx} cy={cy} r={radius} fill="url(#b-peak-glow)"
        style={{ mixBlendMode: 'screen' }} />

      {/* concentric guide rings */}
      {[0.25, 0.5, 0.75].map(g => (
        <circle key={g} cx={cx} cy={cy} r={radius * g} fill="none"
          stroke="rgba(255,255,255,0.18)" strokeWidth="0.8" strokeDasharray="2 4" />
      ))}

      {/* 3D shading on top of field */}
      <circle cx={cx} cy={cy} r={radius} fill="url(#sphere-shade)" />

      {/* crisp outer ring */}
      <circle cx={cx} cy={cy} r={radius} fill="none"
        stroke="rgba(28, 32, 48, 0.5)" strokeWidth="1.1" />

      {/* surface highlight arc (top-left) */}
      <path d={`M ${cx - radius * 0.7} ${cy - radius * 0.7} A ${radius} ${radius} 0 0 1 ${cx + radius * 0.1} ${cy - radius}`}
        fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="1.4" strokeLinecap="round" />

      {/* radial axis (horizontal) */}
      <line x1={cx} y1={cy} x2={cx + radius} y2={cy}
        stroke="rgba(28, 32, 48, 0.32)" strokeDasharray="3 5" />
      {[0.25, 0.5, 0.75, 1.0].map(f => (
        <line key={f} x1={cx + radius * f} y1={cy - 3} x2={cx + radius * f} y2={cy + 3}
          stroke="rgba(28, 32, 48, 0.4)" strokeWidth="1" />
      ))}
      {/* centre dot */}
      <circle cx={cx} cy={cy} r="2.5" fill="rgba(28, 32, 48, 0.6)" />

      {/* === STREAMLINES — diffusive flux entering the particle === */}
      {STREAM_ANGLES.map((ang, i) => {
        const r0 = radius + 75;
        const r1 = radius + 4;
        const x0 = cx + Math.cos(ang) * r0;
        const y0 = cy + Math.sin(ang) * r0;
        const x1 = cx + Math.cos(ang) * r1;
        const y1 = cy + Math.sin(ang) * r1;
        // bend the line slightly tangentially
        const bend = 22;
        const tang = ang + Math.PI / 2;
        const xm = (x0 + x1) / 2 + Math.cos(tang) * bend * 0.5;
        const ym = (y0 + y1) / 2 + Math.sin(tang) * bend * 0.5;
        return (
          <g key={i} opacity="0.85">
            {/* faint shadow line under */}
            <path
              d={`M ${x0.toFixed(1)} ${y0.toFixed(1)} Q ${xm.toFixed(1)} ${ym.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`}
              fill="none"
              stroke="oklch(0.55 0.16 245 / 0.25)"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d={`M ${x0.toFixed(1)} ${y0.toFixed(1)} Q ${xm.toFixed(1)} ${ym.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`}
              fill="none"
              stroke="oklch(0.55 0.16 245)"
              strokeWidth="1.4"
              strokeLinecap="round"
              strokeDasharray="3 5"
              markerEnd="url(#arrow-A)"
              style={{
                animation: playing ? `streamFlow ${(40 / streamSpeed).toFixed(2)}s linear infinite` : 'none',
              }}
            />
          </g>
        );
      })}

      {/* === ANNOTATIONS — anchor positions scale with sphere radius === */}
      {/* 1. Surface (r=R, C_As) */}
      <Annotation
        target={{ x: cx + Math.cos(-Math.PI / 4) * radius, y: cy + Math.sin(-Math.PI / 4) * radius }}
        anchor={{ x: cx + radius + 70, y: cy - radius - 8 }}
        label="外表面"
        sub={<>r = R · C<tspan baselineShift="sub" fontSize="0.7em">A</tspan> = {cA_surf.toFixed(2)} C<tspan baselineShift="sub" fontSize="0.7em">A,s</tspan></>}
      />

      {/* 2. Reactive outer shell */}
      <Annotation
        target={{ x: cx + Math.cos(Math.PI / 5) * radius * 0.96, y: cy + Math.sin(Math.PI / 5) * radius * 0.96 }}
        anchor={{ x: cx + radius + 70, y: cy + 24 }}
        label="反应壳层"
        sub="reactive outer shell"
      />

      {/* 3. B peak position (if B peaks visibly) */}
      {peak.value > 0.04 && (
        <Annotation
          target={{ x: cx - Math.cos(Math.PI / 4) * radius * peak.xi,
                    y: cy + Math.sin(Math.PI / 4) * radius * peak.xi }}
          anchor={{ x: cx - radius - 110, y: cy + radius * 0.35 }}
          label={<><tspan fill="var(--B)" fontWeight="700">B</tspan> 峰位</>}
          sub={<>ξ ≈ {peak.xi.toFixed(2)}  ·  C<tspan baselineShift="sub" fontSize="0.7em">B</tspan> = {cB_peak}</>}
          accent="B"
        />
      )}

      {/* 4. Depleted core */}
      <Annotation
        target={{ x: cx - 6, y: cy + 6 }}
        anchor={{ x: cx - radius - 110, y: cy - radius * 0.3 }}
        label="贫化核心"
        sub={<>C<tspan baselineShift="sub" fontSize="0.7em">A</tspan> = {cA_center}</>}
      />

      {/* 5. R scale ruler at bottom */}
      <g transform={`translate(${cx - radius}, ${cy + radius + 28})`}>
        <line x1="0" y1="0" x2={radius * 2} y2="0" stroke="rgba(28,32,48,0.55)" strokeWidth="1.2" />
        <line x1="0" y1="-5" x2="0" y2="5" stroke="rgba(28,32,48,0.55)" strokeWidth="1.2" />
        <line x1={radius} y1="-5" x2={radius} y2="5" stroke="rgba(28,32,48,0.55)" strokeWidth="1.2" />
        <line x1={radius * 2} y1="-5" x2={radius * 2} y2="5" stroke="rgba(28,32,48,0.55)" strokeWidth="1.2" />
        <text x={radius} y="22" textAnchor="middle"
          fontFamily="IBM Plex Mono" fontSize="15" fill="var(--text-1)" fontWeight="500">
          直径  2R = {(params.R * 2).toFixed(2)} mm
        </text>
      </g>

      {/* 6. φ readout (figure caption-style chip) */}
      <g transform={`translate(${cx - 160}, ${cy + radius + 68})`}>
        <text fontFamily="IBM Plex Mono" fontSize="13"
          letterSpacing="0.16em" fill="var(--text-3)" fontWeight="500">
          THIELE MODULUS  ·  EFFECTIVENESS  ·  REGIME
        </text>
        <text x="0" y="36" fontFamily="IBM Plex Mono" fontSize="34"
          fontWeight="600" fill="var(--text-0)" letterSpacing="-0.01em">
          φ = {snap.phi.toFixed(2)}
        </text>
        <text x="200" y="36" fontFamily="IBM Plex Mono" fontSize="24"
          fill="var(--text-1)" fontWeight="500">
          η = {snap.eta.toFixed(3)}
        </text>
        <text x="0" y="62" fontFamily="IBM Plex Sans" fontSize="16"
          fill={regime.key === 'kinetic' ? 'var(--A)' : regime.key === 'mixed' ? 'var(--gold)' : 'var(--C)'}
          fontWeight="600">
          ● {regime.label}
        </text>
      </g>
    </svg>
  );
}

// ---- Annotation helper (leader line + label) ----
function Annotation({ target, anchor, label, sub, accent }) {
  return (
    <g>
      {/* dot at target */}
      <circle cx={target.x} cy={target.y} r="4" fill="var(--text-0)" opacity="0.8" />
      <circle cx={target.x} cy={target.y} r="8" fill="none"
        stroke="var(--text-0)" strokeOpacity="0.3" strokeWidth="1.2" />

      {/* leader: target -> bend -> anchor */}
      <path
        d={`M ${target.x} ${target.y} L ${(target.x + anchor.x) / 2} ${anchor.y} L ${anchor.x} ${anchor.y}`}
        fill="none"
        stroke="rgba(28, 32, 48, 0.4)"
        strokeWidth="1.2"
      />

      {/* label */}
      <text x={anchor.x + (anchor.x > target.x ? 12 : -12)} y={anchor.y - 2}
        fontFamily="IBM Plex Sans" fontSize="20" fontWeight="600"
        fill="var(--text-0)"
        textAnchor={anchor.x > target.x ? 'start' : 'end'}>
        {label}
      </text>
      <text x={anchor.x + (anchor.x > target.x ? 12 : -12)} y={anchor.y + 22}
        fontFamily="IBM Plex Mono" fontSize="15"
        fill="var(--text-3)"
        textAnchor={anchor.x > target.x ? 'start' : 'end'}>
        {sub}
      </text>
    </g>
  );
}

// ============================================================
// 3) 径向浓度曲线 inset (SVG)
// ============================================================
function RadialProfile({ snap, width = 660, height = 96 }) {
  const N = snap.cA.length;
  const pad = { l: 36, r: 14, t: 12, b: 22 };
  const W = width - pad.l - pad.r;
  const H = height - pad.t - pad.b;

  const mkPath = (arr) => {
    let d = '';
    for (let i = 0; i < N; i++) {
      const x = pad.l + (i / (N - 1)) * W;
      const y = pad.t + (1 - Math.max(0, Math.min(1, arr[i]))) * H;
      d += (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1) + ' ';
    }
    return d;
  };

  return (
    <svg viewBox={`0 0 ${width} ${height}`} style={{ width, height, display: 'block' }}>
      {/* axes */}
      <line x1={pad.l} y1={pad.t} x2={pad.l} y2={pad.t + H} stroke="rgba(28,32,48,0.22)" />
      <line x1={pad.l} y1={pad.t + H} x2={pad.l + W} y2={pad.t + H} stroke="rgba(28,32,48,0.22)" />
      {/* gridlines */}
      {[0.25, 0.5, 0.75].map(g => (
        <line key={g} x1={pad.l} x2={pad.l + W}
          y1={pad.t + (1 - g) * H} y2={pad.t + (1 - g) * H}
          stroke="rgba(28,32,48,0.08)" strokeDasharray="2 3" />
      ))}
      {/* paths */}
      <path d={mkPath(snap.cA)} fill="none" stroke="oklch(0.55 0.16 245)" strokeWidth="2" />
      <path d={mkPath(snap.cB)} fill="none" stroke="oklch(0.58 0.13 180)" strokeWidth="2" />
      <path d={mkPath(snap.cC)} fill="none" stroke="oklch(0.62 0.17 45)" strokeWidth="2" />

      {/* labels */}
      <text x={pad.l - 6} y={pad.t + 4} fill="rgba(28,32,48,0.55)"
        fontFamily="IBM Plex Mono" fontSize="9.5" textAnchor="end">1.0</text>
      <text x={pad.l - 6} y={pad.t + H + 3} fill="rgba(28,32,48,0.55)"
        fontFamily="IBM Plex Mono" fontSize="9.5" textAnchor="end">0</text>
      <text x={pad.l} y={pad.t + H + 14} fill="rgba(28,32,48,0.55)"
        fontFamily="IBM Plex Mono" fontSize="9.5">r = 0  (中心)</text>
      <text x={pad.l + W} y={pad.t + H + 14} fill="rgba(28,32,48,0.55)"
        fontFamily="IBM Plex Mono" fontSize="9.5" textAnchor="end">r = R  (外表面)</text>

      {/* y title */}
      <text x={pad.l - 26} y={pad.t + H / 2} fill="rgba(28,32,48,0.55)"
        fontFamily="IBM Plex Mono" fontSize="9.5"
        transform={`rotate(-90 ${pad.l - 26} ${pad.t + H / 2})`}
        textAnchor="middle">C / C_As</text>
    </svg>
  );
}

// ============================================================
// 4) Center stage container
// ============================================================
function CenterStage({ snap, params, playing, scene }) {
  const sphereAreaRef = useRef(null);
  const [size, setSize] = useState(420);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;

  useEffect(() => {
    function onResize() {
      if (!sphereAreaRef.current) return;
      const r = sphereAreaRef.current.getBoundingClientRect();
      setSize(Math.min(r.width, r.height) * 0.92);
    }
    onResize();
    window.addEventListener('resize', onResize);
    const ro = new ResizeObserver(onResize);
    if (sphereAreaRef.current) ro.observe(sphereAreaRef.current);
    return () => {
      window.removeEventListener('resize', onResize);
      ro.disconnect();
    };
  }, []);

  const onWheel = (e) => {
    e.preventDefault();
    const delta = -e.deltaY * 0.0015;
    setZoom(z => Math.max(0.4, Math.min(3.0, z * (1 + delta))));
  };

  const onMouseDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragRef.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const onMouseMove = (e) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    setPan({ x: dragRef.current.panX + dx, y: dragRef.current.panY + dy });
  };

  const onMouseUp = () => { dragRef.current = null; };

  const resetView = () => { setZoom(1); setPan({ x: 0, y: 0 }); };
  const hasTransform = Math.abs(zoom - 1) > 0.01 || pan.x !== 0 || pan.y !== 0;

  const caption = SCENE_CAPTIONS[scene] || SCENE_CAPTIONS[0];

  return (
    <div className="stage">
      {/* === Header band — caption + equation, never overlaps sphere === */}
      <div className="stage-header">
        <div className="scene-text-col">
          <div className="scene-eyebrow">第 {scene + 1} 幕 · {caption.eyebrow}</div>
          <div className="scene-title" dangerouslySetInnerHTML={{ __html: caption.title }} />
          <div className="scene-body" style={{ marginTop: 6 }}
            dangerouslySetInnerHTML={{ __html: caption.body }} />
        </div>
        <div className="scene-meta-col">
          <div className="eq-pill">
            <span className="eq-sp" style={{ color: 'var(--A)' }}>A</span>
            <span className="eq-arr">─</span>
            <span className="eq-k">k₁</span>
            <span className="eq-arr">→</span>
            <span className="eq-sp" style={{ color: 'var(--B)' }}>B</span>
            <span className="eq-arr">─</span>
            <span className="eq-k">k₂</span>
            <span className="eq-arr">→</span>
            <span className="eq-sp" style={{ color: 'var(--C)' }}>C</span>
          </div>
        </div>
      </div>

      {/* === Sphere area (white paper) === */}
      <div className="sphere-area" ref={sphereAreaRef}
        onWheel={onWheel}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onMouseLeave={onMouseUp}
        style={{ cursor: dragRef.current ? 'grabbing' : 'grab' }}>
        <div style={{
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: 'center center',
          transition: dragRef.current ? 'none' : 'transform 200ms ease-out',
          width: '100%', height: '100%',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}>
          <SphereSvg snap={snap} params={params} playing={playing} size={size} />
        </div>
        {/* zoom + pan indicator + reset */}
        <div style={{
          position: 'absolute', bottom: 16, right: 16,
          display: 'flex', gap: 10, alignItems: 'center',
          background: 'var(--surface)', border: '1px solid var(--border)',
          borderRadius: 10, padding: '8px 14px',
          fontFamily: 'IBM Plex Mono', fontSize: 14, color: 'var(--text-2)',
          boxShadow: 'var(--shadow-md)', pointerEvents: 'auto',
        }} onMouseDown={(e) => e.stopPropagation()}>
          <span style={{ color: 'var(--text-3)' }}>缩放</span>
          <span style={{ color: 'var(--text-0)', fontWeight: 600 }}>{(zoom * 100).toFixed(0)}%</span>
          <span style={{ color: 'var(--text-4)' }}>·</span>
          <span style={{ color: 'var(--text-3)', fontSize: 12 }}>滚轮 / 拖动</span>
          {hasTransform && (
            <button onClick={resetView} style={{
              background: 'var(--gold-tint)', border: '1px solid var(--gold)',
              color: 'var(--gold)', cursor: 'pointer', fontSize: 12,
              padding: '3px 10px', borderRadius: 5, fontFamily: 'inherit',
              fontWeight: 500,
            }}>重置</button>
          )}
        </div>
      </div>

      {/* bottom strip — radial profile + legend */}
      <div className="strip-area">
        <div style={{
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          borderRadius: 12,
          padding: '12px 18px 8px',
          boxShadow: 'var(--shadow-sm)',
        }}>
          <div style={{
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            padding: '0 2px 6px', gap: 16, flexWrap: 'wrap',
          }}>
            <div style={{
              fontFamily: 'IBM Plex Mono', fontSize: 10.5, letterSpacing: '0.16em',
              color: 'var(--text-3)', textTransform: 'uppercase', fontWeight: 500,
            }}>径向浓度剖面  ·  C(r) / C_As</div>
            <div style={{ display: 'flex', gap: 16, fontSize: 11.5, fontFamily: 'IBM Plex Mono', flexWrap: 'wrap', alignItems: 'center' }}>
              <span style={{ color: 'var(--A)', fontWeight: 500 }}>●&nbsp;A 反应物</span>
              <span style={{ color: 'var(--B)', fontWeight: 500 }}>●&nbsp;B 中间产物</span>
              <span style={{ color: 'var(--C)', fontWeight: 500 }}>●&nbsp;C 副产物</span>
              <span style={{ color: 'var(--text-4)' }}>·</span>
              <span style={{ color: 'var(--text-3)', fontSize: 10.5 }}>球形多孔&nbsp;·&nbsp;等温&nbsp;·&nbsp;一阶串联&nbsp;·&nbsp;稳态</span>
            </div>
          </div>
          <RadialProfileResponsive snap={snap} />
        </div>
      </div>
    </div>
  );
}

// responsive wrapper that measures and re-renders RadialProfile
function RadialProfileResponsive({ snap }) {
  const ref = useRef(null);
  const [w, setW] = useState(660);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(() => {
      const r = ref.current.getBoundingClientRect();
      setW(Math.max(260, r.width));
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return (
    <div ref={ref} style={{ width: '100%' }}>
      <RadialProfile snap={snap} width={w} height={92} />
    </div>
  );
}

const SCENE_CAPTIONS = [
  {
    eyebrow: '为什么颗粒内部会改变结果',
    title: '剖开一颗催化剂',
    body: '反应物 <span class="sp-A">A</span> 从外表面扩散进入。<em>外层先反应、内层跟不上</em>——你看到的浓度梯度，就是反应工程一切问题的起点。',
  },
  {
    eyebrow: 'Thiele 模数告诉我们什么',
    title: '反应快  vs  扩散慢',
    body: '<em>φ = R √(k/D_eff)</em> 衡量"反应速度对扩散速度"。φ 增大 → 浓度曲线变陡 → 中心 A 浓度趋近 0。',
  },
  {
    eyebrow: '有效因子的崩塌',
    title: '内部催化剂被浪费了',
    body: 'η 是颗粒"实际反应速率 / 理想反应速率"。<em>η &lt; 1</em> 意味着内部催化剂没被充分利用——颗粒越大，浪费越多。',
  },
  {
    eyebrow: '选择性跷跷板',
    title: '<span class="sp-B">B</span> 在某个半径处达到峰值',
    body: '内扩散弱时，B 在颗粒内停留时间长，被进一步消耗。<em>转化率高时选择性反而下降</em>——这正是工程上的两难。',
  },
  {
    eyebrow: '工程决策',
    title: '在跷跷板上找平衡',
    body: '调整颗粒半径、温度、扩散性，让 <em>φ ≈ 0.4–1.5</em>。这里既保留可观转化率，又留住目标产物 <span class="sp-B">B</span>。',
  },
];

Object.assign(window, { CenterStage });
