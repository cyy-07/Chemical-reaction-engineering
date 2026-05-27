import { create } from 'zustand';
import type { SimulationParams } from '@/physics/core';

export type Mode = 'tutorial' | 'demo';

export const DEFAULT_PARAMS: SimulationParams = {
  R: 1.0,
  Deff: 5.0,
  k1: 1.0,
  k2: 0.4,
  T: 250,
};

export interface SimulationState {
  params: SimulationParams;
  mode: Mode;
  currentScene: number;
  currentStep: number;
  setParam: <K extends keyof SimulationParams>(key: K, value: SimulationParams[K]) => void;
  setParams: (patch: Partial<SimulationParams>) => void;
  resetParams: () => void;
  setMode: (mode: Mode) => void;
  setScene: (scene: number, step?: number) => void;
  setStep: (step: number) => void;
}

export const useSimulationStore = create<SimulationState>((set) => ({
  params: { ...DEFAULT_PARAMS },
  mode: 'tutorial',
  currentScene: 0,
  currentStep: 0,
  setParam: (key, value) =>
    set((s) => ({ params: { ...s.params, [key]: value } })),
  setParams: (patch) => set((s) => ({ params: { ...s.params, ...patch } })),
  resetParams: () => set({ params: { ...DEFAULT_PARAMS } }),
  setMode: (mode) => set({ mode }),
  setScene: (scene, step = 0) => set({ currentScene: scene, currentStep: step }),
  setStep: (step) => set({ currentStep: step }),
}));
