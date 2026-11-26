import type { GenerationId } from "@/types/pokemon";
import type {
  CoreSlotRole,
  PersistedTeamBuilderState,
  PersistedTeamSlot,
  TeamBuilderOptions,
  TeamSlotState,
} from "@/types/team-builder";

const STORAGE_VERSION = "v1";
const STORAGE_KEY = `pokedex-team-builder:${STORAGE_VERSION}`;

const VALID_ROLES = new Set<CoreSlotRole>(["water", "fire", "grass", "coverage", "random"]);
const storageMemoryCache = new Map<string, string | null>();
let storageListenerAttached = false;

function ensureStorageListener(): void {
  if (storageListenerAttached || typeof window === "undefined") {
    return;
  }
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key === null) {
      storageMemoryCache.clear();
    } else if (event.key === STORAGE_KEY) {
      storageMemoryCache.delete(STORAGE_KEY);
    }
  });
}

function readRawStorage(key: string): string | null {
  if (typeof window === "undefined") {
    return null;
  }
  ensureStorageListener();

  if (storageMemoryCache.has(key)) {
    return storageMemoryCache.get(key) ?? null;
  }

  try {
    const raw = window.localStorage.getItem(key);
    storageMemoryCache.set(key, raw);
    return raw;
  } catch {
    return null;
  }
}

function writeRawStorage(key: string, value: string): void {
  if (typeof window === "undefined") {
    return;
  }
  ensureStorageListener();

  try {
    window.localStorage.setItem(key, value);
    storageMemoryCache.set(key, value);
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

function removeRawStorage(key: string): void {
  if (typeof window === "undefined") {
    return;
  }
  ensureStorageListener();

  try {
    window.localStorage.removeItem(key);
    storageMemoryCache.delete(key);
  } catch {
    // Ignore storage errors
  }
}

function isValidGeneration(value: unknown): value is GenerationId {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 9;
}

function parsePersistedState(raw: string): PersistedTeamBuilderState | null {
  try {
    const parsed = JSON.parse(raw) as Partial<PersistedTeamBuilderState>;
    if (!parsed || parsed.version !== 1 || !parsed.options || !Array.isArray(parsed.slots)) {
      return null;
    }

    const { options } = parsed;
    if (!isValidGeneration(options.generation)) {
      return null;
    }

    const sanitizedOptions: TeamBuilderOptions = {
      mode: options.mode === "random" ? "random" : "optimized",
      generation: options.generation,
      onlyNewInGeneration: Boolean(options.onlyNewInGeneration),
      includeSpecial: Boolean(options.includeSpecial),
      limitOneStarter: options.limitOneStarter !== false,
      fixedStarterSlug:
        typeof options.fixedStarterSlug === "string" && options.fixedStarterSlug.length > 0
          ? options.fixedStarterSlug
          : null,
    };

    const sanitizedSlots: PersistedTeamSlot[] = [];
    for (const slot of parsed.slots) {
      if (
        !slot ||
        typeof slot.slotIndex !== "number" ||
        slot.slotIndex < 0 ||
        slot.slotIndex >= 6 ||
        !VALID_ROLES.has(slot.role) ||
        !Array.isArray(slot.recommendationSlugs)
      ) {
        continue;
      }

      const slugs = slot.recommendationSlugs
        .filter((s): s is string => typeof s === "string" && s.length > 0)
        .slice(0, 3);

      const safeSelected =
        typeof slot.selectedIndex === "number" &&
        slot.selectedIndex >= 0 &&
        slot.selectedIndex < Math.max(1, slugs.length)
          ? slot.selectedIndex
          : 0;

      sanitizedSlots.push({
        slotIndex: slot.slotIndex,
        role: slot.role,
        locked: Boolean(slot.locked),
        selectedIndex: safeSelected,
        recommendationSlugs: slugs,
      });
    }

    if (sanitizedSlots.length !== 6) {
      return null;
    }

    return {
      version: 1,
      options: sanitizedOptions,
      slots: sanitizedSlots,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function loadPersistedTeamState(): PersistedTeamBuilderState | null {
  const raw = readRawStorage(STORAGE_KEY);
  if (!raw) {
    return null;
  }
  return parsePersistedState(raw);
}

export function savePersistedTeamState(
  options: TeamBuilderOptions,
  slots: readonly TeamSlotState[],
): void {
  if (slots.length !== 6) {
    return;
  }

  const payload: PersistedTeamBuilderState = {
    version: 1,
    options,
    slots: slots.map((slot) => ({
      slotIndex: slot.slotIndex,
      role: slot.role,
      locked: slot.locked,
      selectedIndex: slot.selectedIndex,
      recommendationSlugs: slot.recommendations.map((rec) => rec.slug),
    })),
    updatedAt: new Date().toISOString(),
  };

  writeRawStorage(STORAGE_KEY, JSON.stringify(payload));
}

export function clearPersistedTeamState(): void {
  removeRawStorage(STORAGE_KEY);
}
