/* ============================================================
   math.js — 球形多孔催化剂颗粒反应-扩散数值解
   一阶串联反应  A --k1--> B --k2--> C
   球坐标稳态:  (1/r²) d/dr (r² D dC/dr) = r_rxn
   ============================================================ */

// Arrhenius style temperature dependence — purely teaching, not fit to data
// k_eff(T) = k_ref * exp(-Ea/R * (1/T - 1/T_ref))
function tempFactor(T_C, Ea_kJ) {
  const R = 8.314e-3; // kJ/(mol·K)
  const T = T_C + 273.15;
  const T0 = 500; // reference K
  return Math.exp(-(Ea_kJ / R) * (1 / T - 1 / T0));
}

/**
 * Solve steady-state radial profiles of A and B in a sphere.
 * Returns dimensionless concentrations (relative to C_As at surface).
 *
 * @param {object} p
 *   p.R       particle radius (mm)
 *   p.Deff    effective diffusivity (×10⁻⁹ m²/s)  e.g. 5 -> 5e-9
 *   p.k1, p.k2  rate constants (1/s)  at given T
 *   p.T       temperature (°C)         (rate constants modulated)
 *   p.N       grid size (default 80)
 * Returns:
 *   { r: number[], cA: number[], cB: number[], cC: number[],
 *     phi: number, phi2: number, eta: number, etaB: number,
 *     X_local, S_B_local, Y_B_local }    // “local” = computed from profile at this snapshot
 */
function solveSphere(p) {
  const N = p.N || 80;
  const R_m = p.R * 1e-3;                 // mm -> m
  const D = p.Deff * 1e-9;                // ×10⁻⁹ m²/s -> m²/s
  const tf = tempFactor(p.T, 60);         // Ea ~ 60 kJ/mol for k1
  const tf2 = tempFactor(p.T, 75);        // Ea ~ 75 kJ/mol for k2
  const k1 = p.k1 * tf;
  const k2 = p.k2 * tf2;

  // Thiele moduli (1st-order, sphere)
  const phi  = R_m * Math.sqrt(k1 / D);
  const phi2 = R_m * Math.sqrt(k2 / D);

  // analytical η for 1st-order sphere (A)
  const eta = phi < 1e-3
    ? 1 - phi * phi / 15
    : (3 / (phi * phi)) * (phi / Math.tanh(phi) - 1);

  // grid 0..1 (xi = r/R)
  const xi = new Float64Array(N);
  for (let i = 0; i < N; i++) xi[i] = i / (N - 1);

  // ----- solve A: ∇²Ca - phi² Ca = 0  with substitution u = xi * Ca
  // analytical: Ca(xi) = sinh(phi*xi)/(xi*sinh(phi)) ; xi=0 -> phi/sinh(phi)
  const cA = new Float64Array(N);
  const shPhi = Math.sinh(phi);
  for (let i = 0; i < N; i++) {
    if (xi[i] < 1e-6) cA[i] = phi / (shPhi || 1);
    else cA[i] = Math.sinh(phi * xi[i]) / (xi[i] * (shPhi || 1));
  }
  if (phi < 1e-4) cA.fill(1);

  // ----- solve B via finite-difference tridiagonal
  // dimensionless r = xi, equation:
  //   d²u/dxi² = phi2² * u - phi² * (xi * Ca(xi))   where u = xi * Cb
  // BC: u(0) = 0, u(1) = Cb_surf (assume 0; surface has fresh feed, no B in)
  // For series reaction this gives interior B accumulation.
  const cB_surf = 0;
  const h = 1 / (N - 1);
  const a = new Float64Array(N);
  const b = new Float64Array(N);
  const c = new Float64Array(N);
  const d = new Float64Array(N);

  for (let i = 1; i < N - 1; i++) {
    a[i] = 1;
    b[i] = -2 - h * h * phi2 * phi2;
    c[i] = 1;
    d[i] = -h * h * phi * phi * (xi[i] * cA[i]);
  }
  // u(0) = 0
  b[0] = 1; c[0] = 0; d[0] = 0;
  // u(N-1) = cB_surf (=0)
  a[N - 1] = 0; b[N - 1] = 1; d[N - 1] = cB_surf;

  // Thomas algorithm
  for (let i = 1; i < N; i++) {
    const m = a[i] / b[i - 1];
    b[i] -= m * c[i - 1];
    d[i] -= m * d[i - 1];
  }
  const u = new Float64Array(N);
  u[N - 1] = d[N - 1] / b[N - 1];
  for (let i = N - 2; i >= 0; i--) u[i] = (d[i] - c[i] * u[i + 1]) / b[i];

  // recover Cb = u / xi  (xi=0: use L'Hopital, du/dxi at 0)
  const cB = new Float64Array(N);
  cB[0] = (u[1] - u[0]) / h; // derivative at center
  for (let i = 1; i < N; i++) cB[i] = u[i] / xi[i];

  // cC by mass balance from cumulative reaction:  cA + cB + cC = 1 (dimensionless feed)
  // Note this is loose: cC is whatever was made cumulatively *inside the particle*.
  const cC = new Float64Array(N);
  for (let i = 0; i < N; i++) cC[i] = Math.max(0, 1 - cA[i] - cB[i]);

  // ----- integrated quantities (volume averages, sphere weight = 3·xi²·d xi) -----
  // proper trapezoidal: ∫f(ξ)·3ξ²·dξ ≈ Σ h·½·(3ξᵢ²·fᵢ + 3ξᵢ₊₁²·fᵢ₊₁)
  let avgA = 0, avgB = 0, rateA = 0, netB = 0;
  for (let i = 0; i < N - 1; i++) {
    const wL = 3 * xi[i]     * xi[i]     * h * 0.5;
    const wR = 3 * xi[i + 1] * xi[i + 1] * h * 0.5;
    avgA  += wL * cA[i] + wR * cA[i + 1];
    avgB  += wL * cB[i] + wR * cB[i + 1];
    rateA += wL * k1 * cA[i] + wR * k1 * cA[i + 1];
    netB  += wL * (k1 * cA[i]     - k2 * cB[i])
           + wR * (k1 * cA[i + 1] - k2 * cB[i + 1]);
  }

  // η for the B species (analytical, based on its own Thiele modulus φ₂)
  const etaB_kin = phi2 < 1e-3
    ? 1 - phi2 * phi2 / 15
    : (3 / (phi2 * phi2)) * (phi2 / Math.tanh(phi2) - 1);

  // "local" snapshot metrics (steady-state radial picture, single pass)
  const X_local = 1 - avgA;
  const S_B_local = rateA > 1e-12 ? netB / rateA : 0;
  const Y_B_local = X_local * S_B_local;

  // intermediate B effectiveness (compare to no-diffusion baseline)
  // baseline: B accumulation at C_A=1: net = k1*1 - k2*0 = k1
  const etaB = netB / k1;

  return {
    xi, cA, cB, cC,
    phi, phi2, eta, etaB, eta2: etaB_kin,
    k1, k2, D,
    avgA, avgB,
    X_local: Math.max(0, Math.min(1, X_local)),
    S_B_local: Math.max(0, Math.min(1, S_B_local)),
    Y_B_local: Math.max(0, Math.min(1, Y_B_local)),
  };
}

