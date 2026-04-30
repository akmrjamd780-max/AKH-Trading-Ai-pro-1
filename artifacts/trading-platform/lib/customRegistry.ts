import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "sahm.custom.v1";

export interface CustomIndicator {
  id: string;
  name: string;
  type: "ema" | "sma" | "wma" | "hma" | "rsi" | "stoch" | "cci" | "willr" | "bb";
  period: number;
  color: string;
  active: boolean;
  createdAt: number;
}

export interface CustomStrategy {
  id: string;
  name: string;
  description: string;
  buyWhen: string[]; // free-text rules: e.g. "RSI < 30", "EMA9 > EMA21"
  sellWhen: string[];
  weights: { trend: number; momentum: number; pattern: number; structure: number };
  active: boolean;
  createdAt: number;
}

interface RegistryShape {
  indicators: CustomIndicator[];
  strategies: CustomStrategy[];
}

let cache: RegistryShape = { indicators: [], strategies: [] };
let loaded = false;
const listeners = new Set<() => void>();

export async function loadRegistry(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) cache = JSON.parse(raw) ?? cache;
  } catch { /* ignore */ }
  loaded = true;
  listeners.forEach((fn) => fn());
}

export function getRegistry(): RegistryShape { return cache; }

async function persist(): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(cache));
  listeners.forEach((fn) => fn());
}

export async function addIndicator(item: Omit<CustomIndicator, "id" | "createdAt">): Promise<void> {
  cache.indicators.push({ ...item, id: `ind_${Date.now()}`, createdAt: Date.now() });
  await persist();
}

export async function removeIndicator(id: string): Promise<void> {
  cache.indicators = cache.indicators.filter((x) => x.id !== id);
  await persist();
}

export async function toggleIndicator(id: string): Promise<void> {
  const i = cache.indicators.find((x) => x.id === id);
  if (i) i.active = !i.active;
  await persist();
}

export async function addStrategy(item: Omit<CustomStrategy, "id" | "createdAt">): Promise<void> {
  cache.strategies.push({ ...item, id: `str_${Date.now()}`, createdAt: Date.now() });
  await persist();
}

export async function removeStrategy(id: string): Promise<void> {
  cache.strategies = cache.strategies.filter((x) => x.id !== id);
  await persist();
}

export async function toggleStrategy(id: string): Promise<void> {
  const s = cache.strategies.find((x) => x.id === id);
  if (s) s.active = !s.active;
  await persist();
}

export function isLoaded(): boolean { return loaded; }
export function subscribe(fn: () => void): () => void { listeners.add(fn); return () => listeners.delete(fn); }
