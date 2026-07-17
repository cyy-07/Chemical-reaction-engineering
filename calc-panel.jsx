/* ============================================================
   calc-panel.jsx — 完整推导面板 (全屏 modal, 多 tab)
   ============================================================ */

const { useState: _useS, useEffect: _useEff, useRef: _useRef } = React;

// === Tiny KaTeX wrapper =============================================
function TeX({ math, display = false, className = '' }) {
  const ref = _useRef(null);
  _useEff(() => {
    if (!ref.current || !window.katex) return;
    try {
      window.katex.render(math, ref.current, {
        displayMode: display,
        throwOnError: false,
        output: 'html',
      });
    } catch (e) {
      ref.current.textContent = math;
    }
  }, [math, display]);
  return <span ref={ref} className={'tex ' + className}
    style={display ? { display: 'block', textAlign: 'center', margin: '8px 0' } : {}} />;
}

// === temperature factor (mirror of math.js) =========================
function tempFactor(T_C, Ea_kJ) {
  const R = 8.314e-3;
  const T = T_C + 273.15;
  const T0 = 500;
  return Math.exp(-(Ea_kJ / R) * (1 / T - 1 / T0));
}

// === Step component =================================================
function Step({ n, title, children }) {
  return (
    <section className="calc-step">
      <div className="calc-step-head">
        <span className="calc-step-n">{n}</span>
        <h3 className="calc-step-title">{title}</h3>
      </div>
      <div className="calc-step-body">{children}</div>
    </section>
  );
}

// === Tab navigation cards (bottom-of-tab cross-links) ===============
function TabNav({ setTab, current }) {
  const NEXT = {
    theory:  [{ id: 'charts',  eyebrow: '继续阅读 →', title: '图表如何画', desc: '4 张分析图的数据来源与阅读方法' },
              { id: 'methods', eyebrow: '深入实现 →', title: '数值方法',   desc: 'Thomas 算法、显式欧拉、SVG 渲染原理' }],
    charts:  [{ id: 'methods', eyebrow: '深入实现 →', title: '数值方法',   desc: '具体怎么算的:Thomas 算法、欧拉积分' },
              { id: 'theory',  eyebrow: '回到 ←',     title: '理论推导',   desc: '7 步从 Arrhenius 到 B 收率的完整推导' }],
    methods: [{ id: 'theory',  eyebrow: '回到 ←',     title: '理论推导',   desc: '从 PDE 到 Y_B 的 7 步教学推导' },
              { id: 'charts',  eyebrow: '回到 ←',     title: '图表如何画', desc: '4 张分析图各自的设计意图' }],
  };
  const cards = NEXT[current] || [];
  return (
    <div className="tab-nav">
      {cards.map(c => (
        <button key={c.id} className="tab-nav-card" onClick={() => setTab(c.id)}>
          <div className="tab-nav-card-eyebrow">{c.eyebrow}</div>
          <div className="tab-nav-card-title">
            {c.title} <span className="arr">→</span>
          </div>
          <div className="tab-nav-card-desc">{c.desc}</div>
        </button>
      ))}
    </div>
  );
}

