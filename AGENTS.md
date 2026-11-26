# Pokédex Team Builder

## Propósito

Aplicação web de Pokédex (Gerações 1 a 9, linha principal, incluindo formas regionais) combinada com um Team Builder estratégico para montagem de times de 6 Pokémon com análise de cobertura de tipos, fraquezas e estatísticas em tempo real.

## Stack

- **Framework:** Next.js (App Router) + React + TypeScript (`strict: true`)
- **Estilização:** Tailwind CSS
- **Ícones:** `lucide-react`
- **Fonte de dados:** PokéAPI v2 (`https://pokeapi.co/api/v2`)
- **Qualidade:** ESLint (flat config) + Prettier (`eslint-config-prettier` + `prettier-plugin-tailwindcss`)

## Arquitetura de Pastas

```text
src/
  app/          # Rotas Next.js App Router, layouts, estilos globais e API routes
  components/   # Componentes de UI reutilizáveis (layout, pokedex, team-builder, ui)
  services/     # Integração com a PokéAPI, mapeadores e camada de cache
  lib/          # Utilitários puros (cache LRU, tabela de tipos, regras de geração, algoritmo do Team Builder)
  types/        # Tipagens TypeScript (contratos da PokéAPI, modelos de domínio e Team Builder)
  hooks/        # Hooks customizados de cliente (filtros, persistência em localStorage, busca)
```

## Convenções de Idioma e Domínio

- **Interface (UI):** Português do Brasil (`pt-BR`) em todos os textos, rótulos, mensagens e acessibilidade.
- **Dados de Pokémon:** Mantidos no idioma original da PokéAPI em inglês (`types`, `moves`, `abilities`, nomes de Pokémon e formas).
- **Tema Visual:** Inspirado na Pokédex clássica (vermelho principal com detalhes em azul, amarelo e verde).

## Padrões de Código e Performance

- Seguir integralmente a skill `.agents/skills/vercel-react-best-practices/SKILL.md`:
  - **Sem waterfalls:** Paralelizar chamadas independentes com `Promise.all` e encadear buscas aninhadas por item em paralelo.
  - **Bundle enxuto:** Evitar barrel files (`index.ts` re-exportando módulos); importar diretamente do arquivo de origem e usar carregamento dinâmico (`next/dynamic`) para componentes pesados (ex.: modais).
  - **Cache em camadas:** Deduplicação por requisição com `React.cache()` no servidor, cache LRU em memória com TTL e deduplicação de requisições em voo (`in-flight`) para a PokéAPI.
  - **Serialização mínima:** Enviar apenas os campos necessários de Server Components para Client Components.
  - **Renderização eficiente:** Derivar estado no render (evitar `useEffect` para dados derivados), usar ternários em renderização condicional e versionar dados persistidos em `localStorage`.
- **Qualidade obrigatória:** Todo código deve passar em `npm run typecheck`, `npm run lint` e `npm run format:check` antes de concluir qualquer etapa.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
