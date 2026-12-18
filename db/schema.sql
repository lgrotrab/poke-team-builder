-- Schema PostgreSQL 19 equivalente ao banco local data/pokeapi.sqlite
-- Os payloads usam JSONB nativo (com compressão TOAST lz4 padrão do PostgreSQL 19),
-- eliminando a necessidade de Brotli manual e permitindo consultas diretas nos campos JSON.

BEGIN;

-- Metadados da última sincronização ou carga de testes
CREATE TABLE IF NOT EXISTS sync_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Catálogo de recursos disponíveis em /api/data/<name>
-- Recursos singleton (ex.: "meta") guardam o payload diretamente aqui;
-- coleções guardam seus registros na tabela "entries".
CREATE TABLE IF NOT EXISTS resources (
  name TEXT PRIMARY KEY,
  is_singleton BOOLEAN NOT NULL DEFAULT FALSE,
  record_count INTEGER NOT NULL DEFAULT 0,
  payload JSONB,
  CONSTRAINT chk_resources_singleton_payload CHECK (
    (is_singleton = TRUE AND record_count = 0 AND payload IS NOT NULL)
    OR (is_singleton = FALSE AND record_count >= 0 AND payload IS NULL)
  )
);

-- Registros individuais de cada recurso (ex.: pokemon/25, evolution-chain/10, move-ailment/-1)
-- Observações importantes herdadas dos dados reais da PokéAPI:
-- - "id" aceita valores negativos (ex.: move-ailment/-1) e altos (formas regionais > 10000).
-- - "slug" pode ser NULL (ex.: evolution-chain, machine, characteristic).
-- - "slug" não é único por recurso (ex.: item "roseli-berry" existe em dois IDs);
--   consultas por slug resolvem de forma determinística pelo menor ID.
CREATE TABLE IF NOT EXISTS entries (
  resource TEXT NOT NULL REFERENCES resources (name) ON DELETE CASCADE,
  id INTEGER NOT NULL,
  slug TEXT,
  payload JSONB NOT NULL,
  PRIMARY KEY (resource, id)
);

-- Índice parcial composto para acelerar consultas por slug com desempate ordenado pelo menor ID
CREATE INDEX IF NOT EXISTS idx_entries_resource_slug_id
  ON entries (resource, slug, id)
  WHERE slug IS NOT NULL;

-- Sub-recursos vinculados a um registro pai (ex.: pokemon/25/encounters)
CREATE TABLE IF NOT EXISTS subresources (
  resource TEXT NOT NULL,
  parent_id INTEGER NOT NULL,
  subresource TEXT NOT NULL,
  payload JSONB NOT NULL,
  PRIMARY KEY (resource, parent_id, subresource),
  CONSTRAINT fk_subresources_parent_entry
    FOREIGN KEY (resource, parent_id)
    REFERENCES entries (resource, id)
    ON DELETE CASCADE
);

COMMIT;
