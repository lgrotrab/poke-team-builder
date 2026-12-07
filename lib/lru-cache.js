// Guarda dados na memória por um tempo limitado para evitar repetir buscas caras.
// Quando o limite de itens é atingido, o item mais antigo sem uso é removido automaticamente.
export class LruCache {
  constructor({ maxEntries, defaultTtlMs }) {
    this.store = new Map();
    this.maxEntries = maxEntries;
    this.defaultTtlMs = defaultTtlMs;
  }

  get(key) {
    const entry = this.store.get(key);
    if (!entry) {
      return undefined;
    }

    // Se o prazo de validade venceu, apaga o item e trata como não encontrado
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return undefined;
    }

    // Move o item para o final da lista interna para marcá-lo como usado recentemente
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key, value, ttlMs = this.defaultTtlMs) {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      // Remove o primeiro item da fila, que é o que está há mais tempo sem uso
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  has(key) {
    return this.get(key) !== undefined;
  }

  delete(key) {
    return this.store.delete(key);
  }

  clear() {
    this.store.clear();
  }

  get size() {
    return this.store.size;
  }
}

// Além de guardar resultados prontos na memória, compartilha a mesma busca
// caso várias partes do site peçam o mesmo dado ao mesmo tempo.
export class AsyncCache {
  constructor(options) {
    this.cache = new LruCache(options);
    this.inFlight = new Map();
  }

  async getOrLoad(key, loader, ttlMs) {
    const cached = this.cache.get(key);
    if (cached !== undefined) {
      return cached;
    }

    // Se já existe uma busca em andamento para esta mesma chave, reaproveita a espera
    const pending = this.inFlight.get(key);
    if (pending) {
      return pending;
    }

    const promise = loader()
      .then((value) => {
        this.cache.set(key, value, ttlMs);
        return value;
      })
      .finally(() => {
        this.inFlight.delete(key);
      });

    this.inFlight.set(key, promise);
    return promise;
  }

  get(key) {
    return this.cache.get(key);
  }

  set(key, value, ttlMs) {
    this.cache.set(key, value, ttlMs);
  }

  delete(key) {
    this.cache.delete(key);
  }

  clear() {
    this.cache.clear();
    this.inFlight.clear();
  }
}