// ============================================================
// TAB 1: Theory derivation (existing 7-step content)
// ============================================================
function TabTheory({ params, snap }) {
  const T_K = params.T + 273.15;
  const tf1 = tempFactor(params.T, 60);
  const tf2 = tempFactor(params.T, 75);
  const k1_eff = params.k1 * tf1;
  const k2_eff = params.k2 * tf2;
  const R_m = params.R * 1e-3;
  const D_m = params.Deff * 1e-9;
  const phi = snap.phi;
  const phi2 = phi * phi;
  const cothPhi = phi < 1e-3 ? 1 + 1 / phi : 1 / Math.tanh(phi);
  const eta = snap.eta;
  const regime = window.RxnMath.regimeOf(phi);
  const f2 = (x) => x.toFixed(2);
  const f3 = (x) => x.toFixed(3);

  let peakXi = 0, peakV = 0;
  for (let i = 0; i < snap.cB.length; i++) {
    if (snap.cB[i] > peakV) { peakV = snap.cB[i]; peakXi = i / (snap.cB.length - 1); }
  }

  return (
    <>
      <Step n={1} title="温度修正  ·  Arrhenius equation">
        <p>反应速率常数在工作温度下用 Arrhenius 关系修正:</p>
        <TeX display math="k_i(T) = k_i(T_\mathrm{ref}) \cdot \exp\left[-\frac{E_{a,i}}{R}\left(\frac{1}{T}-\frac{1}{T_\mathrm{ref}}\right)\right]" />
        <p>代入当前数值:</p>
        <TeX display math={
          `k_1^{\\mathrm{eff}} = ${f3(params.k1)} \\times \\exp\\!\\left[-\\frac{60}{8.314\\times10^{-3}}\\!\\left(\\frac{1}{${T_K.toFixed(1)}}-\\frac{1}{500}\\right)\\right] = \\mathbf{${f3(k1_eff)}}\\,\\mathrm{s}^{-1}`
        } />
        <TeX display math={
          `k_2^{\\mathrm{eff}} = ${f3(params.k2)} \\times ${tf2.toFixed(3)} = \\mathbf{${f3(k2_eff)}}\\,\\mathrm{s}^{-1}`
        } />
      </Step>

      <Step n={2} title="Thiele 模数  ·  反应/扩散竞争">
        <p>对一阶反应、球形颗粒,Thiele 模数定义为:</p>
        <TeX display math="\phi = R\sqrt{\dfrac{k_1^{\mathrm{eff}}}{D_{\mathrm{eff}}}}" />
        <p>注意 R 用米,D<sub>eff</sub> 用 m²/s。代入:</p>
        <TeX display math={
          `\\phi = ${R_m.toExponential(2)}\\sqrt{\\dfrac{${f3(k1_eff)}}{${D_m.toExponential(2)}}} = \\mathbf{${f2(phi)}}`
        } />
        <p className="calc-note">
          φ &lt; 0.4 → 动力学控制(η ≈ 1);0.4–3 → 过渡区;φ &gt; 3 → 内扩散控制(η → 3/φ)。<br />
          当前 φ = <em>{f2(phi)}</em>,属于 <em style={{ color: regime.key === 'kinetic' ? 'var(--A)' : regime.key === 'mixed' ? 'var(--gold)' : 'var(--C)' }}>{regime.label}</em>。
        </p>
      </Step>

      <Step n={3} title="径向浓度分布  ·  反应-扩散方程的解析解">
        <p>稳态下 A 在球坐标中的扩散-反应方程:</p>
        <TeX display math="\dfrac{1}{r^2}\dfrac{d}{dr}\!\left(r^2 D_\mathrm{eff}\dfrac{dC_A}{dr}\right) = k_1 C_A" />
        <p>无量纲化 <TeX math="\xi=r/R" />,代换 <TeX math="u=\xi\,C_A" /> 化为线性二阶 ODE:</p>
        <TeX display math="\dfrac{d^2 u}{d\xi^2} = \phi^2\, u" />
        <p>满足边界条件 <TeX math="u(0)=0" /> 和 <TeX math="u(1)=C_{A,s}" /> 的解为:</p>
        <TeX display math="\dfrac{C_A(\xi)}{C_{A,s}} = \dfrac{\sinh(\phi\xi)}{\xi\,\sinh\phi}" />
        <p>中心 (ξ→0) 浓度由洛必达取极限:</p>
        <TeX display math={
          `\\dfrac{C_A(0)}{C_{A,s}} = \\dfrac{\\phi}{\\sinh\\phi} = \\dfrac{${f2(phi)}}{${Math.sinh(phi).toFixed(3)}} = \\mathbf{${f3(snap.cA[0])}}`
        } />
        <p className="calc-note">中心浓度越小,内扩散越严重。当前内层 A 仅剩 <em>{(snap.cA[0]*100).toFixed(1)}%</em>。</p>
      </Step>

      <Step n={4} title="有效因子 η  ·  催化剂利用率">
        <p>有效因子定义为颗粒的实际反应速率与"假如内部浓度处处等于表面浓度"时的速率之比:</p>
        <TeX display math="\eta \equiv \dfrac{\overline{r}_{\mathrm{obs}}}{r(C_{A,s})} = \dfrac{1}{V}\int_V \dfrac{C_A}{C_{A,s}}\,dV" />
        <p>对球形一阶反应,代入解析解得到经典闭式:</p>
        <TeX display math="\eta = \dfrac{3}{\phi^2}\!\left(\phi\coth\phi - 1\right)" />
        <p>代入当前 φ:</p>
        <TeX display math={
          `\\eta = \\dfrac{3}{${phi2.toFixed(3)}}\\!\\left(${f2(phi)}\\times${cothPhi.toFixed(3)} - 1\\right) = \\mathbf{${f3(eta)}}`
        } />
        <p className="calc-note">η = <em>{f3(eta)}</em> 表示颗粒平均反应速率是无内扩散限制时的 <em>{(eta*100).toFixed(1)}%</em>。</p>
      </Step>

      <Step n={5} title="B 的浓度场  ·  数值求解">
        <p>B 满足耦合扩散-反应方程:</p>
        <TeX display math="D_\mathrm{eff}\nabla^2 C_B = -k_1 C_A + k_2 C_B" />
        <p>代换 <TeX math="v=\xi\,C_B" /> 后变成线性方程,但右端含 <TeX math="C_A(\xi)" /> 是非平凡的双曲函数。本系统采用 60 节点三对角差分(Thomas 算法)数值求解。</p>
        <p>B 在 <TeX math={`\\xi \\approx ${peakXi.toFixed(2)}`} /> 处达到峰值。体积平均:</p>
        <TeX display math={
          `\\langle C_A\\rangle = ${f3(snap.avgA)},\\quad \\langle C_B\\rangle = ${f3(snap.avgB)}`
        } />
      </Step>

      <Step n={6} title="性能指标  ·  转化率、选择性、收率">
        <p>转化率 = 1 − 颗粒内 A 的体积平均(归一化于表面):</p>
        <TeX display math={
          `X_A = 1 - \\dfrac{\\langle C_A\\rangle}{C_{A,s}} = 1 - ${f3(snap.avgA)} = \\mathbf{${(snap.X_local*100).toFixed(1)}\\%}`
        } />
        <p>选择性 = 净生成 B 速率 / 消耗 A 速率:</p>
        <TeX display math={
          `S_B = \\dfrac{\\int(k_1 C_A - k_2 C_B)\\,dV}{\\int k_1 C_A\\,dV} = \\mathbf{${(snap.S_B_local*100).toFixed(1)}\\%}`
        } />
        <p>收率:</p>
        <TeX display math={
          `Y_B = X_A \\cdot S_B = ${f3(snap.X_local)} \\times ${f3(snap.S_B_local)} = \\mathbf{${(snap.Y_B_local*100).toFixed(1)}\\%}`
        } />
      </Step>

      <Step n={7} title="工程含义  ·  结论">
        <p style={{ fontSize: '17px' }}>{regime.body}</p>
        <p>由 η = <em>{f3(eta)}</em>,内部催化剂利用率仅 <em>{(eta*100).toFixed(0)}%</em>。
          若要把 B 收率(Y<sub style={{fontSize:'0.7em'}}>B</sub> = <em>{(snap.Y_B_local*100).toFixed(1)}%</em>)推到更高,可:</p>
        <ul className="calc-recommend">
          <li>调小颗粒半径 <em>R</em>(直接降低 φ → 提升 η)</li>
          <li>提高 <em>D<sub style={{fontSize:'0.7em'}}>eff</sub></em>(选择孔径更大的载体)</li>
          <li>调温度让 k₂/k₁ 不过大(防止 B 进一步反应到 C)</li>
        </ul>
      </Step>
    </>
  );
}

