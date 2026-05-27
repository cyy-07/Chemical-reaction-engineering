/* ============================================================
   ai-tutor.jsx — 右侧 AI 教学助手
   - 实时解读当前状态（参数变化触发）
   - 关键指标卡 (φ, η, X_A, S_B, Y_B)
   - 快速提问 (调用 window.claude.complete)
   - 工程含义/regime 标签
   ============================================================ */

const { useState, useEffect, useRef, useCallback } = React;

// ---- 本地规则解读（在 AI 还没回应或离线时，保证教学连贯）-----
function localExplanation(snap, params) {
  const regime = window.RxnMath.regimeOf(snap.phi);
  const sentences = [];

  if (regime.key === 'kinetic') {
    sentences.push(
      `当前 φ = <em>${snap.phi.toFixed(2)}</em>，属于<em>动力学控制</em>：颗粒内 A 浓度近乎均匀，催化剂被充分利用，η = <em>${snap.eta.toFixed(3)}</em>。`
    );
    sentences.push(
      `这是教学上理想的"无内扩散限制"基线——可以放心研究本征动力学，但工业上往往太低产。`
    );
  } else if (regime.key === 'mixed') {
    sentences.push(
      `φ = <em>${snap.phi.toFixed(2)}</em> 落在<em>过渡区</em>。颗粒内已出现明显梯度，η = <em>${snap.eta.toFixed(3)}</em> 显著低于 1。`
    );
    sentences.push(
      `这一区间对参数最敏感——<em>R 稍变大或 D_eff 稍变小</em>，转化率与选择性会同时被拨动。`
    );
  } else {
    sentences.push(
      `φ = <em>${snap.phi.toFixed(2)}</em>，已进入<em>内扩散控制</em>。A 在外壳层就被消耗，颗粒中心几乎未参与反应，η = <em>${snap.eta.toFixed(3)}</em>。`
    );
    sentences.push(
      `中间产物 <span class="sp-B">B</span> 在内部停留时间过长，被继续反应到 <span class="sp-C">C</span>——选择性 S_B = <em>${snap.S_B_local.toFixed(3)}</em> 被拖低。`
    );
  }

  // engineering hint
  if (snap.S_B_local < 0.5 && snap.phi > 2) {
    sentences.push(`工程上：考虑<em>减小颗粒半径</em>或<em>降低温度</em>，把 φ 拉回 0.4–1.5 区间。`);
  } else if (snap.eta > 0.9 && snap.X_local < 0.2) {
    sentences.push(`工程上：催化剂利用率高但转化率不足——<em>升温</em>或<em>增大停留时间</em>即可。`);
  } else if (snap.Y_B_local > 0.4 && snap.phi < 2) {
    sentences.push(`工程上：当前接近<em>最佳收率区</em>，是教学上很好的"甜点位"演示场景。`);
  } else {
    sentences.push(`工程上：盯住跷跷板——同时观察右下角"粒径扫描"曲线，找 Y_B 峰值。`);
  }
  return { regime, text: sentences.join(' ') };
}

