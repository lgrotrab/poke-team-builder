import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AsyncCache, LruCache } from "@/lib/lru-cache";
import { mapWithConcurrency } from "@/lib/pokeapi";

// Cria um ambiente mínimo de window/localStorage em memória para testar lib/team-storage em Node
function installMockBrowserWindow({ throwOnAccess = false } = {}) {
  const store = new Map();
  const listeners = new Map();

  const localStorage = {
    getItem(key) {
      if (throwOnAccess) {
        throw new Error("Storage bloqueado");
      }
      return store.has(key) ? store.get(key) : null;
    },
    setItem(key, value) {
      if (throwOnAccess) {
        throw new Error("Quota excedida");
      }
      store.set(key, String(value));
    },
    removeItem(key) {
      if (throwOnAccess) {
        throw new Error("Storage bloqueado");
      }
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };

  const mockWindow = {
    localStorage,
    addEventListener(type, fn) {
      if (!listeners.has(type)) {
        listeners.set(type, new Set());
      }
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
    dispatchStorageEvent(key) {
      for (const fn of listeners.get("storage") ?? []) {
        fn({ key });
      }
    },
  };

  vi.stubGlobal("window", mockWindow);
  return { mockWindow, store };
}

function makeSixSlots() {
  const roles = ["water", "fire", "grass", "coverage", "coverage", "coverage"];
  const slugs = ["blastoise", "charizard", "venusaur", "snorlax", "gengar", "dragonite"];

  return roles.map((role, slotIndex) => ({
    slotIndex,
    role,
    locked: slotIndex === 0,
    isManual: false,
    selectedIndex: 0,
    recommendations: [{ slug: slugs[slotIndex] }, { slug: `alt-${slotIndex}` }],
  }));
}

describe("persistência do time no cliente (lib/team-storage)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("escolhe o slot recomendado respeitando o núcleo Water/Fire/Grass e slots ocupados", async () => {
    const storage = await import("@/lib/team-storage");

    expect(storage.pickRecommendedSlotIndex(["water"], new Set())).toBe(0);
    expect(storage.pickRecommendedSlotIndex(["fire"], new Set())).toBe(1);
    expect(storage.pickRecommendedSlotIndex(["grass"], new Set())).toBe(2);
    // Quando o slot do tipo já está ocupado, cai para os slots de cobertura (3, 4, 5)
    expect(storage.pickRecommendedSlotIndex(["water"], new Set([0]))).toBe(3);
    expect(storage.pickRecommendedSlotIndex(["electric"], new Set([3, 4]))).toBe(5);
    // Se todos os 6 slots estiverem ocupados, retorna o slot padrão 3
    expect(storage.pickRecommendedSlotIndex(["electric"], new Set([0, 1, 2, 3, 4, 5]))).toBe(3);
  });

  it("salva e restaura o time completo com opções, travas e recomendações anteriores", async () => {
    installMockBrowserWindow();
    const storage = await import("@/lib/team-storage");

    const options = {
      mode: "optimized",
      generation: 1,
      onlyNewInGeneration: false,
      includeSpecial: false,
      limitOneStarter: true,
      fixedStarterSlug: "charmander",
    };
    const slots = makeSixSlots();
    slots[3] = {
      ...slots[3],
      isManual: true,
      locked: true,
      recommendations: [{ slug: "pikachu" }],
      previousRecommendations: [{ slug: "snorlax" }, { slug: "lapras" }],
      previousSelectedIndex: 1,
    };

    storage.savePersistedTeamState(options, slots);
    const restored = storage.loadPersistedTeamState();

    expect(restored).not.toBeNull();
    expect(restored.version).toBe(1);
    expect(restored.options).toEqual(options);
    expect(restored.slots).toHaveLength(6);
    expect(restored.slots[3]).toMatchObject({
      isManual: true,
      locked: true,
      recommendationSlugs: ["pikachu"],
      previousRecommendationSlugs: ["snorlax", "lapras"],
      previousSelectedIndex: 1,
    });
  });

  it("descarta com segurança dados corrompidos, versão incompatível ou navegador em modo privado", async () => {
    const { store } = installMockBrowserWindow();
    const storage = await import("@/lib/team-storage");

    store.set("pokedex-team-builder:v1", "{json-quebrado");
    expect(storage.loadPersistedTeamState()).toBeNull();

    // Versão antiga ou geração inválida devem ser rejeitadas
    vi.resetModules();
    const storage2 = await import("@/lib/team-storage");
    store.set(
      "pokedex-team-builder:v1",
      JSON.stringify({ version: 2, options: { generation: 1 }, slots: [] }),
    );
    expect(storage2.loadPersistedTeamState()).toBeNull();

    // Modo privado (localStorage lança erro): não pode lançar exceção
    vi.resetModules();
    installMockBrowserWindow({ throwOnAccess: true });
    const privateStorage = await import("@/lib/team-storage");
    expect(privateStorage.loadPersistedTeamState()).toBeNull();
    expect(privateStorage.loadPendingTeamEntries()).toEqual([]);
    expect(() =>
      privateStorage.savePersistedTeamState({ generation: 1 }, makeSixSlots()),
    ).not.toThrow();
  });

  it("gerencia fila pending, troca de slot sem duplicar e invalidação via evento storage", async () => {
    const { mockWindow, store } = installMockBrowserWindow();
    const storage = await import("@/lib/team-storage");

    // 1. Antes de existir um time salvo, adições da Pokédex entram na fila pending
    const pendingRes = storage.assignPokemonToStoredTeam({ slug: "Pikachu", types: ["electric"] });
    expect(pendingRes.slotIndex).toBe(3);
    expect(pendingRes.snapshot.hasFullTeam).toBe(false);
    expect(pendingRes.snapshot.slots[3].activeSlug).toBe("pikachu");

    // Estabilidade referencial exigida pelo useSyncExternalStore quando nada mudou
    expect(storage.getStoredTeamSnapshot()).toBe(pendingRes.snapshot);

    // 2. Salvar um time completo limpa a fila pending automaticamente
    storage.savePersistedTeamState(
      {
        mode: "optimized",
        generation: 1,
        onlyNewInGeneration: false,
        includeSpecial: false,
        limitOneStarter: true,
        fixedStarterSlug: null,
      },
      makeSixSlots(),
    );
    expect(storage.loadPendingTeamEntries()).toEqual([]);

    // 3. Mover um Pokémon que já está no time (charizard no slot 1) para o slot 4 troca os ocupantes sem duplicar
    const moved = storage.assignPokemonToStoredTeam({ slug: "charizard", types: ["fire"] }, 4);
    expect(moved.snapshot.slots[4].activeSlug).toBe("charizard");
    expect(moved.snapshot.slots[1].activeSlug).toBe("gengar");
    const activeSlugs = moved.snapshot.slots.map((slot) => slot.activeSlug);
    expect(new Set(activeSlugs).size).toBe(6);

    // 4. Alteração externa em outra aba dispara listener e atualiza o snapshot
    const listener = vi.fn();
    const unsubscribe = storage.subscribeStoredTeam(listener);
    store.delete("pokedex-team-builder:v1");
    mockWindow.dispatchStorageEvent("pokedex-team-builder:v1");

    expect(listener).toHaveBeenCalledTimes(1);
    expect(storage.getStoredTeamSnapshot()).toBe(storage.getEmptyStoredTeamSnapshot());
    unsubscribe();
  });
});