// ============================================================
// TAB 2: Chart explanations
// ============================================================
function TabCharts({ params, snap }) {
  return (
    <>
      <Step n="①" title="η-φ 曲线图  ·  有效因子 vs Thiele 模数">
        <p><b>表达什么:</b> 颗粒"内部催化剂利用率"如何随"反应/扩散竞争强度"崩塌。这是反应工程教材里最经典的曲线之一,横坐标 φ 用对数轴 (0.1 → 30) 展开三个数量级。</p>
        <p><b>怎么画的:</b> 对每个 φ ∈ [0.1, 30] 取 120 个对数采样点,用闭式公式</p>
        <TeX display math="\eta(\phi) = \dfrac{3}{\phi^2}\!\left(\phi\coth\phi - 1\right)" />
        <p>把 (φ, η) 连成路径。背景的浅蓝/金/橙三色带分别对应动力学控制 / 过渡区 / 内扩散控制三个 regime,边界 φ=0.4 与 φ=3。</p>
        <p><b>怎么看:</b></p>
        <ul className="calc-recommend">
          <li>金点是当前工作点,十字虚线投射到坐标轴上读 (φ, η)。</li>
          <li>滑动 R 时金点会沿曲线移动 — R 增大 4 倍,φ 增大 4 倍,η 急剧下降。</li>
          <li>低 φ 平台 (η ≈ 1) 是教学上理想区间;高 φ 区域 η → 3/φ,催化剂大半被浪费。</li>
        </ul>
      </Step>

      <Step n="②" title="X-Y-S(t) 批式演化图  ·  转化率、收率、选择性随时间">
        <p><b>表达什么:</b> 假设整个反应器是"一个被搅匀的、不断被颗粒消耗的 A 池",在 60 秒教学时间尺度内,X<sub>A</sub>、Y<sub>B</sub>、S<sub>B</sub> 三者各自如何演化。</p>
        <p><b>怎么画的:</b> 用一阶常微分方程系统</p>
        <TeX display math="\dfrac{dC_A}{dt} = -\eta k_1^{\mathrm{eff}}\,C_A,\quad \dfrac{dC_B}{dt} = \eta k_1^{\mathrm{eff}}\,C_A - \eta'\, k_2^{\mathrm{eff}}\, C_B" />
        <p>用 120 步显式欧拉法在 60 秒内积分,初始条件 <TeX math="C_A(0)=1,\;C_B(0)=0" />。曲线上 Y<sub>B</sub> 的峰值用青色点标出,代表"在该停留时间下 B 收率最高"。</p>
        <p><b>怎么看:</b></p>
        <ul className="calc-recommend">
          <li>X<sub>A</sub>(蓝虚线)单调上升,最终趋向 1。</li>
          <li>Y<sub>B</sub>(青实线)先升后降 — 因为 B 一旦累积就会被 k₂ 继续消耗。<b>它的峰值就是工程上选反应器停留时间的依据</b>。</li>
          <li>S<sub>B</sub>(橙虚线)随转化率上升而下降 — 这就是"选择性跷跷板"的本质表现。</li>
        </ul>
      </Step>

      <Step n="③" title="粒径扫描图  ·  Y vs R 寻找最佳颗粒尺寸">
        <p><b>表达什么:</b> 当其他条件固定,只改变颗粒半径 R,系统的 X<sub>A</sub>, S<sub>B</sub>, Y<sub>B</sub> 如何变化,以及"哪个 R 能让 Y<sub>B</sub> 最高"。这是真正的工程决策图。</p>
        <p><b>怎么画的:</b> 在 R ∈ [0.05, 5] mm 的对数轴上取 30 个采样点,每点完整解一次球面反应-扩散问题,记录 (R, X<sub>A</sub>, S<sub>B</sub>, Y<sub>B</sub>)。Y<sub>B</sub> 的最大值用 ±1.6× 的金色带子标出推荐区间。</p>
        <p><b>怎么看:</b></p>
        <ul className="calc-recommend">
          <li>R 小 → 颗粒内浓度均匀 → S<sub>B</sub> 高、Y<sub>B</sub> 高,但 X<sub>A</sub> 因停留时间不足而较低。</li>
          <li>R 大 → 内扩散严重 → S<sub>B</sub> 急剧下降,Y<sub>B</sub> 也跟着塌。</li>
          <li>Y<sub>B</sub> 曲线常呈"先升后降"的鼓包形 — 中间的金色带就是工程上的<em>甜点尺寸</em>。</li>
          <li>白色竖线是当前 R 所在位置;拖动 R 滑块,白线会沿曲线滑动。</li>
        </ul>
      </Step>

      <Step n="④" title="径向浓度剖面  ·  C(r) / C_As">
        <p><b>表达什么:</b> 从颗粒中心 (r=0) 到外表面 (r=R) 沿径向的 A / B / C 浓度分布。<b>这是球面热图的"一维切片",最适合阅读梯度</b>。</p>
        <p><b>怎么画的:</b></p>
        <ul className="calc-recommend">
          <li>A 用解析解 <TeX math="\sinh(\phi\xi)/(\xi\sinh\phi)" />,密集采样后连线。</li>
          <li>B 用 60 节点三对角差分数值解。</li>
          <li>C 由质量守恒 <TeX math="C_C = 1 - C_A - C_B" /> 给出。</li>
        </ul>
        <p><b>怎么看:</b></p>
        <ul className="calc-recommend">
          <li>当 φ 小时(动力学控制),三条曲线接近水平 — 颗粒内浓度均匀。</li>
          <li>当 φ 大时,A 曲线从右上"瀑布式"跌到左下接近 0;B 在中间隆起(看出峰位),C 在中心区域饱和。</li>
          <li>B 曲线的<em>顶点位置</em>就是球面图上"B 峰位"标注所指的那个亮环。</li>
        </ul>
      </Step>
    </>
  );
}

