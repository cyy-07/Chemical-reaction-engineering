/* ============================================================
   app.jsx — 主应用
   ============================================================ */

const { useState, useMemo, useEffect, useRef, useCallback } = React;

// styled sub helper
const sub = (s) => <sub style={{ fontSize: '0.65em', fontWeight: 'inherit' }}>{s}</sub>;

const DEFAULTS = {
  R: 1.0,        // mm
  Deff: 5.0,     // ×10⁻⁹ m²/s
  T: 250,        // °C
  k1: 0.008,     // 1/s (at T_ref)
  k2: 0.003,     // 1/s
  CA0: 1.0,
};

const PRESETS = [
  { name: '小颗粒 · 动力学控制', set: { R: 0.2, Deff: 8, T: 220, k1: 0.008, k2: 0.003 } },
  { name: '过渡区 · 最佳选择性', set: { R: 1.0, Deff: 5, T: 250, k1: 0.010, k2: 0.004 } },
  { name: '大颗粒 · 内扩散控制', set: { R: 3.5, Deff: 2, T: 320, k1: 0.020, k2: 0.008 } },
  { name: '高温 · B 易被消耗', set: { R: 1.0, Deff: 5, T: 320, k1: 0.015, k2: 0.015 } },
];

// 5-scene tour params (auto-play)
const TOUR = [
  { scene: 0, params: { ...DEFAULTS, R: 0.25, Deff: 8, T: 220, k1: 0.008, k2: 0.003 } },
  { scene: 1, params: { ...DEFAULTS, R: 1.3, Deff: 4, T: 260, k1: 0.012, k2: 0.005 } },
  { scene: 2, params: { ...DEFAULTS, R: 3.0, Deff: 2, T: 300, k1: 0.018, k2: 0.007 } },
  { scene: 3, params: { ...DEFAULTS, R: 1.5, Deff: 4, T: 270, k1: 0.014, k2: 0.010 } },
  { scene: 4, params: { ...DEFAULTS, R: 1.0, Deff: 5, T: 250, k1: 0.010, k2: 0.004 } },
];

// ============================================================
function Slider({ label, sym, value, onChange, min, max, step, unit, hint, fmt }) {
  return (
    <div className="ctrl">
      <div className="ctrl-row">
        <div className="ctrl-label">
          <span className="ctrl-sym">{sym}</span>
          <span>{label}</span>
        </div>
        <div className="ctrl-val">
          {fmt ? fmt(value) : value.toFixed(2)}
          {unit && <span className="ctrl-unit"> {unit}</span>}
        </div>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))} />
      {hint && <div className="ctrl-hint">{hint}</div>}
    </div>
  );
}