// ---- 本地预设问答（无网络时的 scripted fallback）----
function localAnswer(q, snap, params) {
  const regime = window.RxnMath.regimeOf(snap.phi);
  const phi = snap.phi.toFixed(2);
  const eta = snap.eta.toFixed(3);
  const SB  = snap.S_B_local.toFixed(3);
  const YB  = snap.Y_B_local.toFixed(3);
  const R   = params.R.toFixed(2);
  const D   = params.Deff.toFixed(1);

  if (q.includes('η') && q.includes('下降')) {
    if (regime.key === 'kinetic')
      return `当前 φ = ${phi}，处于动力学控制区，η = ${eta} 接近 1——催化剂被充分利用，没有明显下降。若要观察 η 下降，可以把颗粒半径 R 从 ${R} mm 调大，或把 D_eff 从 ${D} 调小，φ 会升高，有效因子就会随之下滑。`;
    if (regime.key === 'mixed')
      return `φ = ${phi} 落在过渡区，η = ${eta} 已显著低于 1。η 下降的根本原因是：颗粒半径越大（或扩散越慢），A 从表面向内扩散越困难，颗粒中心的催化剂"吃不到"原料，平均反应速率自然低于本征速率，η 就随 φ 升高而下降。`;
    return `φ = ${phi}，深度内扩散控制，η = ${eta} 已很低。A 在外壳层被快速消耗，颗粒中心形成"死区"。φ ∝ R·√(k/D)——R 大、k 快、D 小，都会让 η 崩塌。此时缩小颗粒或降温是恢复 η 的工程手段。`;
  }

  if (q.includes('B') && (q.includes('峰值') || q.includes('峰'))) {
    return `<span class="sp-B">B</span> 的峰值出现在 φ ≈ 0.5–1.5 的过渡区。当 φ 很小时扩散不限速，但 B 会继续反应到 <span class="sp-C">C</span>；当 φ 很大时 <span class="sp-A">A</span> 扩散进不去，<span class="sp-B">B</span> 收率也低。当前 S_B = ${SB}，Y_B = ${YB}。你可以拖动右下角"粒径扫描"图看 Y_B 随 R 的完整曲线，峰值处就是最佳粒径。`;
  }

  if (q.includes('选择性') || q.includes('B') && q.includes('提高')) {
    const hint = snap.phi > 2
      ? `当前 φ = ${phi}，内扩散严重——<em>减小颗粒半径</em>（降低 R）或<em>提高 D_eff</em> 是最直接手段，可把 φ 拉回过渡区，S_B 会明显回升。`
      : snap.phi < 0.4
      ? `当前 φ = ${phi}，动力学控制区，选择性已较高（S_B = ${SB}）。若想进一步优化，关注 k₁/k₂ 的比值——降低 k₂（<span class="sp-B">B</span> 继续消耗的速率）比减小颗粒更有效。`
      : `当前在过渡区（φ = ${phi}），选择性 S_B = ${SB}。同时<em>减小 R</em> 和<em>适度控制温度</em>（k₂ 活化能高于 k₁，降温对抑制 B→C 更有效），是工程上提升 S_B 的常用组合拳。`;
    return hint;
  }

  if (q.includes('φ') || q.includes('Thiele')) {
    return `Thiele 模数 φ = R·√(k₁/D_eff)，是<em>反应速率</em>与<em>扩散速率</em>之比的量纲无关表达。φ 小（&lt;0.4）：扩散快、反应慢，颗粒内浓度均匀；φ 大（&gt;3）：反应快、扩散慢，A 在外壳被消耗，中心利用率趋零。当前 φ = ${phi}，有效因子 η = ${eta}，处于<em>${regime.label}</em>。`;
  }

  // generic fallback
  return `当前 φ = ${phi}（${regime.label}），η = ${eta}，S_B = ${SB}，Y_B = ${YB}。你可以拖动滑块改变颗粒半径或扩散系数，观察各指标的联动变化。`;
}

// ---- prompt 工厂 ----
function buildStatePrompt(snap, params) {
  const regime = window.RxnMath.regimeOf(snap.phi);
  return `你是一位反应工程课的助教（AI Tutor）。学生正在使用一个交互式可视化工具研究"非均相催化颗粒内扩散-反应耦合"。

请用 2-3 句简洁、温和、学术中文，解读当前状态并给一条工程含义建议。不要寒暄、不要重复参数表、不要列项目符号。只输出最终段落文本。

当前参数：
- 颗粒半径 R = ${params.R.toFixed(2)} mm
- 有效扩散系数 D_eff = ${params.Deff.toFixed(1)} ×10⁻⁹ m²/s
- 温度 T = ${params.T.toFixed(0)} °C
- k1 = ${params.k1.toFixed(2)} 1/s, k2 = ${params.k2.toFixed(2)} 1/s

当前结果：
- Thiele 模数 φ = ${snap.phi.toFixed(2)}（${regime.label}）
- 有效因子 η = ${snap.eta.toFixed(3)}
- 转化率 X_A = ${snap.X_local.toFixed(3)}
- B 选择性 S_B = ${snap.S_B_local.toFixed(3)}
- B 收率 Y_B = ${snap.Y_B_local.toFixed(3)}

用关键术语自然出现，关键数值可以直接引用。整段输出 60-110 字。`;
}

