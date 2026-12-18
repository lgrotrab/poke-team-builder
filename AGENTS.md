# Pokédex Team Builder

## Propósito

Aplicação web de Pokédex (Gerações 1 a 9, linha principal, incluindo formas regionais) combinada com um Team Builder estratégico para montagem de times de 6 Pokémon com análise de cobertura de tipos, fraquezas e estatísticas em tempo real.

## Stack

- **Framework:** Next.js (App Router) + React + JavaScript (ES Modules, `.js` / `.jsx`)
- **Estilização:** Tailwind CSS
- **Ícones:** `lucide-react`
- **Banco de dados:** PostgreSQL 19 (`pg` + `JSONB` com compressão TOAST `lz4`, ambiente local via Docker Compose em `compose.yaml`)
- **Fonte de dados:** PokéAPI v2 (`https://pokeapi.co/api/v2`), sincronizada para o PostgreSQL via `npm run sync:pokeapi`
- **Qualidade e Testes:** ESLint (flat config), Prettier (`eslint-config-prettier` + `prettier-plugin-tailwindcss`), Vitest e Playwright

## Arquitetura de Pastas

```text
app/          # Rotas Next.js App Router, layout raiz (cabeçalho/rodapé), estilos globais e rotas de API
components/   # Componentes de UI compartilhados na raiz e agrupados em pokedex/ e team-builder/
db/           # Schema PostgreSQL (schema.sql) e massa fictícia para testes isolados (seed-fake.sql)
lib/          # Regras puras, acesso ao banco PostgreSQL (com pool e cache) e hooks de cliente
tests/        # Testes automatizados: unit/ (TDD rápido), *.test.js (E2E da API com PostgreSQL real) e ui/ (Playwright)
```

## Convenções de Idioma e Domínio

- **Interface (UI):** Português do Brasil (`pt-BR`) em todos os textos, rótulos, mensagens e acessibilidade.
- **Dados de Pokémon:** Mantidos no idioma original da PokéAPI em inglês (`types`, `moves`, `abilities`, nomes de Pokémon e formas).
- **Comentários:** Escritos em português simples nos trechos relevantes, explicando o que está sendo feito sem jargões técnicos desnecessários.
- **Tema Visual:** Inspirado na Pokédex clássica (vermelho principal com detalhes em azul, amarelo e verde).

## Padrões de Código e Performance

- Manter o código enxuto, legível e sem complexidade desnecessária.
- Seguir integralmente a skill `.agents/skills/vercel-react-best-practices/SKILL.md`:
  - **Sem esperas em sequência:** Buscar dados independentes ao mesmo tempo com `Promise.all`.
  - **Pacote leve:** Evitar arquivos `index.js` que re-exportam tudo; importar diretamente do arquivo de origem e carregar componentes pesados (como modais) sob demanda com `next/dynamic`.
  - **Cache em camadas:** Reaproveitar respostas no servidor (`use cache` + `React.cache()`) e na memória com tempo de validade, evitando pedidos repetidos à PokéAPI.
  - **Renderização eficiente:** Calcular valores derivados direto na renderização (evitar `useEffect` para isso), usar ternários em renderização condicional e salvar apenas dados essenciais e versionados no `localStorage`.
- **Fluxo TDD (Test-Driven Development):** Novas regras de negócio e correções devem priorizar funções puras em `lib/` dirigidas por testes unitários em `tests/unit/`, usando `npm run test:watch` (ciclo rápido sem build/servidor) e `npm run test:unit` (executado também no `pre-commit` do Husky).
- **Testes E2E obrigatórios para endpoints da API:** Todo endpoint criado em `app/api/**/route.js` deve ter seu teste E2E correspondente em `tests/api-e2e.test.js` executando contra o servidor da aplicação e o banco de dados PostgreSQL 19 real (Docker Compose local / serviço `postgres:19` no CI), sem mocks.
- **Jornadas críticas de UI (Playwright):** Os fluxos principais do navegador ficam em `tests/ui/` e são validados em Chromium desktop com `npm run test:ui` (e em job separado no CI).
- **Qualidade obrigatória:** Todo código deve passar em `npm test` (build + unitários + E2E) e `npm run build` antes de concluir qualquer alteração. Lint, formatação e `npm run test:unit` ficam sob responsabilidade do Husky + `lint-staged` no `git commit` (não rodar `npm run lint` nem `npm run format:check` automaticamente, apenas se solicitado).

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
