import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AsyncCache, LruCache } from "@/lib/lru-cache";

describe("cache em memória (LruCache e AsyncCache)", () => {
  it("remove o item mais antigo sem uso quando o limite máximo é atingido", () => {
    const cache = new LruCache({ maxEntries: 2, defaultTtlMs: 60_000 });
    cache.set("a", 1);
    cache.set("b", 2);

    // Acessa "a" para torná-lo recente; assim "b" passa a ser o mais antigo sem uso
    assert.equal(cache.get("a"), 1);

    cache.set("c", 3);
    assert.equal(cache.get("b"), undefined);
    assert.equal(cache.get("a"), 1);
    assert.equal(cache.get("c"), 3);
  });

  it("descarta automaticamente itens cujo prazo de validade já venceu", async () => {
    const cache = new LruCache({ maxEntries: 5, defaultTtlMs: 15 });
    cache.set("temporario", "ok");
    assert.equal(cache.get("temporario"), "ok");

    await new Promise((resolve) => setTimeout(resolve, 25));
    assert.equal(cache.get("temporario"), undefined);
  });

  it("compartilha a mesma busca quando duas chamadas pedem o mesmo item ao mesmo tempo", async () => {
    const cache = new AsyncCache({ maxEntries: 10, defaultTtlMs: 60_000 });
    let calls = 0;

    const loader = async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 15));
      return "pikachu";
    };

    const [first, second] = await Promise.all([
      cache.getOrLoad("pokemon:25", loader),
      cache.getOrLoad("pokemon:25", loader),
    ]);

    assert.equal(first, "pikachu");
    assert.equal(second, "pikachu");
    assert.equal(calls, 1);

    // Uma terceira chamada depois de pronto também não dispara nova busca
    const third = await cache.getOrLoad("pokemon:25", loader);
    assert.equal(third, "pikachu");
    assert.equal(calls, 1);
  });
});
