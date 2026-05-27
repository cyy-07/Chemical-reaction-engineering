import { create } from 'zustand';
import type { ReactNode } from 'react';
import type { SimulationParams } from '@/physics/core';

/**
 * Industrial scenario schema. Phase 4 fills in actual entries after the
 * advisor (段学志) confirms direction. Until then only `abstractABC` exists
 * and acts as the teaching default.
 */
export interface IndustrialScenario {
  id: string;
  name: string;
  reactionLabel: { A: string; B: string; C: string };
  defaultParams: SimulationParams;
  context?: ReactNode;
  references?: string[];
  designChallenge?: string;
}

export const abstractABC: IndustrialScenario = {
  id: 'abstract-abc',
  name: '抽象串联反应 A → B → C',
  reactionLabel: { A: 'A', B: 'B', C: 'C' },
  defaultParams: { R: 1.0, Deff: 5.0, k1: 1.0, k2: 0.4, T: 250 },
};

export const SCENARIOS: IndustrialScenario[] = [abstractABC];

interface ScenarioState {
  current: IndustrialScenario;
  setScenario: (s: IndustrialScenario) => void;
}

export const useScenarioStore = create<ScenarioState>((set) => ({
  current: abstractABC,
  setScenario: (s) => set({ current: s }),
}));