function buildQAPrompt(question, snap, params) {
  return `你是反应工程课的 AI 助教。学生在交互式可视化工具中提问：

"${question}"

当前状态：φ=${snap.phi.toFixed(2)}, η=${snap.eta.toFixed(3)}, X_A=${snap.X_local.toFixed(3)}, S_B=${snap.S_B_local.toFixed(3)}, Y_B=${snap.Y_B_local.toFixed(3)}, R=${params.R.toFixed(2)} mm, T=${params.T.toFixed(0)}°C.

请用 80-160 字中文回答，针对本科生，可以引用当前数值。不要寒暄、不要列项。如果合适，提示学生在工具中观察哪条曲线。`;
}

// ---- 流式 typing 模拟 ----
function useTypewriter(target, speed = 22) {
  const [shown, setShown] = useState('');
  const timerRef = useRef();
  useEffect(() => {
    if (!target) { setShown(''); return; }
    setShown('');
    let i = 0;
    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      i += 2;
      setShown(target.slice(0, i));
      if (i >= target.length) clearInterval(timerRef.current);
    }, 1000 / speed);
    return () => clearInterval(timerRef.current);
  }, [target, speed]);
  return shown;
}

// ============================================================
function AITutor({ snap, params, scene }) {
  const [explanation, setExplanation] = useState('');
  const [pending, setPending] = useState(false);
  const [qa, setQa] = useState(null); // { q, a, pending }
  const debounceRef = useRef();
  const lastPromptRef = useRef('');

  // local regime always available
  const local = localExplanation(snap, params);

  // Trigger AI on parameter change (debounced)
  useEffect(() => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      const prompt = buildStatePrompt(snap, params);
      if (prompt === lastPromptRef.current) return;
      lastPromptRef.current = prompt;
      if (!window.claude || !window.claude.complete) {
        setExplanation(local.text); // fallback
        return;
      }
      setPending(true);
      try {
        const text = await window.claude.complete(prompt);
        // strip leading whitespace
        const cleaned = (text || '').trim();
        // highlight numeric/term tokens for visual rhythm
        const html = cleaned
          .replace(/(φ\s*=\s*[-\d.]+|η\s*=\s*[-\d.]+|X_A\s*=\s*[-\d.]+|S_B\s*=\s*[-\d.]+|Y_B\s*=\s*[-\d.]+|R\s*=\s*[-\d.]+\s*mm|T\s*=\s*[-\d.]+°C|动力学控制|内扩散控制|过渡区|跷跷板|有效因子|Thiele\s*模数)/g, '<em>$1</em>')
          .replace(/\bA\b/g, '<span class="sp-A">A</span>')
          .replace(/\bB\b/g, '<span class="sp-B">B</span>')
          .replace(/\bC\b/g, '<span class="sp-C">C</span>');
        setExplanation(html);
      } catch (e) {
        setExplanation(local.text);
      } finally {
        setPending(false);
      }
    }, 700);
    return () => clearTimeout(debounceRef.current);
    // eslint-disable-next-line
  }, [snap.phi, snap.eta, snap.X_local, snap.S_B_local, scene]);

  const askQuestion = useCallback(async (q) => {
    setQa({ q, a: '', pending: true });
    if (!window.claude || !window.claude.complete) {
      setQa({ q, a: '（离线模式）请打开网络以获得 AI 回答。', pending: false });
      return;
    }
    try {
      const text = await window.claude.complete(buildQAPrompt(q, snap, params));
      setQa({ q, a: (text || '').trim(), pending: false });
    } catch {
      setQa({ q, a: '（AI 暂时不可达）', pending: false });
    }
  }, [snap, params]);

  // species colour for regime tag
  const regimeColor = local.regime.key === 'kinetic' ? 'oklch(0.55 0.16 245)'
                    : local.regime.key === 'mixed'  ? 'oklch(0.58 0.15 80)'
                    : 'oklch(0.62 0.17 45)';

  const QUICK_Q = [
    '为什么 η 会下降？',
    'B 的峰值出现在哪里？',
    '如何提高 B 的选择性？',
    'φ 的物理含义是什么？',
  ];

  const sub = (s) => <sub style={{ fontSize: '0.65em' }}>{s}</sub>;

  return (
    <div className="tutor">
      <div className="panel-title">AI 教学助手</div>

      <div className="tutor-header">
        <div className="tutor-avatar"></div>
        <div>
          <div className="tutor-name">反应工程 · 助教</div>
          <div className="tutor-role">Online · Reading state</div>
        </div>
      </div>

      {/* regime strip */}
      <div className="regime-strip" style={{ '--accent': regimeColor }}>
        <span className="dot"></span>
        当前体制 · <span style={{ color: regimeColor }}>{local.regime.label}</span>
      </div>

      {/* AI explanation card */}
      <div className="tutor-card">
        <div className="tutor-eyebrow">
          <span className="pulse"></span>
          实时解读
        </div>
        <div className={'tutor-text' + (pending ? ' typing' : '')}
          dangerouslySetInnerHTML={{ __html: explanation || local.text }} />
      </div>

      {/* metrics strip */}
      <div className="metric-strip">
        <MiniMetric name="φ" hint="Thiele" val={snap.phi.toFixed(2)}
          frac={Math.min(1, snap.phi / 8)} color="oklch(0.58 0.15 80)" />
        <MiniMetric name="η" hint="effectiveness" val={snap.eta.toFixed(3)}
          frac={snap.eta} color="oklch(0.58 0.15 80)" />
        <MiniMetric name={<>X{sub('A')}</>} hint="conversion" val={(snap.X_local * 100).toFixed(1) + '%'}
          frac={snap.X_local} color="oklch(0.55 0.16 245)" />
        <MiniMetric name={<>S{sub('B')}</>} hint="selectivity" val={(snap.S_B_local * 100).toFixed(1) + '%'}
          frac={snap.S_B_local} color="oklch(0.58 0.13 180)" />
        <MiniMetric name={<>Y{sub('B')}</>} hint="yield" val={(snap.Y_B_local * 100).toFixed(1) + '%'}
          frac={snap.Y_B_local} color="oklch(0.58 0.13 180)" wide />
      </div>

      {/* quick ask */}
      <div className="panel-title" style={{ padding: '8px 0 6px' }}>问 AI 助教</div>
      <div className="ask-prompts">
        {QUICK_Q.map(q => (
          <button key={q} className="ask-prompt"
            disabled={qa && qa.pending}
            onClick={() => askQuestion(q)}>
            <span className="q-icon">?</span>{q}
          </button>
        ))}
      </div>

      {qa && (
        <div className="tutor-card" style={{ marginTop: 4 }}>
          <div className="tutor-eyebrow">
            <span className="pulse"></span>
            回答 · {qa.q.length > 18 ? qa.q.slice(0, 18) + '…' : qa.q}
          </div>
          <div className={'tutor-text' + (qa.pending ? ' typing' : '')}>
            {qa.a || (qa.pending ? '思考中…' : '')}
          </div>
        </div>
      )}
    </div>
  );
}

function MiniMetric({ name, hint, val, frac, color, wide }) {
  return (
    <div className="mini-metric" style={{ '--accent': color, gridColumn: wide ? '1 / -1' : undefined }}>
      <div className="mini-metric-name">
        <span style={{ fontStyle: 'italic' }}>{name}</span>
        <span style={{ color: 'rgba(180,200,240,0.35)', fontSize: 9, letterSpacing: '0.06em' }}>{hint}</span>
      </div>
      <div className="mini-metric-val">{val}</div>
      <div className="mini-metric-bar">
        <div className="mini-metric-bar-fill" style={{ width: (Math.max(0, Math.min(1, frac)) * 100).toFixed(1) + '%' }} />
      </div>
    </div>
  );
}

Object.assign(window, { AITutor });
