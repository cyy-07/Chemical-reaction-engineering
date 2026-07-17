/* ============================================================
   charts.jsx — 底部三联图
   1) η(φ) 曲线，叠加当前工作点
   2) Y_B(t) / X_A(t) 时间演化
   3) 不同粒径 R 下 S_B / Y_B 对比 + 推荐区间
   ============================================================ */

const { useMemo } = React;

// ---------- small helpers ----------
function svgAxes({ pad, W, H, xTicks, yTicks, xLabel, yLabel, xFmt = String, yFmt = String, xLog = false }) {
  return (
    <g>
      {/* y gridlines */}
      {yTicks.map((t, i) => {
        const y = pad.t + (1 - t.f) * H;
        return (
          <g key={'y' + i}>
            <line x1={pad.l} x2={pad.l + W} y1={y} y2={y}
              stroke="rgba(28,32,48,0.06)" strokeDasharray="2 3" />
            <text x={pad.l - 6} y={y + 3} textAnchor="end"
              fontFamily="IBM Plex Mono" fontSize="9.5"
              fill="rgba(28,32,48,0.55)">{yFmt(t.v)}</text>
          </g>
        );
      })}
      {/* x ticks */}
      {xTicks.map((t, i) => {
        const x = pad.l + t.f * W;
        return (
          <g key={'x' + i}>
            <line x1={x} x2={x} y1={pad.t + H} y2={pad.t + H + 4}
              stroke="rgba(28,32,48,0.3)" />
            <text x={x} y={pad.t + H + 15} textAnchor="middle"
              fontFamily="IBM Plex Mono" fontSize="9.5"
              fill="rgba(28,32,48,0.55)">{xFmt(t.v)}</text>
          </g>
        );
      })}
      {/* axes */}
      <line x1={pad.l} x2={pad.l + W} y1={pad.t + H} y2={pad.t + H}
        stroke="rgba(28,32,48,0.3)" />
      <line x1={pad.l} x2={pad.l} y1={pad.t} y2={pad.t + H}
        stroke="rgba(28,32,48,0.3)" />
      {/* axis labels */}
      <text x={pad.l + W / 2} y={pad.t + H + 30} textAnchor="middle"
        fontFamily="IBM Plex Mono" fontSize="10.5"
        letterSpacing="0.06em" fill="rgba(28,32,48,0.6)">{xLabel}</text>
      <text x={pad.l - 30} y={pad.t + H / 2} textAnchor="middle"
        fontFamily="IBM Plex Mono" fontSize="10.5"
        transform={`rotate(-90 ${pad.l - 30} ${pad.t + H / 2})`}
        fill="rgba(28,32,48,0.6)">{yLabel}</text>
    </g>
  );
}