// ============================================================
// TAB 3: Numerical methods
// ============================================================
function TabMethods({ params, snap }) {
  return (
    <>
      <Step n="A" title="为什么需要数值方法">
        <p>A 的扩散-反应方程在线性一阶动力学下有解析解(sinh/cosh),但 B 同时受 k₁C<sub>A</sub> 生成、k₂C<sub>B</sub> 消耗,源项不再是单一变量的函数 — 没有简洁闭式。所以本系统对 A 用解析,对 B 用数值差分。</p>
      </Step>

      <Step n="B" title="球坐标差分  ·  Thomas 三对角算法">
        <p>把无量纲径向 ξ ∈ [0, 1] 离散成 N=60 个节点(等间距 h=1/(N−1))。对 B 的二阶 ODE</p>
        <TeX display math="\dfrac{d^2 v}{d\xi^2} - \phi_2^2\, v = -\phi^2\,\xi\,C_A(\xi),\quad v = \xi\,C_B" />
        <p>用中心差分得到对每个内部节点 i 的方程:</p>
        <TeX display math="v_{i-1} - (2 + h^2\phi_2^2)\,v_i + v_{i+1} = -h^2\,\phi^2\,\xi_i\,C_{A,i}" />
        <p>边界 v(0)=0、v(1)=0(假设表面无 B 入流)给出第一行和最后一行。整体形成三对角线性系统</p>
        <TeX display math="\begin{pmatrix} 1 & & & \\ 1 & -2-h^2\phi_2^2 & 1 & \\ & \ddots & \ddots & \ddots \\ & & & 1 \end{pmatrix} \mathbf{v} = \mathbf{d}" />
        <p>用 <b>Thomas 算法</b>(LU 分解的特例)O(N) 解出。回代得 C<sub>B</sub>(ξ) = v(ξ)/ξ,中心点用 L'Hôpital 取极限。</p>
      </Step>

      <Step n="C" title="批式反应器演化  ·  显式欧拉">
        <p>底部「批式时间演化」图用最简单的显式欧拉法积分,在 60 秒教学时间尺度内取 120 步(dt=0.5 s):</p>
        <TeX display math="C_A^{n+1} = C_A^n + dt \cdot (-\eta\,k_1\,C_A^n)" />
        <TeX display math="C_B^{n+1} = C_B^n + dt \cdot (\eta\,k_1\,C_A^n - \eta'\,k_2\,C_B^n)" />
        <p>选择显式而非隐式,是因为 dt·k 远小于 1(稳定性条件满足),而代码可读性更好,适合教学展示。</p>
      </Step>

      <Step n="D" title="可视化  ·  从数据到 SVG">
        <p>中央球面图是<b>纯 SVG</b>(非 Canvas):</p>
        <ul className="calc-recommend">
          <li>把 C<sub>A</sub>、C<sub>B</sub>、C<sub>C</sub> 沿 ξ 采 24 个等距点。</li>
          <li>每个点的 RGB 由三种物质浓度对背景色做加权线性混合得到。</li>
          <li>把 24 个 (ξ, color) 作为 SVG &lt;radialGradient&gt; 的 stops 写入,浏览器自动光栅化。</li>
        </ul>
        <p>球面边缘的 3D 高光、外圈大气晕、底部投影,都用 SVG 内嵌的 radial gradients 实现。流线箭头用 <code>strokeDasharray</code> + CSS 关键帧动画实现"流动"效果,速度由 D<sub>eff</sub> 驱动。</p>
      </Step>

      <Step n="E" title="所有计算每帧重跑">
        <p>当你拖动任何滑块,React 状态更新后:</p>
        <ol className="calc-recommend">
          <li>useMemo 检测到 params 变化,重新调用 <code>solveSphere(params)</code>。</li>
          <li>解析解 + Thomas 算法在 &lt;1ms 内跑完。</li>
          <li>新的 snap 注入 SVG,radialGradient 的 stops 整列重写。</li>
          <li>所有图表、AI 助教面板、推导面板里的数字同步更新。</li>
        </ol>
        <p className="calc-note">总数学规模:60 节点 × 6 个滑块 → 每秒可重算 60 次以上,保证拖动手感丝滑。</p>
      </Step>
    </>
  );
}