// ============================================================
function App() {
  const [params, setParams] = useState(DEFAULTS);
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [tour, setTour] = useState(false);
  const [calcOpen, setCalcOpen] = useState(false);
  const [activeKey, setActiveKey] = useState(null);
  const activeTimerRef = useRef(null);
  const tourRef = useRef(null);

  const upd = (k) => (v) => {
    setParams(p => ({ ...p, [k]: v }));
    setActiveKey(k);
    clearTimeout(activeTimerRef.current);
    activeTimerRef.current = setTimeout(() => setActiveKey(null), 1200);
  };

  // compute snapshot, trajectory, sweep
  const snap = useMemo(() => window.RxnMath.solveSphere(params), [params]);
  const traj = useMemo(() => window.RxnMath.batchTrajectory(params, 60, 120), [params]);
  const sweep = useMemo(() => window.RxnMath.radiusSweep(params, 0.05, 5.0, 30), [params]);

  // Auto tour
  useEffect(() => {
    if (!tour) {
      clearTimeout(tourRef.current);
      return;
    }
    let i = 0;
    function step() {
      const t = TOUR[i];
      // smooth-ish param transition
      animateTo(setParams, params, t.params, 1200);
      setScene(t.scene);
      i = (i + 1) % TOUR.length;
      tourRef.current = setTimeout(step, 9000);
    }
    step();
    return () => clearTimeout(tourRef.current);
    // eslint-disable-next-line
  }, [tour]);

  function animateTo(setter, from, to, ms) {
    const start = performance.now();
    const keys = Object.keys(to);
    function tick(now) {
      const t = Math.min(1, (now - start) / ms);
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; // easeInOutQuad
      const cur = { ...from };
      keys.forEach(k => { cur[k] = from[k] + (to[k] - from[k]) * e; });
      setter(p => ({ ...p, ...cur }));
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  const reset = () => setParams(DEFAULTS);
  const applyPreset = (set) => animateTo(setParams, params, { ...params, ...set }, 800);

  return (
    <div className="app">
      {/* ============ TOP BAR ============ */}
      <div className="topbar">
        <div className="brand">
          <div className="brand-mark"></div>
          <div>
            <div className="brand-title">反应-扩散耦合 · 选择性跷跷板</div>
            <div className="brand-sub">非均相催化教学可视化  ·  Thiele · η · S_B</div>
          </div>
        </div>

        <div className="stage-track">
          {['剖面 / 浓度场', 'Thiele 模数', '有效因子', '选择性跷跷板', '工程结论'].map((s, i) => (
            <div key={i}
              className={'stage-pill' + (scene === i ? ' active' : '')}
              onClick={() => setScene(i)}>{i + 1}. {s}</div>
          ))}
        </div>

        <div className="mode-toggle">
          <button className="mode-btn" onClick={() => setCalcOpen(true)}
            style={{ background: 'var(--gold-tint)', borderColor: 'var(--gold)', color: 'var(--gold)' }}>
            <span style={{ fontFamily: 'IBM Plex Mono', fontWeight: 600 }}>fx</span>
            完整推导
          </button>
          <button className={'mode-btn' + (tour ? ' playing' : ' primary')}
            onClick={() => setTour(t => !t)}>
            <span className="icon-dot"></span>
            {tour ? '播放中 · 教学模式' : '教学演示模式'}
          </button>
          <button className="mode-btn" onClick={reset}>恢复默认</button>
        </div>
      </div>

      {/* ============ MAIN ============ */}
      <div className="main">
        {/* LEFT */}
        <div className="panel">
          <div className="panel-title">控制参数</div>
          <div className="controls">
            <window.ParamFlow params={params} snap={snap} activeKey={activeKey} />

            <Slider label="颗粒半径" sym="R" value={params.R} onChange={upd('R')}
              min={0.05} max={5} step={0.01} unit="mm"
              hint="增大 R 会显著放大内扩散阻力" />
            <Slider label="有效扩散系数" sym="D_eff" value={params.Deff} onChange={upd('Deff')}
              min={0.5} max={30} step={0.1} unit="×10⁻⁹ m²/s"
              hint="孔结构、温度、分子大小决定 D_eff" />
            <Slider label="温度" sym="T" value={params.T} onChange={upd('T')}
              min={150} max={400} step={1} unit="°C"
              fmt={(v) => v.toFixed(0)}
              hint="按 Arrhenius 影响 k₁, k₂（Ea 不同）" />

            <div className="divider"></div>

            <Slider label="反应速率常数 1" sym="k₁" value={params.k1} onChange={upd('k1')}
              min={0.001} max={0.1} step={0.0005} unit="1/s"
              fmt={(v) => v.toFixed(3)}
              hint="A → B 的本征速率常数（T_ref = 500 K）" />
            <Slider label="反应速率常数 2" sym="k₂" value={params.k2} onChange={upd('k2')}
              min={0.0005} max={0.05} step={0.0005} unit="1/s"
              fmt={(v) => v.toFixed(3)}
              hint="B → C；k₂ 越大，B 越易被进一步消耗" />
            <Slider label="外部浓度" sym="C_A0" value={params.CA0} onChange={upd('CA0')}
              min={0.1} max={2} step={0.01} unit="（相对值）"
              hint="表面 A 浓度，归一化后影响绝对收率" />

            <div className="divider"></div>

            <div className="panel-title" style={{ padding: '0 0 6px' }}>预设场景</div>
            <div className="presets">
              {PRESETS.map(p => (
                <div key={p.name} className="preset" onClick={() => applyPreset(p.set)}>
                  <span className="preset-name">{p.name}</span>
                  <span className="preset-phi">→ load</span>
                </div>
              ))}
            </div>

            <div className="btn-row" style={{ marginTop: 6 }}>
              <button className="btn" onClick={() => setPlaying(p => !p)}>
                {playing ? '⏸ 暂停粒子' : '▶ 恢复粒子'}
              </button>
              <button className="btn btn-ghost" onClick={reset}>重置</button>
            </div>
          </div>
        </div>

        {/* CENTER */}
        <window.CenterStage snap={snap} params={params} playing={playing} scene={scene} />

        {/* RIGHT */}
        <div className="panel">
          <window.AITutor snap={snap} params={params} scene={scene} />
        </div>
      </div>

      {/* ============ BOTTOM CHARTS ============ */}
      <window.ChartsRow snap={snap} traj={traj} sweep={sweep} currentR={params.R} />

      {/* ============ FULL DERIVATION MODAL ============ */}
      <window.CalcPanel open={calcOpen} onClose={() => setCalcOpen(false)} params={params} snap={snap} />
    </div>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);
