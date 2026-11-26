import { AsyncCache } from "@/lib/lru-cache";

export const POKEAPI_BASE_URL = "https://pokeapi.co/api/v2";

// Tempo padrão que cada resposta da PokéAPI fica guardada na memória (6 horas)
const DEFAULT_CACHE_TTL_MS = 1000 * 60 * 60 * 6;
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_RETRIES = 2;

const rawResponseCache = new AsyncCache({
  maxEntries: 2500,
  defaultTtlMs: DEFAULT_CACHE_TTL_MS,
});

// Erro personalizado para identificar rapidamente falhas ao consultar a PokéAPI
export class PokeApiError extends Error {
  constructor(message, status, url) {
    super(message);
    this.name = "PokeApiError";
    this.status = status;
    this.url = url;
  }
}

function normalizeUrl(endpointOrUrl) {
  if (endpointOrUrl.startsWith("http://") || endpointOrUrl.startsWith("https://")) {
    return endpointOrUrl;
  }
  const normalizedPath = endpointOrUrl.startsWith("/") ? endpointOrUrl : `/${endpointOrUrl}`;
  return `${POKEAPI_BASE_URL}${normalizedPath}`;
}

// Só vale a pena tentar de novo quando o erro é temporário (limite de acessos ou instabilidade)
function isRetryableStatus(status) {
  return status === 429 || (status >= 500 && status <= 599);
}

async function delay(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

// Faz a chamada para a PokéAPI com limite de tempo e até 2 novas tentativas se houver instabilidade
async function fetchJsonWithRetry(url, attempt = 0) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });

    if (!response.ok) {
      if (isRetryableStatus(response.status) && attempt < MAX_RETRIES) {
        await delay(250 * (attempt + 1));
        return fetchJsonWithRetry(url, attempt + 1);
      }

      throw new PokeApiError(
        `Falha ao consultar a PokéAPI (${response.status}): ${url}`,
        response.status,
        url,
      );
    }

    return await response.json();
  } catch (error) {
    if (error instanceof PokeApiError) {
      throw error;
    }

    if (attempt < MAX_RETRIES) {
      await delay(250 * (attempt + 1));
      return fetchJsonWithRetry(url, attempt + 1);
    }

    throw new PokeApiError(
      `Erro de rede ao consultar a PokéAPI: ${error instanceof Error ? error.message : String(error)}`,
      0,
      url,
    );
  } finally {
    clearTimeout(timeoutId);
  }
}

// Busca dados na PokéAPI reaproveitando o que já foi consultado recentemente
export async function fetchPokeApi(endpointOrUrl, options) {
  const url = normalizeUrl(endpointOrUrl);
  return rawResponseCache.getOrLoad(url, () => fetchJsonWithRetry(url), options?.ttlMs);
}

// Processa vários itens ao mesmo tempo, mas limita quantas chamadas rodam juntas
// para manter o carregamento rápido sem sobrecarregar a PokéAPI
export async function mapWithConcurrency(items, concurrency, mapper) {
  if (items.length === 0) {
    return [];
  }

  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

export function clearPokeApiCache() {
  rawResponseCache.clear();
}
