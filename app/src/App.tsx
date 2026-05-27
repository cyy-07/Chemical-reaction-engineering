import { useMemo } from 'react';
import { useSimulationStore } from '@/state/simulation';
import { solveSphere, regimeOf } from '@/physics/core';

/**
 * Phase 0 scaffolding shell — validates that the Vite/TS/Tailwind toolchain
 * runs end-to-end and that the migrated physics module produces sensible
 * numbers. Real layout (5 scenes, SphereViz, ParamFlow, AITutor) lands in
 * Phase 1+. Until then this screen is the canary.
 */
export default function App() {
  const { params, setParam, resetParams } = useSimulationStore();
  const sol = useMemo(() => solveSphere(params), [params]);
  const regime = regimeOf(sol.phi);

  return (
    <div className="min-h-screen flex flex-col">
      <header className="px-8 py-5 border-b border-[var(--ink-edge)]">
        <div className="text-[11px] tracking-[0.2em] uppercase text-[var(--ink-muted)]">
          反应工程课模 · 2026
        </div>
        <h1 className="font-display text-2xl font-medium mt-1">
          反应-扩散耦合 与 选择性跷跷板
        </h1>
        <div className="text-sm text-[var(--ink-muted)] mt-1">
          Phase 0 — 基础设施搭建（数值迁移自 math.js · 等待 Phase 1 接入完整 UI）
        </div>
      </header>

      <main className="flex-1 grid grid-cols-[320px_1fr_320px] gap-6 p-6">
        <section className="panel p-5">
          <div className="font-display text-sm mb-4 text-[var(--ink-muted)]">
            参数控制（临时面板）
          </div>
          <div className="space-y-4">
            <SliderRow label="颗粒半径 R" unit="mm" min={0.05} max={5} step={0.05}
              value={params.R} onChange={(v) => setParam('R', v)} />
            <SliderRow label="有效扩散 Deff" unit="×10⁻⁹ m²/s" min={0.1} max={20} step={0.1}
              value={params.Deff} onChange={(v) => setParam('Deff', v)} />
            <SliderRow label="k₁" unit="1/s" min={0.05} max={5} step={0.05}
              value={params.k1} onChange={(v) => setParam('k1', v)} />
            <SliderRow label="k₂" unit="1/s" min={0.02} max={3} step={0.02}
              value={params.k2} onChange={(v) => setParam('k2', v)} />
            <SliderRow label="温度 T" unit="°C" min={100} max={500} step={5}
              value={params.T} onChange={(v) => setParam('T', v)} />
          </div>
          <button
            onClick={resetParams}
            className="mt-5 w-full px-3 py-2 rounded-md panel-2 text-sm hover:border-[var(--ink-dim)] transition-colors"
          >
            重置默认参数
          </button>
        </section>

        <section className="panel p-6 flex items-center justify-center">
          <div className="text-center">
            <div
              className="mx-auto rounded-full"
              style={{
                width: 280,
                height: 280,
                background: `radial-gradient(circle, var(--species-a) 0%, color-mix(in oklch, var(--species-b), transparent 40%) 55%, transparent 100%)`,
                boxShadow: '0 0 80px color-mix(in oklch, var(--species-b), transparent 70%)',
                transition: 'all var(--dur-slow) var(--ease-science)',
                transform: `scale(${0.6 + Math.min(params.R / 5, 1) * 0.8})`,
              }}
            />
            <div className="text-xs text-[var(--ink-muted)] mt-4 font-mono">
              SphereViz placeholder — Phase 1 接入完整 SVG 浓度场
            </div>
          </div>
        </section>

        <section className="panel p-5">
          <div className="font-display text-sm mb-4 text-[var(--ink-muted)]">
            实时指标
          </div>
          <Metric label="Thiele 模数 φ" value={sol.phi.toFixed(3)} hint="R·√(k₁/D)" />
          <Metric label="有效因子 η" value={sol.eta.toFixed(3)} hint="解析球形" />
          <Metric label="转化率 X_A" value={sol.X_local.toFixed(3)} />
          <Metric label="选择性 S_B" value={sol.S_B_local.toFixed(3)} />
          <Metric label="收率 Y_B" value={sol.Y_B_local.toFixed(3)} />
          <div
            className="mt-5 panel-2 p-3"
            style={{ borderLeft: `3px solid var(--species-${regime.tone.toLowerCase()})` }}
          >
            <div className="text-[11px] uppercase tracking-widest text-[var(--ink-muted)]">
              当前状态
            </div>
            <div className="font-display text-base mt-1">{regime.label}</div>
            <div className="text-xs text-[var(--ink-muted)] leading-relaxed mt-2">
              {regime.body}
            </div>
          </div>
        </section>
      </main>

      <footer className="px-8 py-3 border-t border-[var(--ink-edge)] text-xs text-[var(--ink-muted)] font-mono flex justify-between">
        <span>physics/core.ts · N=80 · 数值与 legacy math.js 对照中</span>
        <span>陈祎洋 · 段学志课题组指导 · 华东理工大学</span>
      </footer>
    </div>
  );
}

function SliderRow({
  label, unit, min, max, step, value, onChange,
}: {
  label: string; unit: string; min: number; max: number; step: number;
  value: number; onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex justify-between items-baseline mb-1.5">
        <span className="text-sm">{label}</span>
        <span className="font-mono text-xs text-[var(--ink-muted)]">
          {value.toFixed(2)} <span className="opacity-60">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="w-full accent-[var(--species-b)]"
      />
    </label>
  );
}

function Metric({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex justify-between items-baseline py-2 border-b border-[var(--ink-edge)] last:border-b-0">
      <div>
        <div className="text-sm">{label}</div>
        {hint && (
          <div className="text-[10px] font-mono text-[var(--ink-muted)] mt-0.5">{hint}</div>
        )}
      </div>
      <div className="font-mono text-base">{value}</div>
    </div>
  );
}
