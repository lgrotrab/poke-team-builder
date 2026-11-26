import { AsyncCache } from "@/lib/lru-cache";

export const POKEAPI_BASE_URL = "https://pokeapi.co/api/v2";

const DEFAULT_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_RETRIES = 2;

const rawResponseCache = new AsyncCache<unknown>({
  maxEntries: 2500,
  defaultTtlMs: DEFAULT_CACHE_TTL_MS,
});

export class PokeApiError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(message: string, status: number, url: string) {
    super(message);
    this.name = "PokeApiError";
    this.status = status;
    this.url = url;
  }
}

function normalizeUrl(endpointOrUrl: string): string {
  if (endpointOrUrl.startsWith("http://") || endpointOrUrl.startsWith("https://")) {
    return endpointOrUrl;
  }
  const normalizedPath = endpointOrUrl.startsWith("/") ? endpointOrUrl : `/${endpointOrUrl}`;
  return `${POKEAPI_BASE_URL}${normalizedPath}`;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || (status >= 500 && status <= 599);
}

async function delay(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry<T>(url: string, attempt = 0): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      if (isRetryableStatus(response.status) && attempt < MAX_RETRIES) {
        await delay(250 * (attempt + 1));
        return fetchJsonWithRetry<T>(url, attempt + 1);
      }

      throw new PokeApiError(
        `Falha ao consultar a PokéAPI (${response.status}): ${url}`,
        response.status,
        url,
      );
    }

    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof PokeApiError) {
      throw error;
    }

    if (attempt < MAX_RETRIES) {
      await delay(250 * (attempt + 1));
      return fetchJsonWithRetry<T>(url, attempt + 1);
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

/**
 * Fetches a PokéAPI resource with LRU + TTL caching and in-flight deduplication.
 */
export async function fetchPokeApi<T>(
  endpointOrUrl: string,
  options?: { ttlMs?: number },
): Promise<T> {
  const url = normalizeUrl(endpointOrUrl);
  const result = await rawResponseCache.getOrLoad(
    url,
    () => fetchJsonWithRetry<T>(url),
    options?.ttlMs,
  );
  return result as T;
}

/**
 * Executes async tasks in parallel with a bounded concurrency window to
 * eliminate sequential waterfalls without flooding PokéAPI.
 */
export async function mapWithConcurrency<TInput, TOutput>(
  items: readonly TInput[],
  concurrency: number,
  mapper: (item: TInput, index: number) => Promise<TOutput>,
): Promise<TOutput[]> {
  if (items.length === 0) {
    return [];
  }

  const limit = Math.max(1, Math.min(concurrency, items.length));
  const results = new Array<TOutput>(items.length);
  let nextIndex = 0;

  async function worker(): Promise<void> {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await mapper(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return results;
}

export function clearPokeApiCache(): void {
  rawResponseCache.clear();
}