// === MAIN PANEL =====================================================
function CalcPanel({ open, onClose, params, snap }) {
  const [tab, setTab] = _useS('theory');
  if (!open) return null;

  // Common sidebar numerics
  const T_K = params.T + 273.15;
  const regime = window.RxnMath.regimeOf(snap.phi);
  const f2 = (x) => x.toFixed(2);
  const f3 = (x) => x.toFixed(3);

  const TABS = [
    { id: 'theory',  label: '理论推导',      sub: '7 步从 PDE 到 Y_B' },
    { id: 'charts',  label: '图表如何画',    sub: '4 张图的数据来源' },
    { id: 'methods', label: '数值方法',      sub: 'Thomas + 显式欧拉' },
  ];

  return (
    <div className="calc-modal-backdrop" onClick={onClose}>
      <div className="calc-modal" onClick={(e) => e.stopPropagation()}>
        {/* === Header === */}
        <div className="calc-header">
          <div>
            <div className="calc-eyebrow">CALCULATION EXAMPLE · 完整推导</div>
            <div className="calc-title">非均相催化球形颗粒 · 反应-扩散耦合</div>
            <div className="calc-subtitle">所有数值实时跟随左侧滑块。滑动任意参数,公式、数字、结论都会同步更新。</div>
          </div>
          <button className="calc-close" onClick={onClose} aria-label="close">✕</button>
        </div>

        {/* === Tabs === */}
        <div className="calc-tabs">
          {TABS.map(t => (
            <button key={t.id}
              className={'calc-tab' + (tab === t.id ? ' active' : '')}
              onClick={() => setTab(t.id)}>
              <div className="calc-tab-label">{t.label}</div>
              <div className="calc-tab-sub">{t.sub}</div>
            </button>
          ))}
        </div>

        <div className="calc-body">
          {/* === Sidebar: Given / Find / Result (shared across tabs) === */}
          <aside className="calc-sidebar">
            <section className="calc-block">
              <div className="calc-block-label">已知 GIVEN</div>
              <div className="calc-given">
                <div><TeX math="R" /> <span className="val">= {f2(params.R)} mm</span></div>
                <div><TeX math="D_\mathrm{eff}" /> <span className="val">= {f2(params.Deff)} × 10⁻⁹ m²/s</span></div>
                <div><TeX math="T" /> <span className="val">= {params.T.toFixed(0)} °C = {T_K.toFixed(1)} K</span></div>
                <div><TeX math="k_1(T_\mathrm{ref})" /> <span className="val">= {f3(params.k1)} s⁻¹</span></div>
                <div><TeX math="k_2(T_\mathrm{ref})" /> <span className="val">= {f3(params.k2)} s⁻¹</span></div>
                <div className="calc-hint">
                  <TeX math="T_\mathrm{ref}" /> = 500 K;
                  <TeX math="\;E_{a,1}" /> = 60 kJ/mol,
                  <TeX math="\;E_{a,2}" /> = 75 kJ/mol
                </div>
              </div>
            </section>

            <section className="calc-block">
              <div className="calc-block-label">求 FIND</div>
              <div className="calc-find">
                <TeX math="\phi,\; \eta,\; X_A,\; S_B,\; Y_B" />
                <div className="calc-hint">Thiele 模数、有效因子、转化率、B 选择性、B 收率</div>
              </div>
            </section>

            <section className="calc-block calc-result-block">
              <div className="calc-block-label">结果 RESULT</div>
              <table className="calc-result">
                <tbody>
                  <tr><td><TeX math="\phi" /></td><td>{f2(snap.phi)}</td><td className="calc-regime"
                    style={{ color: regime.key === 'kinetic' ? 'var(--A)' : regime.key === 'mixed' ? 'var(--gold)' : 'var(--C)' }}>
                    {regime.label}
                  </td></tr>
                  <tr><td><TeX math="\eta" /></td><td>{f3(snap.eta)}</td><td></td></tr>
                  <tr><td><TeX math="X_A" /></td><td>{(snap.X_local * 100).toFixed(1)}%</td><td></td></tr>
                  <tr><td><TeX math="S_B" /></td><td>{(snap.S_B_local * 100).toFixed(1)}%</td><td></td></tr>
                  <tr><td><TeX math="Y_B" /></td><td>{(snap.Y_B_local * 100).toFixed(1)}%</td><td></td></tr>
                </tbody>
              </table>
            </section>
          </aside>

          {/* === Main content (changes per tab) === */}
          <main className="calc-main">
            {tab === 'theory'  && <TabTheory  params={params} snap={snap} />}
            {tab === 'charts'  && <TabCharts  params={params} snap={snap} />}
            {tab === 'methods' && <TabMethods params={params} snap={snap} />}
            <TabNav current={tab} setTab={setTab} />
          </main>
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { CalcPanel });