// ============================================================
// CHART 1: η(φ) curve, log-x
// ============================================================
function EtaPhiChart({ snap, width, height }) {
  const pad = { l: 44, r: 18, t: 10, b: 38 };
  const W = width - pad.l - pad.r;
  const H = height - pad.t - pad.b;

  // log10 phi from 0.1 -> 30
  const phiMin = 0.1, phiMax = 30;
  const xOf = (phi) => (Math.log10(phi) - Math.log10(phiMin)) /
                      (Math.log10(phiMax) - Math.log10(phiMin));

  const curve = useMemo(() => {
    const pts = [];
    const N = 120;
    for (let i = 0; i < N; i++) {
      const phi = phiMin * Math.pow(phiMax / phiMin, i / (N - 1));
      const eta = window.RxnMath.etaOfPhi(phi);
      pts.push({ phi, eta });
    }
    return pts;
  }, []);

  const path = curve.map((p, i) => {
    const x = pad.l + xOf(p.phi) * W;
    const y = pad.t + (1 - p.eta) * H;
    return (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
  }).join(' ');

  // shade regimes
  const phiKin = 0.4, phiDiff = 3;
  const xKin = pad.l + xOf(phiKin) * W;
  const xDiff = pad.l + xOf(phiDiff) * W;

  const cx = pad.l + xOf(Math.max(phiMin, Math.min(phiMax, snap.phi))) * W;
  const cy = pad.t + (1 - snap.eta) * H;

  const xTicks = [0.1, 0.3, 1, 3, 10, 30].map(v => ({
    v, f: xOf(v),
  })).filter(t => t.f >= 0 && t.f <= 1);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(v => ({ v, f: v }));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg">
      {/* regime shading */}
      <rect x={pad.l} y={pad.t} width={xKin - pad.l} height={H}
        fill="oklch(0.55 0.16 245 / 0.07)" />
      <rect x={xKin} y={pad.t} width={xDiff - xKin} height={H}
        fill="oklch(0.58 0.15 80 / 0.07)" />
      <rect x={xDiff} y={pad.t} width={(pad.l + W) - xDiff} height={H}
        fill="oklch(0.62 0.17 45 / 0.07)" />

      {svgAxes({ pad, W, H, xTicks, yTicks,
        xLabel: 'φ  (Thiele modulus)', yLabel: 'η  (effectiveness)',
        xFmt: (v) => v < 1 ? v.toString() : v.toFixed(0),
        yFmt: (v) => v.toFixed(2),
      })}

      {/* curve */}
      <path d={path} fill="none" stroke="oklch(0.58 0.15 80)" strokeWidth="1.6" />
      {/* fill under */}
      <path d={path + ` L${pad.l + W} ${pad.t + H} L${pad.l} ${pad.t + H} Z`}
        fill="oklch(0.58 0.15 80 / 0.10)" />

      {/* current point */}
      <line x1={cx} x2={cx} y1={pad.t} y2={pad.t + H}
        stroke="oklch(0.58 0.15 80 / 0.5)" strokeDasharray="3 4" />
      <line x1={pad.l} x2={cx} y1={cy} y2={cy}
        stroke="oklch(0.58 0.15 80 / 0.5)" strokeDasharray="3 4" />
      <circle cx={cx} cy={cy} r="9" fill="oklch(0.58 0.15 80 / 0.25)" />
      <circle cx={cx} cy={cy} r="4" fill="oklch(0.58 0.15 80)" />

      {/* regime labels */}
      <text x={pad.l + 6} y={pad.t + 14} fontFamily="IBM Plex Mono" fontSize="9"
        fill="oklch(0.55 0.16 245)" letterSpacing="0.08em">动力学区</text>
      <text x={xKin + 6} y={pad.t + 14} fontFamily="IBM Plex Mono" fontSize="9"
        fill="oklch(0.58 0.15 80)" letterSpacing="0.08em">过渡区</text>
      <text x={xDiff + 6} y={pad.t + 14} fontFamily="IBM Plex Mono" fontSize="9"
        fill="oklch(0.62 0.17 45)" letterSpacing="0.08em">内扩散控制</text>

      {/* current readout */}
      <text x={cx + 10} y={cy - 8} fontFamily="IBM Plex Mono" fontSize="10.5"
        fill="oklch(0.58 0.15 80)">
        φ = {snap.phi.toFixed(2)}  η = {snap.eta.toFixed(3)}
      </text>
    </svg>
  );
}

