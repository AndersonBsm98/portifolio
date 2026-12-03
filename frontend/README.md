# Frontend Nocturne (V1)

SPA em React + TypeScript sobre Vite, com React Router v7 em modo biblioteca
(spec `specs/002-portfolio-frontend/`, plano em `plan.md`). Execução local e validação:
[`specs/002-portfolio-frontend/quickstart.md`](../specs/002-portfolio-frontend/quickstart.md).

```powershell
cd D:\portifolio\frontend
npm install
Copy-Item .env.example .env   # opcional: o vite.config.ts aplica os mesmos padrões
npm run dev                   # http://localhost:5173 (porta fixa, CORS do backend)
```

## Scripts

| Script | O que faz |
|--------|-----------|
| `dev` | Dev server do Vite em `http://localhost:5173` (`strictPort`) |
| `build` | `check:tokens` (prebuild) → `tsc --noEmit` → `vite build` (com CSP) → `sitemap.xml`/`robots.txt` em `dist/` |
| `preview` | Serve `dist/` com *SPA fallback* |
| `test` | Vitest (`tests/unit`) |
| `test:e2e` | Playwright em modo mock (Chromium, Firefox, WebKit) |
| `test:e2e:real` / `test:contract` | Playwright contra o backend local (`E2E_API=real`, `VITE_API_MODE=http`) |
| `test:a11y` / `test:visual` | axe e comparação visual com o protótipo |
| `check:tokens` | Portão de tokens (`scripts/check-tokens.mjs`) |
| `check:content` | Portão de conteúdo (`scripts/check-content.mjs`, tarefa T039) |

Ativos extraídos do protótipo: `node scripts/extract-assets.mjs` (ver `public/README.md`).

## Dependências e justificativas

Somente as aprovadas no `plan.md` (Technical Context). Avaliação completa em
[research.md §1](../specs/002-portfolio-frontend/research.md#1-avaliação-da-stack-proposta-no-briefing).

### Runtime

| Pacote | Por quê |
|--------|---------|
| `react`, `react-dom` | Componentes únicos (Princípio II) e ecossistema de testes ([research §1](../specs/002-portfolio-frontend/research.md#1-avaliação-da-stack-proposta-no-briefing)) |
| `react-router` (v7, modo biblioteca) | URL limpa por página e por projeto, voltar/avançar, SPA sem renderização em Node, PF-02 ([research §2](../specs/002-portfolio-frontend/research.md#2-roteamento-e-renderização-pf-02-decidida)) |
| `react-markdown` | Apresentação e especificação técnica em Markdown **sem HTML** ([research §6](../specs/002-portfolio-frontend/research.md#6-markdown-seguro)) |
| `remark-gfm` | Tabelas e listas de tarefas do GFM na especificação técnica ([research §6](../specs/002-portfolio-frontend/research.md#6-markdown-seguro)) |

### Desenvolvimento

| Pacote | Por quê |
|--------|---------|
| `typescript` (5.x) | Tipos espelham o contrato REST ([research §1](../specs/002-portfolio-frontend/research.md#1-avaliação-da-stack-proposta-no-briefing)) |
| `vite`, `@vitejs/plugin-react` | Build estático e dev server; o plugin compila JSX/Fast Refresh ([research §1](../specs/002-portfolio-frontend/research.md#1-avaliação-da-stack-proposta-no-briefing)) |
| `vitest`, `jsdom` | Testes de unidade e componentes integrados ao Vite ([research §12](../specs/002-portfolio-frontend/research.md#12-estratégia-de-testes)) |
| `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom` | Testes de componentes pelo comportamento acessível ([research §12](../specs/002-portfolio-frontend/research.md#12-estratégia-de-testes)) |
| `@playwright/test` | E2E (mock e real), visual, medição do vídeo; também roda `scripts/extract-assets.mjs` ([research §12](../specs/002-portfolio-frontend/research.md#12-estratégia-de-testes)) |
| `@axe-core/playwright` | Portão de acessibilidade ([research §12](../specs/002-portfolio-frontend/research.md#12-estratégia-de-testes)) |
| `lighthouse` | Medição do portão de performance, só CLI ([research §12](../specs/002-portfolio-frontend/research.md#12-estratégia-de-testes)) |
| `@types/react`, `@types/react-dom`, `@types/node` | Somente declarações de tipo (sem código em runtime), exigidas pelo `tsc` em modo `strict` para React 19 e para os arquivos de configuração em Node |

Não adotados (research §3–5, §7–8, §11): Tailwind CSS, Motion, Lucide React, Axios, store global,
biblioteca de player, MSW.

`@testing-library/dom` é dependência *peer* de `@testing-library/react` e `user-event`, instalada
automaticamente pelo npm.

## Playwright

`npx playwright install chromium` (Firefox e WebKit: `npx playwright install firefox webkit`).
Os projetos `chromium` e `real` usam `channel: "chromium"` (build completo em headless novo).