describe("cache LRU/Async e controle de concorrência (lib/lru-cache + lib/pokeapi)", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("expira entradas após o TTL e remove o item menos usado recentemente (LRU)", () => {
    vi.useFakeTimers();
    const cache = new LruCache({ maxEntries: 2, defaultTtlMs: 1_000 });

    cache.set("a", 1);
    cache.set("b", 2);
    // Acessar "a" promove "a" para mais recente, tornando "b" o candidato à remoção
    expect(cache.get("a")).toBe(1);

    cache.set("c", 3);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);

    vi.advanceTimersByTime(1_001);
    expect(cache.get("a")).toBeUndefined();
    expect(cache.has("c")).toBe(false);
  });

  it("deduplica chamadas simultâneas no AsyncCache e limpa inFlight após erro", async () => {
    const cache = new AsyncCache({ maxEntries: 10, defaultTtlMs: 5_000 });
    let resolveFirst;
    const loader = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveFirst = resolve;
        }),
    );

    const p1 = cache.getOrLoad("k1", loader);
    const p2 = cache.getOrLoad("k1", loader);
    expect(loader).toHaveBeenCalledTimes(1);

    resolveFirst("valor");
    expect(await Promise.all([p1, p2])).toEqual(["valor", "valor"]);

    // Nova chamada reutiliza o cache sem disparar loader
    expect(await cache.getOrLoad("k1", loader)).toBe("valor");
    expect(loader).toHaveBeenCalledTimes(1);

    // Quando o loader falha, a chave não pode ficar presa em inFlight
    const failingLoader = vi.fn().mockRejectedValueOnce(new Error("falha temporária"));
    await expect(cache.getOrLoad("k2", failingLoader)).rejects.toThrow("falha temporária");

    const retryLoader = vi.fn().mockResolvedValueOnce("recuperado");
    expect(await cache.getOrLoad("k2", retryLoader)).toBe("recuperado");
  });

  it("preserva ordem dos resultados e respeita o limite de concorrência em mapWithConcurrency", async () => {
    expect(await mapWithConcurrency([], 4, vi.fn())).toEqual([]);

    let activeCount = 0;
    let maxObserved = 0;

    const items = [30, 10, 25, 5, 15, 20];
    const results = await mapWithConcurrency(items, 2, async (delayMs, index) => {
      activeCount += 1;
      maxObserved = Math.max(maxObserved, activeCount);
      await new Promise((resolve) => setTimeout(resolve, delayMs));
      activeCount -= 1;
      return `${index}:${delayMs}`;
    });

    expect(maxObserved).toBeLessThanOrEqual(2);
    expect(results).toEqual(["0:30", "1:10", "2:25", "3:5", "4:15", "5:20"]);
  });
});
