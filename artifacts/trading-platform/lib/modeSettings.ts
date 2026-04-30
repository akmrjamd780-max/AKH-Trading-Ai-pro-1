import AsyncStorage from "@react-native-async-storage/async-storage";
import { MODE_PRESETS, ModePreset } from "./modes";
import { TradingMode } from "./types";

const STORAGE_KEY = "sahm.mode.overrides.v1";
let overrides: Partial<Record<TradingMode, Partial<ModePreset>>> = {};
let loaded = false;
const listeners = new Set<() => void>();

export async function loadModeOverrides(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) overrides = JSON.parse(raw) ?? {};
  } catch {
    // ignore
  } finally {
    loaded = true;
    listeners.forEach((fn) => fn());
  }
}

export function getModePreset(mode: TradingMode): ModePreset {
  const base = MODE_PRESETS[mode];
  const ov = overrides[mode];
  if (!ov) return base;
  return {
    ...base,
    ...ov,
    enabledFilters: { ...base.enabledFilters, ...(ov.enabledFilters ?? {}) },
  };
}

export async function setModeOverride(mode: TradingMode, patch: Partial<ModePreset>): Promise<void> {
  overrides[mode] = { ...overrides[mode], ...patch };
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  listeners.forEach((fn) => fn());
}

export async function resetModeOverride(mode: TradingMode): Promise<void> {
  delete overrides[mode];
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
  listeners.forEach((fn) => fn());
}

export function isModeLoaded(): boolean { return loaded; }

export function subscribeMode(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
