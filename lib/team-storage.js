// Chaves com versão para salvar o time e adições vindas da Pokédex sem quebrar dados antigos
const STORAGE_VERSION = "v1";
const STORAGE_KEY = `pokedex-team-builder:${STORAGE_VERSION}`;
const PENDING_STORAGE_KEY = `pokedex-team-builder:pending:${STORAGE_VERSION}`;

const DEFAULT_SLOT_ROLES = ["water", "fire", "grass", "coverage", "coverage", "coverage"];
const VALID_ROLES = new Set(["water", "fire", "grass", "coverage", "random"]);
const EMPTY_STORED_TEAM_SNAPSHOT = Object.freeze({
  hasFullTeam: false,
  slots: Object.freeze(
    DEFAULT_SLOT_ROLES.map((role, slotIndex) =>
      Object.freeze({
        slotIndex,
        role,
        locked: false,
        isManual: false,
        activeSlug: null,
      }),
    ),
  ),
});
const storageMemoryCache = new Map();
const storageListeners = new Set();
let storageListenerAttached = false;
let cachedSnapshot = EMPTY_STORED_TEAM_SNAPSHOT;
let cachedSnapshotRawTeam = null;
let cachedSnapshotRawPending = null;

function notifyStorageListeners() {
  for (const listener of storageListeners) {
    listener();
  }
}

// Se o usuário alterar o time em outra aba, limpa o espelho em memória e avisa os componentes inscritos
function ensureStorageListener() {
  if (storageListenerAttached || typeof window === "undefined") {
    return;
  }
  storageListenerAttached = true;
  window.addEventListener("storage", (event) => {
    if (event.key === null) {
      storageMemoryCache.clear();
      notifyStorageListeners();
    } else if (event.key === STORAGE_KEY || event.key === PENDING_STORAGE_KEY) {
      storageMemoryCache.delete(event.key);
      notifyStorageListeners();
    }
  });
}

// Inscreve componentes de cliente para reagir a mudanças no time salvo sem quebrar a hidratação
export function subscribeStoredTeam(listener) {
  if (typeof window === "undefined") {
    return () => {};
  }
  ensureStorageListener();
  storageListeners.add(listener);
  return () => {
    storageListeners.delete(listener);
  };
}

// Retrato vazio estável usado no servidor e na primeira passagem de hidratação
export function getEmptyStoredTeamSnapshot() {
  return EMPTY_STORED_TEAM_SNAPSHOT;
}