// ============================================================
// CHART 2: Y_B(t), X_A(t), S_B(t) batch trajectory
// ============================================================
function BatchChart({ traj, snap, width, height }) {
  const pad = { l: 44, r: 18, t: 10, b: 38 };
  const W = width - pad.l - pad.r;
  const H = height - pad.t - pad.b;

  const tMax = traj.t[traj.t.length - 1];
  const xOf = (t) => (t / tMax);
  const yOf = (v) => (1 - v);

  const mkPath = (arr) => arr.map((v, i) => {
    const x = pad.l + xOf(traj.t[i]) * W;
    const y = pad.t + yOf(v) * H;
    return (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
  }).join(' ');

  const xTicks = [0, 0.25, 0.5, 0.75, 1].map(f => ({ v: f * tMax, f }));
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(v => ({ v, f: v }));

  // find peak of YB
  let peakIdx = 0, peakVal = 0;
  traj.YB.forEach((v, i) => { if (v > peakVal) { peakVal = v; peakIdx = i; } });
  const peakX = pad.l + xOf(traj.t[peakIdx]) * W;
  const peakY = pad.t + yOf(peakVal) * H;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg">
      {svgAxes({ pad, W, H, xTicks, yTicks,
        xLabel: 't  (秒, 教学时间尺度)', yLabel: '分数',
        xFmt: (v) => v.toFixed(0),
        yFmt: (v) => v.toFixed(2),
      })}

      <path d={mkPath(traj.X)} fill="none"
        stroke="oklch(0.55 0.16 245)" strokeWidth="1.6" strokeDasharray="4 3" />
      <path d={mkPath(traj.YB)} fill="none"
        stroke="oklch(0.58 0.13 180)" strokeWidth="2" />
      <path d={mkPath(traj.SB)} fill="none"
        stroke="oklch(0.62 0.17 45)" strokeWidth="1.6" strokeDasharray="2 3" />

      {/* peak marker for YB */}
      <circle cx={peakX} cy={peakY} r="9" fill="oklch(0.58 0.13 180 / 0.22)" />
      <circle cx={peakX} cy={peakY} r="3.5" fill="oklch(0.58 0.13 180)" />
      <text x={peakX + 10} y={peakY - 6} fontFamily="IBM Plex Mono" fontSize="10"
        fill="oklch(0.58 0.13 180)">峰值 Y_B = {peakVal.toFixed(3)}</text>

      {/* legend */}
      <g transform={`translate(${pad.l + 8}, ${pad.t + 8})`}>
        <g>
          <line x1="0" y1="3" x2="14" y2="3" stroke="oklch(0.55 0.16 245)"
            strokeWidth="1.6" strokeDasharray="4 3" />
          <text x="20" y="6" fontFamily="IBM Plex Mono" fontSize="10"
            fill="rgba(28,32,48,0.78)">X_A  转化率</text>
        </g>
        <g transform="translate(0, 14)">
          <line x1="0" y1="3" x2="14" y2="3" stroke="oklch(0.58 0.13 180)"
            strokeWidth="2" />
          <text x="20" y="6" fontFamily="IBM Plex Mono" fontSize="10"
            fill="rgba(28,32,48,0.78)">Y_B  B 收率</text>
        </g>
        <g transform="translate(0, 28)">
          <line x1="0" y1="3" x2="14" y2="3" stroke="oklch(0.62 0.17 45)"
            strokeWidth="1.6" strokeDasharray="2 3" />
          <text x="20" y="6" fontFamily="IBM Plex Mono" fontSize="10"
            fill="rgba(28,32,48,0.78)">S_B  选择性</text>
        </g>
      </g>
    </svg>
  );
}

