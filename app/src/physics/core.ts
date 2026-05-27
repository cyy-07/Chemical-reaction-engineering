/* ============================================================
 * physics/core.ts — Sphere-particle reaction-diffusion solver.
 * Migrated from legacy math.js (root). Numerical methods unchanged;
 * only types added. Any divergence in numeric output between this
 * module and the legacy math.js is a migration bug — see the
 * parity-check harness in src/physics/__parity__.ts.
 *
 * Series reaction:    A --k1--> B --k2--> C
 * Spherical steady:   (1/r²) d/dr (r² D dC/dr) = r_rxn
 * ============================================================ */

export interface SimulationParams {
  /** Particle radius (mm) */
  R: number;
  /** Effective diffusivity in units of 1e-9 m²/s (so 5 → 5e-9 m²/s) */
  Deff: number;
  /** Rate constant k1 at reference T (1/s) */
  k1: number;
  /** Rate constant k2 at reference T (1/s) */
  k2: number;
  /** Temperature (°C) */
  T: number;
  /** Optional grid size (default 80) */
  N?: number;
}

export interface SphereSolution {
  xi: Float64Array;
  cA: Float64Array;
  cB: Float64Array;
  cC: Float64Array;
  phi: number;
  phi2: number;
  eta: number;
  etaB: number;
  /** η based on φ₂ (B's own Thiele modulus, analytical) */
  eta2: number;
  k1: number;
  k2: number;
  D: number;
  avgA: number;
  avgB: number;
  X_local: number;
  S_B_local: number;
  Y_B_local: number;
}

export type RegimeKey = 'kinetic' | 'mixed' | 'diffusion';
export interface Regime {
  key: RegimeKey;
  label: string;
  tone: 'A' | 'B' | 'C';
  body: string;
}

export interface BatchTrajectory {
  t: number[];
  X: number[];
  YB: number[];
  SB: number[];
  k1eff: number;
  k2eff: number;
  eta1: number;
  eta2: number;
}

export interface RadiusSweepPoint {
  R: number;
  phi: number;
  eta: number;
  S_B: number;
  Y_B: number;
  X_A: number;
}

// Arrhenius style temperature dependence — teaching model, not data-fit.
// k_eff(T) = k_ref * exp(-Ea/R * (1/T - 1/T_ref))
function tempFactor(T_C: number, Ea_kJ: number): number {
  const R = 8.314e-3; // kJ/(mol·K)
  const T = T_C + 273.15;
  const T0 = 500; // reference K
  return Math.exp(-(Ea_kJ / R) * (1 / T - 1 / T0));
}