/** Effectiveness factor curve η(φ) for sphere, 1st-order. */
function etaOfPhi(phi) {
  if (phi < 1e-3) return 1;
  return (3 / (phi * phi)) * (phi / Math.tanh(phi) - 1);
}

/** Diagnose regime from φ */
function regimeOf(phi) {
  if (phi < 0.4) return { key: 'kinetic', label: '动力学控制', tone: 'A',
    body: '颗粒内浓度近似均匀，反应速率由表面动力学决定，催化剂被充分利用。' };
  if (phi < 3)   return { key: 'mixed',   label: '过渡区',     tone: 'B',
    body: '反应与扩散速率相当，颗粒内出现明显浓度梯度。η 显著小于 1，是工程上最敏感的区间。' };
  return { key: 'diffusion', label: '内扩散控制', tone: 'C',
    body: '扩散远跟不上反应：A 在外壳层就被消耗，颗粒中心几乎"闲置"。η→0，需缩小颗粒或降低温度。' };
}

/** Simulate batch bulk conversion over time using overall η·k1.
 *  Returns arrays for plotting Y_B(t), X_A(t), S_B(t). */
function batchTrajectory(p, tMaxSec = 60, nSteps = 120) {
  const snap = solveSphere(p);
  const dt = tMaxSec / nSteps;
  // proper effectiveness factors:
  //   η₁ for A (controlled by φ = R√(k₁/D))
  //   η₂ for B (controlled by φ₂ = R√(k₂/D))
  let cA = 1, cB = 0;
  const k1eff = snap.eta  * snap.k1;
  const k2eff = snap.eta2 * snap.k2;

  const t = [], X = [], YB = [], SB = [];
  for (let i = 0; i <= nSteps; i++) {
    const _t = i * dt;
    t.push(_t);
    X.push(1 - cA);
    YB.push(cB);
    SB.push((1 - cA) > 1e-4 ? cB / (1 - cA) : 0);
    // Euler step
    const dCA = -k1eff * cA;
    const dCB = k1eff * cA - k2eff * cB;
    cA += dCA * dt;
    cB += dCB * dt;
    cA = Math.max(0, cA); cB = Math.max(0, cB);
  }
  return { t, X, YB, SB, k1eff, k2eff, eta1: snap.eta, eta2: snap.eta2 };
}

/** Sweep particle radius for "size-vs-selectivity" diagnostic chart. */
function radiusSweep(p, Rmin = 0.05, Rmax = 5.0, n = 30) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const R = Rmin * Math.pow(Rmax / Rmin, i / (n - 1));
    const snap = solveSphere({ ...p, R });
    out.push({
      R,
      phi: snap.phi,
      eta: snap.eta,
      S_B: snap.S_B_local,
      Y_B: snap.Y_B_local,
      X_A: snap.X_local,
    });
  }
  return out;
}

window.RxnMath = { solveSphere, etaOfPhi, regimeOf, batchTrajectory, radiusSweep };
