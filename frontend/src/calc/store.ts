import { createStore } from "zustand/vanilla";
import { normalizeInputs } from "../engine/compute";
import type { Config } from "../engine/types";

export type CalcState = {
  inputs: Record<string, any>;
  step: number;          // индекс шага; steps.length = экран «Итог»
  maxStep: number;
  formOpen: boolean;
  set: (id: string, v: any) => void;
  go: (i: number) => void;
  openForm: (v: boolean) => void;
  reset: (cfg: Config) => void;
};

/** Отдельное хранилище на каждый виджет: на странице их может быть несколько. */
export const createCalcStore = (cfg: Config, initial: Record<string, any> = {}) =>
  createStore<CalcState>((set) => ({
    inputs: normalizeInputs(cfg, initial),
    step: 0,
    maxStep: 0,
    formOpen: false,
    set: (id, v) => set((s) => ({ inputs: { ...s.inputs, [id]: v } })),
    go: (i) => set((s) => ({ step: i, maxStep: Math.max(s.maxStep, i) })),
    openForm: (v) => set({ formOpen: v }),
    reset: (c) => set({ inputs: normalizeInputs(c, {}), step: 0, maxStep: 0 }),
  }));
