/**
 * Parity harness: compare new physics/core.ts vs legacy ../math.js
 * across a fixed grid of parameters. Hard-fails if any field differs
 * by more than EPS (relative tolerance for non-zero, absolute for zero).
 *
 * Run:  npx tsx scripts/parity.ts
 */
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import {
  solveSphere as newSolve,
  batchTrajectory as newBatch,
  etaOfPhi as newEta,
  type SimulationParams,
} from '../src/physics/core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const legacySrc = readFileSync(resolve(__dirname, '../../math.js'), 'utf-8');
const sandbox: { window: Record<string, unknown> } = { window: {} };
vm.createContext(sandbox);
vm.runInContext(legacySrc, sandbox);
const legacy = sandbox.window.RxnMath as {
  solveSphere: (p: SimulationParams) => Record<string, unknown>;
  batchTrajectory: (p: SimulationParams, t?: number, n?: number) => Record<string, unknown>;
  etaOfPhi: (phi: number) => number;
};

const EPS_REL = 1e-9;
const EPS_ABS = 1e-12;

const cases: SimulationParams[] = [
  { R: 0.1, Deff: 5.0, k1: 1.0, k2: 0.4, T: 250 },   // small particle, kinetic
  { R: 0.5, Deff: 5.0, k1: 1.0, k2: 0.4, T: 250 },
  { R: 1.0, Deff: 5.0, k1: 1.0, k2: 0.4, T: 250 },   // default
  { R: 2.0, Deff: 5.0, k1: 1.0, k2: 0.4, T: 250 },
  { R: 5.0, Deff: 5.0, k1: 1.0, k2: 0.4, T: 250 },   // big particle, diffusion control
  { R: 1.0, Deff: 0.5, k1: 1.0, k2: 0.4, T: 250 },   // low Deff
  { R: 1.0, Deff: 20.0, k1: 1.0, k2: 0.4, T: 250 },  // high Deff
  { R: 1.0, Deff: 5.0, k1: 3.0, k2: 1.5, T: 250 },   // fast kinetics
  { R: 1.0, Deff: 5.0, k1: 1.0, k2: 0.4, T: 400 },   // high T
  { R: 1.0, Deff: 5.0, k1: 1.0, k2: 0.4, T: 150 },   // low T
];

function diff(a: number, b: number): number {
  if (Math.abs(a) < EPS_ABS && Math.abs(b) < EPS_ABS) return 0;
  return Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1e-30);
}

const scalarFields = [
  'phi', 'phi2', 'eta', 'etaB', 'eta2',
  'k1', 'k2', 'D', 'avgA', 'avgB',
  'X_local', 'S_B_local', 'Y_B_local',
] as const;

const arrayFields = ['xi', 'cA', 'cB', 'cC'] as const;

let failed = 0;
let totalScalarChecks = 0;
let totalArrayChecks = 0;
let maxRelDiff = 0;

console.log('=== Parity check: physics/core.ts vs legacy math.js ===\n');

for (const [idx, params] of cases.entries()) {
  const a = newSolve(params);
  const b = legacy.solveSphere(params);
  let caseFailed = false;
  const caseLabel = `case ${idx + 1}  R=${params.R} Deff=${params.Deff} k1=${params.k1} k2=${params.k2} T=${params.T}`;

  for (const f of scalarFields) {
    totalScalarChecks++;
    const av = a[f] as number;
    const bv = b[f] as number;
    const rel = diff(av, bv);
    maxRelDiff = Math.max(maxRelDiff, rel);
    if (rel > EPS_REL) {
      caseFailed = true;
      console.log(`  ✗ ${f}: new=${av}  legacy=${bv}  rel_diff=${rel.toExponential(3)}`);
    }
  }

  for (const f of arrayFields) {
    totalArrayChecks++;
    const av = a[f] as Float64Array;
    const bv = b[f] as Float64Array;
    if (av.length !== bv.length) {
      caseFailed = true;
      console.log(`  ✗ ${f}: length mismatch ${av.length} vs ${bv.length}`);
      continue;
    }
    let arrMax = 0;
    for (let i = 0; i < av.length; i++) arrMax = Math.max(arrMax, diff(av[i], bv[i]));
    maxRelDiff = Math.max(maxRelDiff, arrMax);
    if (arrMax > EPS_REL) {
      caseFailed = true;
      console.log(`  ✗ ${f}: max array rel_diff=${arrMax.toExponential(3)}`);
    }
  }

  if (caseFailed) {
    failed++;
    console.log(`  ${caseLabel}  ── FAIL\n`);
  } else {
    console.log(`  ${caseLabel}  ✓`);
  }
}

// Spot-check batchTrajectory and etaOfPhi
const trajA = newBatch(cases[2]);
const trajB = legacy.batchTrajectory(cases[2]) as {
  YB: number[]; X: number[]; SB: number[];
};
let trajMax = 0;
for (let i = 0; i < trajA.YB.length; i++) {
  trajMax = Math.max(trajMax, diff(trajA.YB[i], trajB.YB[i]));
  trajMax = Math.max(trajMax, diff(trajA.X[i], trajB.X[i]));
  trajMax = Math.max(trajMax, diff(trajA.SB[i], trajB.SB[i]));
}
console.log(`\nbatchTrajectory(case 3): max rel diff = ${trajMax.toExponential(3)} ${trajMax > EPS_REL ? '✗' : '✓'}`);
if (trajMax > EPS_REL) failed++;

const etaSamples = [0.01, 0.1, 0.5, 1, 2, 5, 10, 50];
let etaMax = 0;
for (const p of etaSamples) etaMax = Math.max(etaMax, diff(newEta(p), legacy.etaOfPhi(p)));
console.log(`etaOfPhi sweep: max rel diff = ${etaMax.toExponential(3)} ${etaMax > EPS_REL ? '✗' : '✓'}`);
if (etaMax > EPS_REL) failed++;

console.log(`\n=== Summary ===`);
console.log(`Cases:        ${cases.length}`);
console.log(`Scalar checks: ${totalScalarChecks}, Array checks: ${totalArrayChecks}`);
console.log(`Max relative diff (anywhere): ${maxRelDiff.toExponential(3)}`);
console.log(`Tolerance:    ${EPS_REL.toExponential(0)}`);
console.log(failed === 0 ? '✅ PARITY: all checks passed\n' : `❌ ${failed} failure(s)\n`);
process.exit(failed === 0 ? 0 : 1);