export function solveSphere(p: SimulationParams): SphereSolution {
  const N = p.N ?? 80;
  const R_m = p.R * 1e-3; // mm -> m
  const D = p.Deff * 1e-9; // ×10⁻⁹ m²/s -> m²/s
  const tf = tempFactor(p.T, 60); // Ea ~ 60 kJ/mol for k1
  const tf2 = tempFactor(p.T, 75); // Ea ~ 75 kJ/mol for k2
  const k1 = p.k1 * tf;
  const k2 = p.k2 * tf2;

  const phi = R_m * Math.sqrt(k1 / D);
  const phi2 = R_m * Math.sqrt(k2 / D);

  const eta =
    phi < 1e-3
      ? 1 - (phi * phi) / 15
      : (3 / (phi * phi)) * (phi / Math.tanh(phi) - 1);

  const xi = new Float64Array(N);
  for (let i = 0; i < N; i++) xi[i] = i / (N - 1);

  // A: Ca(xi) = sinh(phi*xi)/(xi*sinh(phi))
  const cA = new Float64Array(N);
  const shPhi = Math.sinh(phi);
  for (let i = 0; i < N; i++) {
    if (xi[i] < 1e-6) cA[i] = phi / (shPhi || 1);
    else cA[i] = Math.sinh(phi * xi[i]) / (xi[i] * (shPhi || 1));
  }
  if (phi < 1e-4) cA.fill(1);

  // B via finite-difference tridiagonal on u = xi * Cb
  // d²u/dxi² = phi2² * u - phi² * (xi * Ca(xi))
  // BC: u(0)=0, u(1)=0 (no B in feed)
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
  b[0] = 1; c[0] = 0; d[0] = 0;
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

  const cB = new Float64Array(N);
  cB[0] = (u[1] - u[0]) / h; // L'Hôpital at center
  for (let i = 1; i < N; i++) cB[i] = u[i] / xi[i];

  const cC = new Float64Array(N);
  for (let i = 0; i < N; i++) cC[i] = Math.max(0, 1 - cA[i] - cB[i]);

  // Volume-averaged trapezoidal integrals; sphere weight = 3·ξ²·dξ
  let avgA = 0, avgB = 0, rateA = 0, netB = 0;
  for (let i = 0; i < N - 1; i++) {
    const wL = 3 * xi[i] * xi[i] * h * 0.5;
    const wR = 3 * xi[i + 1] * xi[i + 1] * h * 0.5;
    avgA += wL * cA[i] + wR * cA[i + 1];
    avgB += wL * cB[i] + wR * cB[i + 1];
    rateA += wL * k1 * cA[i] + wR * k1 * cA[i + 1];
    netB +=
      wL * (k1 * cA[i] - k2 * cB[i]) +
      wR * (k1 * cA[i + 1] - k2 * cB[i + 1]);
  }

  const etaB_kin =
    phi2 < 1e-3
      ? 1 - (phi2 * phi2) / 15
      : (3 / (phi2 * phi2)) * (phi2 / Math.tanh(phi2) - 1);

  const X_local = 1 - avgA;
  const S_B_local = rateA > 1e-12 ? netB / rateA : 0;
  const Y_B_local = X_local * S_B_local;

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

export function etaOfPhi(phi: number): number {
  if (phi < 1e-3) return 1;
  return (3 / (phi * phi)) * (phi / Math.tanh(phi) - 1);
}

export function regimeOf(phi: number): Regime {
  if (phi < 0.4)
    return {
      key: 'kinetic',
      label: '动力学控制',
      tone: 'A',
      body: '颗粒内浓度近似均匀，反应速率由表面动力学决定，催化剂被充分利用。',
    };
  if (phi < 3)
    return {
      key: 'mixed',
      label: '过渡区',
      tone: 'B',
      body: '反应与扩散速率相当，颗粒内出现明显浓度梯度。η 显著小于 1，是工程上最敏感的区间。',
    };
  return {
    key: 'diffusion',
    label: '内扩散控制',
    tone: 'C',
    body: '扩散远跟不上反应：A 在外壳层就被消耗，颗粒中心几乎"闲置"。η→0，需缩小颗粒或降低温度。',
  };
}

export function batchTrajectory(
  p: SimulationParams,
  tMaxSec = 60,
  nSteps = 120,
): BatchTrajectory {
  const snap = solveSphere(p);
  const dt = tMaxSec / nSteps;
  let cA = 1, cB = 0;
  const k1eff = snap.eta * snap.k1;
  const k2eff = snap.eta2 * snap.k2;

  const t: number[] = [];
  const X: number[] = [];
  const YB: number[] = [];
  const SB: number[] = [];
  for (let i = 0; i <= nSteps; i++) {
    const _t = i * dt;
    t.push(_t);
    X.push(1 - cA);
    YB.push(cB);
    SB.push(1 - cA > 1e-4 ? cB / (1 - cA) : 0);
    const dCA = -k1eff * cA;
    const dCB = k1eff * cA - k2eff * cB;
    cA += dCA * dt;
    cB += dCB * dt;
    cA = Math.max(0, cA);
    cB = Math.max(0, cB);
  }
  return { t, X, YB, SB, k1eff, k2eff, eta1: snap.eta, eta2: snap.eta2 };
}

export function radiusSweep(
  p: SimulationParams,
  Rmin = 0.05,
  Rmax = 5.0,
  n = 30,
): RadiusSweepPoint[] {
  const out: RadiusSweepPoint[] = [];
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