// ============================================================
// CHART 3: 粒径扫描 — S_B(R), Y_B(R) + 推荐工作区
// ============================================================
function RadiusSweepChart({ sweep, currentR, width, height }) {
  const pad = { l: 44, r: 18, t: 10, b: 38 };
  const W = width - pad.l - pad.r;
  const H = height - pad.t - pad.b;

  const Rmin = sweep[0].R, Rmax = sweep[sweep.length - 1].R;
  // log scale
  const xOf = (R) => (Math.log10(R) - Math.log10(Rmin)) /
                    (Math.log10(Rmax) - Math.log10(Rmin));

  const mkPath = (key) => sweep.map((p, i) => {
    const x = pad.l + xOf(p.R) * W;
    const y = pad.t + (1 - p[key]) * H;
    return (i === 0 ? 'M' : 'L') + x.toFixed(1) + ' ' + y.toFixed(1);
  }).join(' ');

  // find "best" R = max Y_B
  let bestIdx = 0, bestY = 0;
  sweep.forEach((p, i) => { if (p.Y_B > bestY) { bestY = p.Y_B; bestIdx = i; } });
  const bestR = sweep[bestIdx].R;
  // recommended band ±30% around best
  const bandLo = bestR / 1.6, bandHi = bestR * 1.6;
  const bx0 = pad.l + xOf(Math.max(Rmin, bandLo)) * W;
  const bx1 = pad.l + xOf(Math.min(Rmax, bandHi)) * W;

  const cx = pad.l + xOf(Math.max(Rmin, Math.min(Rmax, currentR))) * W;

  const xTicks = [0.05, 0.1, 0.3, 1, 3, 5].map(v => ({ v, f: xOf(v) }))
    .filter(t => t.f >= 0 && t.f <= 1);
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(v => ({ v, f: v }));

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg">
      {/* recommended band */}
      <rect x={bx0} y={pad.t} width={bx1 - bx0} height={H}
        fill="oklch(0.58 0.15 80 / 0.13)" />
      <line x1={bx0} x2={bx0} y1={pad.t} y2={pad.t + H}
        stroke="oklch(0.58 0.15 80 / 0.45)" strokeDasharray="2 3" />
      <line x1={bx1} x2={bx1} y1={pad.t} y2={pad.t + H}
        stroke="oklch(0.58 0.15 80 / 0.45)" strokeDasharray="2 3" />
      <text x={(bx0 + bx1) / 2} y={pad.t + 14} textAnchor="middle"
        fontFamily="IBM Plex Mono" fontSize="9"
        fill="oklch(0.58 0.15 80)" letterSpacing="0.06em">推荐区间</text>

      {svgAxes({ pad, W, H, xTicks, yTicks,
        xLabel: 'R  (mm)  颗粒半径', yLabel: '分数',
        xFmt: (v) => v < 1 ? v.toFixed(2).replace(/0+$/, '').replace(/\.$/, '') : v.toFixed(0),
        yFmt: (v) => v.toFixed(2),
      })}

      <path d={mkPath('S_B')} fill="none"
        stroke="oklch(0.62 0.17 45)" strokeWidth="1.6" />
      <path d={mkPath('X_A')} fill="none"
        stroke="oklch(0.55 0.16 245)" strokeWidth="1.6" strokeDasharray="4 3" />
      <path d={mkPath('Y_B')} fill="none"
        stroke="oklch(0.58 0.13 180)" strokeWidth="2" />

      {/* current R marker */}
      <line x1={cx} x2={cx} y1={pad.t} y2={pad.t + H}
        stroke="rgba(28,32,48,0.5)" strokeDasharray="3 4" />
      <circle cx={cx} cy={pad.t + H} r="4" fill="rgba(28,32,48,0.85)" />

      {/* legend */}
      <g transform={`translate(${pad.l + 8}, ${pad.t + 8})`}>
        <g>
          <line x1="0" y1="3" x2="14" y2="3" stroke="oklch(0.58 0.13 180)" strokeWidth="2" />
          <text x="20" y="6" fontFamily="IBM Plex Mono" fontSize="10"
            fill="rgba(28,32,48,0.78)">Y_B</text>
        </g>
        <g transform="translate(0, 14)">
          <line x1="0" y1="3" x2="14" y2="3" stroke="oklch(0.62 0.17 45)" strokeWidth="1.6" />
          <text x="20" y="6" fontFamily="IBM Plex Mono" fontSize="10"
            fill="rgba(28,32,48,0.78)">S_B</text>
        </g>
        <g transform="translate(0, 28)">
          <line x1="0" y1="3" x2="14" y2="3" stroke="oklch(0.55 0.16 245)"
            strokeWidth="1.6" strokeDasharray="4 3" />
          <text x="20" y="6" fontFamily="IBM Plex Mono" fontSize="10"
            fill="rgba(28,32,48,0.78)">X_A</text>
        </g>
      </g>
    </svg>
  );
}

// ============================================================
// Wrapper that renders all three charts side by side
// ============================================================
function ChartsRow({ snap, traj, sweep, currentR }) {
  const Card = ({ title, sub, children }) => {
    const wrapRef = React.useRef(null);
    const [size, setSize] = React.useState({ w: 360, h: 170 });
    React.useEffect(() => {
      function onR() {
        if (!wrapRef.current) return;
        const r = wrapRef.current.getBoundingClientRect();
        setSize({ w: r.width, h: r.height });
      }
      onR();
      const ro = new ResizeObserver(onR);
      ro.observe(wrapRef.current);
      return () => ro.disconnect();
    }, []);
    return (
      <div className="chart-panel">
        <div className="chart-head">
          <div className="chart-title">{title}</div>
          <div className="chart-sub">{sub}</div>
        </div>
        <div className="chart-body" ref={wrapRef}>
          {React.cloneElement(children, { width: size.w, height: size.h })}
        </div>
      </div>
    );
  };

  return (
    <div className="bottom">
      <Card title="η (φ)" sub="有效因子 vs Thiele 模数 · 球形 · 一阶">
        <EtaPhiChart snap={snap} />
      </Card>
      <Card title="X_A · Y_B · S_B (t)" sub="批式反应时间演化">
        <BatchChart traj={traj} snap={snap} />
      </Card>
      <Card title="收率 vs 颗粒尺寸" sub="粒径扫描 · 推荐工作区间">
        <RadiusSweepChart sweep={sweep} currentR={currentR} />
      </Card>
    </div>
  );
}

Object.assign(window, { ChartsRow });
