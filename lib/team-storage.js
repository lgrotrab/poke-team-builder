// Chave com versão para salvar o time no navegador sem quebrar dados antigos no futuro
const STORAGE_VERSION = "v1";
const STORAGE_KEY = `pokedex-team-builder:${STORAGE_VERSION}`;

const VALID_ROLES = new Set(["water", "fire", "grass", "coverage", "random"]);
const storageMemoryCache = new Map();
let storageListenerAttached = false;

// Se o usuário alterar o time em outra aba, limpa o espelho em memória para ler o valor novo
function ensureStorageListener() {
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

export function clearPersistedTeamState() {
  removeRawStorage(STORAGE_KEY);
}