// Lê do localStorage guardando uma cópia rápida na memória e protegendo contra modo privado
function readRawStorage(key) {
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

function writeRawStorage(key, value) {
  if (typeof window === "undefined") {
    return;
  }
  ensureStorageListener();

  try {
    window.localStorage.setItem(key, value);
    storageMemoryCache.set(key, value);
    notifyStorageListeners();
  } catch {
    // Ignora falhas quando o navegador bloqueia gravação ou está sem espaço
  }
}

function removeRawStorage(key) {
  if (typeof window === "undefined") {
    return;
  }
  ensureStorageListener();

  try {
    window.localStorage.removeItem(key);
    storageMemoryCache.delete(key);
    notifyStorageListeners();
  } catch {
    // Ignora falhas de acesso ao armazenamento do navegador
  }
}

function isValidGeneration(value) {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 9;
}

// Confere se o texto salvo no navegador está íntegro antes de restaurar o time
function parsePersistedState(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.options || !Array.isArray(parsed.slots)) {
      return null;
    }

    const { options } = parsed;
    if (!isValidGeneration(options.generation)) {
      return null;
    }

    const sanitizedOptions = {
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

    const sanitizedSlots = [];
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
        .filter((s) => typeof s === "string" && s.length > 0)
        .slice(0, 3);

      const safeSelected =
        typeof slot.selectedIndex === "number" &&
        slot.selectedIndex >= 0 &&
        slot.selectedIndex < Math.max(1, slugs.length)
          ? slot.selectedIndex
          : 0;

      const previousSlugs = Array.isArray(slot.previousRecommendationSlugs)
        ? slot.previousRecommendationSlugs
            .filter((s) => typeof s === "string" && s.length > 0)
            .slice(0, 3)
        : [];

      const safePreviousSelected =
        typeof slot.previousSelectedIndex === "number" &&
        slot.previousSelectedIndex >= 0 &&
        slot.previousSelectedIndex < Math.max(1, previousSlugs.length)
          ? slot.previousSelectedIndex
          : 0;

      const isManual = Boolean(slot.isManual);

      sanitizedSlots.push({
        slotIndex: slot.slotIndex,
        role: slot.role,
        locked: Boolean(slot.locked),
        isManual,
        selectedIndex: safeSelected,
        recommendationSlugs: slugs,
        ...(isManual && previousSlugs.length > 0
          ? {
              previousRecommendationSlugs: previousSlugs,
              previousSelectedIndex: safePreviousSelected,
            }
          : {}),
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

// Valida a lista leve de Pokémon enviados da Pokédex antes da primeira visita ao Team Builder
function parsePendingEntries(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.entries)) {
      return [];
    }

    const usedSlots = new Set();
    const usedSlugs = new Set();
    const sanitized = [];

    for (const item of parsed.entries) {
      if (
        !item ||
        typeof item.slotIndex !== "number" ||
        !Number.isInteger(item.slotIndex) ||
        item.slotIndex < 0 ||
        item.slotIndex >= 6 ||
        typeof item.slug !== "string"
      ) {
        continue;
      }
      const slug = item.slug.trim().toLowerCase();
      if (!slug || usedSlots.has(item.slotIndex) || usedSlugs.has(slug)) {
        continue;
      }
      usedSlots.add(item.slotIndex);
      usedSlugs.add(slug);
      sanitized.push({ slotIndex: item.slotIndex, slug });
    }

    return sanitized.toSorted((a, b) => a.slotIndex - b.slotIndex);
  } catch {
    return [];
  }
}

export function loadPendingTeamEntries() {
  const raw = readRawStorage(PENDING_STORAGE_KEY);
  if (!raw) {
    return [];
  }
  return parsePendingEntries(raw);
}

export function clearPendingTeamEntries() {
  removeRawStorage(PENDING_STORAGE_KEY);
}

// Escolhe o melhor slot livre respeitando o núcleo Water/Fire/Grass e os slots de cobertura
export function pickRecommendedSlotIndex(types = [], occupiedSlotIndices = new Set()) {
  if (types.includes("water") && !occupiedSlotIndices.has(0)) {
    return 0;
  }
  if (types.includes("fire") && !occupiedSlotIndices.has(1)) {
    return 1;
  }
  if (types.includes("grass") && !occupiedSlotIndices.has(2)) {
    return 2;
  }

  for (const idx of [3, 4, 5, 0, 1, 2]) {
    if (!occupiedSlotIndices.has(idx)) {
      return idx;
    }
  }

  return 3;
}

export function loadPersistedTeamState() {
  const raw = readRawStorage(STORAGE_KEY);
  if (!raw) {
    return null;
  }
  return parsePersistedState(raw);
}

// Salva apenas os campos essenciais (nomes curtos, opções e travas) para manter o registro leve
export function savePersistedTeamState(options, slots) {
  if (slots.length !== 6) {
    return;
  }

  const payload = {
    version: 1,
    options,
    slots: slots.map((slot) => {
      const isManual = Boolean(slot.isManual);
      const savedSlot = {
        slotIndex: slot.slotIndex,
        role: slot.role,
        locked: slot.locked,
        isManual,
        selectedIndex: slot.selectedIndex,
        recommendationSlugs: slot.recommendations.map((rec) => rec.slug),
      };
      if (
        isManual &&
        Array.isArray(slot.previousRecommendations) &&
        slot.previousRecommendations.length > 0
      ) {
        savedSlot.previousRecommendationSlugs = slot.previousRecommendations
          .map((rec) => rec.slug)
          .slice(0, 3);
        savedSlot.previousSelectedIndex = slot.previousSelectedIndex ?? 0;
      }
      return savedSlot;
    }),
    updatedAt: new Date().toISOString(),
  };

  writeRawStorage(STORAGE_KEY, JSON.stringify(payload));
  clearPendingTeamEntries();
}

export function clearPersistedTeamState() {
  removeRawStorage(STORAGE_KEY);
  clearPendingTeamEntries();
}

// Devolve um retrato enxuto dos 6 slots salvos com referência estável para uso no useSyncExternalStore
export function getStoredTeamSnapshot() {
  if (typeof window === "undefined") {
    return EMPTY_STORED_TEAM_SNAPSHOT;
  }

  const rawTeam = readRawStorage(STORAGE_KEY);
  const rawPending = readRawStorage(PENDING_STORAGE_KEY);

  if (rawTeam === cachedSnapshotRawTeam && rawPending === cachedSnapshotRawPending) {
    return cachedSnapshot;
  }

  cachedSnapshotRawTeam = rawTeam;
  cachedSnapshotRawPending = rawPending;

  const persisted = rawTeam ? parsePersistedState(rawTeam) : null;
  if (persisted) {
    cachedSnapshot = {
      hasFullTeam: true,
      slots: persisted.slots.map((slot) => ({
        slotIndex: slot.slotIndex,
        role: slot.role,
        locked: slot.locked,
        isManual: Boolean(slot.isManual),
        activeSlug: slot.recommendationSlugs[slot.selectedIndex] ?? null,
      })),
    };
    return cachedSnapshot;
  }

  const pending = rawPending ? parsePendingEntries(rawPending) : [];
  if (pending.length === 0) {
    cachedSnapshot = EMPTY_STORED_TEAM_SNAPSHOT;
    return cachedSnapshot;
  }

  const pendingBySlot = new Map(pending.map((entry) => [entry.slotIndex, entry.slug]));
  cachedSnapshot = {
    hasFullTeam: false,
    slots: DEFAULT_SLOT_ROLES.map((role, slotIndex) => {
      const activeSlug = pendingBySlot.get(slotIndex) ?? null;
      return {
        slotIndex,
        role,
        locked: activeSlug !== null,
        isManual: activeSlug !== null,
        activeSlug,
      };
    }),
  };
  return cachedSnapshot;
}

// Adiciona ou move um Pokémon diretamente para um slot salvo no navegador a partir da Pokédex
export function assignPokemonToStoredTeam(pokemon, targetSlotIndex) {
  const normalizedSlug = pokemon.slug.trim().toLowerCase();
  const persisted = loadPersistedTeamState();

  if (persisted) {
    const safeTarget =
      typeof targetSlotIndex === "number" && targetSlotIndex >= 0 && targetSlotIndex < 6
        ? targetSlotIndex
        : pickRecommendedSlotIndex(pokemon.types, new Set());

    const existingSlot = persisted.slots.find(
      (slot) => slot.recommendationSlugs[slot.selectedIndex] === normalizedSlug,
    );
    const targetSlot = persisted.slots[safeTarget];
    const previousTargetActiveSlug = targetSlot?.recommendationSlugs[targetSlot.selectedIndex];

    const updatedSlots = persisted.slots.map((slot) => {
      if (slot.slotIndex === safeTarget) {
        const previousRecommendationSlugs = slot.isManual
          ? (slot.previousRecommendationSlugs ?? [])
          : slot.recommendationSlugs;
        const previousSelectedIndex = slot.isManual
          ? (slot.previousSelectedIndex ?? 0)
          : slot.selectedIndex;

        return {
          ...slot,
          isManual: true,
          locked: true,
          selectedIndex: 0,
          recommendationSlugs: [normalizedSlug],
          ...(previousRecommendationSlugs.length > 0
            ? {
                previousRecommendationSlugs,
                previousSelectedIndex,
              }
            : {}),
        };
      }

      // Se o Pokémon já estava em outro slot, troca o ocupante para não duplicar no time
      if (existingSlot && slot.slotIndex === existingSlot.slotIndex) {
        if (previousTargetActiveSlug && previousTargetActiveSlug !== normalizedSlug) {
          const otherSlugs = slot.recommendationSlugs.filter(
            (slug) => slug !== normalizedSlug && slug !== previousTargetActiveSlug,
          );
          return {
            ...slot,
            selectedIndex: 0,
            recommendationSlugs: slot.isManual
              ? [previousTargetActiveSlug]
              : [previousTargetActiveSlug, ...otherSlugs].slice(0, 3),
          };
        }
      }

      return slot;
    });

    const payload = {
      version: 1,
      options: persisted.options,
      slots: updatedSlots,
      updatedAt: new Date().toISOString(),
    };
    writeRawStorage(STORAGE_KEY, JSON.stringify(payload));

    return {
      slotIndex: safeTarget,
      snapshot: getStoredTeamSnapshot(),
    };
  }

  const currentPending = loadPendingTeamEntries();
  const occupiedSlots = new Set(currentPending.map((entry) => entry.slotIndex));
  const resolvedSlotIndex =
    typeof targetSlotIndex === "number" && targetSlotIndex >= 0 && targetSlotIndex < 6
      ? targetSlotIndex
      : pickRecommendedSlotIndex(pokemon.types, occupiedSlots);

  const nextEntries = currentPending.filter(
    (entry) => entry.slug !== normalizedSlug && entry.slotIndex !== resolvedSlotIndex,
  );
  nextEntries.push({ slotIndex: resolvedSlotIndex, slug: normalizedSlug });
  nextEntries.sort((a, b) => a.slotIndex - b.slotIndex);

  writeRawStorage(
    PENDING_STORAGE_KEY,
    JSON.stringify({
      version: 1,
      entries: nextEntries,
    }),
  );

  return {
    slotIndex: resolvedSlotIndex,
    snapshot: getStoredTeamSnapshot(),
  };
}
