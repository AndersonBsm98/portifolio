---
description: "Lista de tarefas do frontend Nocturne V1"
---

# Tasks: Frontend do Portfólio Nocturne (V1)

**Input**: `specs/002-portfolio-frontend/` — [plan.md](./plan.md), [spec.md](./spec.md),
[research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/),
[quickstart.md](./quickstart.md)

**Prerequisites**: plan.md (PF-01 a PF-06 aprovadas em 2026-11-28), spec.md (US1–US6),
Constituição v2.1.0. Correções da `/speckit-analyze` de 2026-11-28 aplicadas.

**Tests**: **incluídos**. A constituição (portão funcional), a spec (NFR-011) e o briefing do plano
(§20) exigem testes automatizados. Em cada história, os testes vêm antes da implementação e devem
falhar primeiro.

**Organization**: por história de usuário, na ordem de prioridade da spec. Todos os caminhos são
relativos à raiz do repositório. `frontendRef/`, `backend/`, o contrato REST e a constituição
**não** são alterados por nenhuma tarefa.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: história da spec (US1–US6)

## Regras que valem para todas as tarefas

- **Tokens** (Princípio II): nenhum hex, `rgb()`, raio em `px`, `box-shadow` ou fonte literal fora de
  `frontend/app/styles/tokens.css`. Classes e valores CSS são portados do protótipo
  `frontendRef/nocturne-prototipo-v2.html` (somente leitura).
- **Componente único**: variante nova entra no componente existente de `frontend/app/components/ui/`.
- **Sem** `dangerouslySetInnerHTML`, sem scripts inline, sem token/senha em `console`.
- Textos em **pt-BR**. Ícones só pelo componente `Icon`.
- Componentes nunca chamam `fetch`/XHR diretamente: só as funções de `frontend/app/api/`.

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: criar o projeto `frontend/` (hoje vazio) com a stack aprovada

- [x] T001 Criar o projeto Vite + React + TypeScript em `frontend/` (`package.json` com `"type": "module"`, scripts `dev`, `build`, `preview`, `test`, `test:e2e`, `test:e2e:real`, `test:contract`, `test:a11y`, `test:visual`, `check:tokens`, `check:content`), `frontend/index.html`, `frontend/app/main.tsx` vazio e `frontend/vite.config.ts` com alias `@/` → `frontend/app/` e `server.port = 5173` + `strictPort: true` (CORS do backend, contracts/routes.md §4)
- [x] T002 Instalar as dependências aprovadas (plan.md Technical Context) e nenhuma outra: runtime `react`, `react-dom`, `react-router` (v7, modo biblioteca), `react-markdown`, `remark-gfm`; dev `typescript`, `vite`, `@vitejs/plugin-react`, `vitest`, `@testing-library/react`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`, `@playwright/test`, `@axe-core/playwright`, `lighthouse`; registrar no `frontend/README.md` a justificativa de cada uma com link para research.md §1
- [x] T003 [P] Configurar `frontend/tsconfig.json` (`strict: true`, `noUncheckedIndexedAccess: true`, `jsx: react-jsx`, paths `@/*`) e `frontend/app/vite-env.d.ts` tipando as variáveis `VITE_API_BASE_URL`, `VITE_PUBLIC_SITE_URL`, `VITE_API_MODE` (`"http" | "mock"`), `VITE_MAX_VIDEO_SIZE_MB`, `VITE_MAX_VIDEO_DURATION_SECONDS`, `VITE_NARRATION_TEXT_MAX_CHARS`, `VITE_POLL_INTERVAL_MS`, `VITE_SESSION_WARNING_SECONDS`, `VITE_MOCK_SESSION_SECONDS`
- [x] T004 [P] Criar `frontend/.env.example` com as variáveis de contracts/routes.md §4 e os padrões `http://localhost:8000`, `http://localhost:5173`, `http`, `500`, `600`, `12000`, `3000`, `300`, `7200`, sem segredos; adicionar `frontend/.env`, `frontend/node_modules/`, `frontend/dist/`, `frontend/test-results/` e `frontend/playwright-report/` ao `.gitignore` da raiz
- [x] T005 [P] Configurar o Vitest em `frontend/vitest.config.ts` (ambiente `jsdom`, `setupFiles: frontend/tests/unit/setup.ts` com `@testing-library/jest-dom`, inclui `frontend/tests/unit/**/*.test.ts(x)`)
- [x] T006 [P] Configurar o Playwright em `frontend/playwright.config.ts`: projetos Chromium, Firefox e WebKit; `webServer` subindo `npm run dev` com `VITE_API_MODE=mock`; viewports nomeados `1440x900`, `1024x768`, `375x812`, `320x640`; pastas `frontend/tests/e2e`, `frontend/tests/a11y`, `frontend/tests/visual`, `frontend/tests/contract`, `frontend/tests/perf`; projeto `real` (`E2E_API=real`, `VITE_API_MODE=http`)
- [x] T007 [P] Criar o portão de tokens `frontend/scripts/check-tokens.mjs` (Node puro, sem dependência): falha (exit 1) se achar em `frontend/app/**/*.{css,ts,tsx}`, exceto `frontend/app/styles/tokens.css`, hex (`#[0-9a-fA-F]{3,8}`), `rgb(`/`rgba(`/`hsl(`, `border-radius` com `px`, `box-shadow` sem `var(`, `font-family` ou o atalho `font:` sem `var(`, `dangerouslySetInnerHTML`, ou nomes de fonte diferentes de Lexend e Geist Mono; ligado a `npm run check:tokens` e executado antes de `npm run build`
- [x] T008 [P] Extrair os ativos do protótipo sem alterá-lo: a ilustração do hero (SVG `MOUNT`) para `frontend/public/hero.svg`; o avatar (`window.__AV`, base64) convertido para `frontend/public/avatar.webp` (com `width`/`height` registrados); `frontend/public/og.png` 1200×630 composto com o hero e o nome; `frontend/public/favicon.svg` com o monograma "AM"; documentar a origem em `frontend/public/README.md`
- [x] T009 Escrever `frontend/index.html`: `lang="pt-BR"`, `<meta charset>`, viewport, `<title>Anderson Martins — Portfólio</title>`, `meta description`, Open Graph do site (`og:title`, `og:description`, `og:image` absoluto com `%VITE_PUBLIC_SITE_URL%/og.png`, `og:type=website`), `twitter:card=summary_large_image`, `preconnect` para `fonts.googleapis.com` e `fonts.gstatic.com` e o mesmo link de fontes do protótipo (`Lexend:wght@300..700` e `Geist+Mono:wght@400..600` com `display=swap`), CSP por `<meta http-equiv>` conforme research.md §10 (sem `'unsafe-inline'` em `script-src`, `connect-src`/`img-src`/`media-src` com `'self'` e a origem de `VITE_API_BASE_URL`), **injetada só no build** por um plugin local em `frontend/vite.config.ts` (`transformIndexHtml`, `apply: 'build'`), para não bloquear o script inline de recarga do dev server, `<div id="root">` e o script de `/app/main.tsx`
- [x] T010 [P] Criar `frontend/public/robots.txt` (permitir tudo, apontar o sitemap) e `frontend/public/sitemap.xml` com as 7 rotas fixas (`/`, `/projetos`, `/experiencia`, `/habilidades`, `/certificacoes`, `/sobre`, `/contato`) usando `VITE_PUBLIC_SITE_URL` (gerado no build por um passo em `frontend/scripts/build-sitemap.mjs`)

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: tokens, componentes únicos, layout, roteador, cliente de API, mock base, conteúdo e
regras puras usados por todas as histórias

**⚠️ CRITICAL**: nenhuma história começa antes desta fase terminar

### Estilos e componentes únicos

- [x] T011 Portar para `frontend/app/styles/tokens.css` **todo** o `:root` do protótipo, sem mudar nenhum valor (`--bg-sidebar`, `--bg`, `--surface`, `--surface-raised`, `--surface-overlay`, `--border`, `--border-card`, `--border-strong`, `--ink`, `--ink-muted`, `--ink-subtle`, `--accent`, `--accent-hover`, `--on-accent`, `--accent-text`, `--accent-active`, `--accent-soft`, `--focus`, `--spark`, `--on-spark`, `--spark-soft`, `--success`, `--warning`, `--danger`, `--radius-sm`, `--radius-md`, `--radius-lg`, `--shadow-card-hover`, `--shadow-glow`, `--font-sans`, `--font-mono`) e acrescentar como tokens os valores literais que o protótipo usa fora do `:root` (ex.: `#0e0f14b3` do `.glass`, `#0e0f14cc` da pílula, `#000000b3` do véu, `#0a0b10f2` da barra móvel, `#7b49ea66` do chip ativo, raios `999px`, `2px`, `3px`) como `--bg-glass`, `--bg-pill`, `--veil`, `--bg-mbar`, `--accent-border`, `--radius-pill`, `--radius-bar`, `--radius-bar-top`
- [x] T012 Portar para `frontend/app/styles/base.css` o reset, `:focus-visible`, utilitários (`.ic`, `.accent`, `.muted`, `.subtle`, `.center`), a escala tipográfica exata do protótipo (`.mono`, `.label`, `.body`, `.body-lg`, `.overline`, `.overline-sm`, `.hero-name`, `.hero-role`, `.hero-bar`, `.lead`, `.page-title`, `.section-title`, `.section-title.sm`, `.card-title`), `.reveal`, `@keyframes fade`, `spin`, `wave`, `.div`, os três breakpoints (`max-width:1200px`, `1024px`, `860px`) para as regras globais e o bloco `prefers-reduced-motion: reduce` que zera animações e transições; importar `tokens.css` e `base.css` em `frontend/app/main.tsx` (depende de T011)
- [x] T013 [P] Criar `frontend/app/components/ui/Icon.tsx` com o mapa de caminhos `I` do protótipo (todos os ~40 ícones, incluindo as formas `c` → `<circle>` e `r` → `<rect>`), `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="1.75"`, `stroke-linecap/linejoin="round"`, `aria-hidden="true"`, props `name`, `size` (padrão 20), `className`; exportar `PROJECT_ICONS = ["layers","network","bar","database","cloud","code","parking","book","rocket","film"]` e `projectIcon(value)` que devolve `layers` para valor desconhecido (data-model §1.1)
- [x] T014 [P] Criar `frontend/app/components/ui/Button.tsx` + `Button.css` portando `.btn`, `.btn--sm`, `.btn--block`, `.btn--primary`, `.btn--outline`, `.btn--ghost`, `.spin`, `:active`, `:disabled`; variantes novas `danger` (texto `--danger`, fundo transparente, hover `--surface-overlay`) e `spark` (botão primário com o ícone `zap` em `--spark`); prop `loading` (spinner + `disabled` + `aria-busy`); renderiza `<a>` (link do roteador) quando recebe `to`
- [x] T015 [P] Criar `frontend/app/components/ui/Badge.tsx` + `Badge.css` portando `.badge`, `.badge--success`, `--warning`, `--danger`, `--spark` (com `.ic` preenchido) e a variante neutra; props `tone`, `icon`, `children`
- [x] T016 [P] Criar `frontend/app/components/ui/Chip.tsx` + `Chip.css` portando `.chips`, `.chip`, `.chip--btn`, `.is-on` (com `aria-pressed`); variante `removable` com botão `x` rotulado ("Remover {tecnologia}")
- [x] T017 [P] Criar `frontend/app/components/ui/Panel.tsx` + `Panel.css` portando `.panel`, `.col`, `.sq`, `.sq--sm`
- [x] T018 [P] Criar `frontend/app/components/ui/Field.tsx` + `Field.css` portando `.field`, `.input`, `.hint`, `.hint.err`, `.is-err` e `.promptbox` (variante somente leitura); props `label`, `id`, `as` (`input`/`textarea`), `hint`, `error` (com ícone `alert` e `aria-describedby`/`aria-invalid`), `maxLength` exibido como contador `n/máx` em `.mono` que fica em erro acima do limite **sem cortar o valor**
- [x] T019 [P] Criar `frontend/app/components/ui/Dialog.tsx` + `Dialog.css` portando `.veil`, `.dialog`, `.dialog__head`: `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, foco no primeiro campo ao abrir, foco preso (Tab/Shift+Tab), `Escape` **sempre** fecha (ou cancela, em confirmações); só o fechamento por clique no véu é configurável (desligado em confirmações destrutivas), devolve o foco ao elemento que abriu; variante `confirm` com título, texto, botão de confirmação (`danger` quando destrutivo) e "Cancelar"
- [x] T020 [P] Criar `frontend/app/components/ui/Toast.tsx`, `Toast.css` e `frontend/app/components/ui/ToastProvider.tsx` portando `.toast`: um toast por vez (o novo substitui), `role="status"`/`aria-live="polite"`, duração 2600 ms, variantes `success` (ícone `check` em `--success`), `error` (`alert` em `--danger`) e `warning` (`clock` em `--warning`); um toast **com ação** não expira e fica até ser dispensado ou usado (única exceção aos 2600 ms, spec FR-050); hook `useToast()` (FR-050)
- [x] T021 [P] Criar `frontend/app/components/ui/PageHeader.tsx` + `PageHeader.css` portando `.phead`, `.phead__row` e o padrão `head(over,title,lead,extra)` do protótipo (overline, `h1.page-title`, slot de badges, `lead`, `.hero-bar`, classe `reveal`), com slot opcional `actions`
- [x] T022 [P] Criar `frontend/app/components/ui/Skeleton.tsx` (`.sk`, larguras e alturas por prop), `Progress.tsx` (`.progress`, `role="progressbar"`, `aria-valuenow/min/max`, `aria-label`), `Wave.tsx` (`.wave` com 24 barras e `animation-delay` de 60 ms, `aria-hidden`) e `SectionLink.tsx` (`.seclink`, `.back`), cada um com seu `.css` em `frontend/app/components/ui/`

### Layout e roteamento

- [x] T023 Criar `frontend/app/components/layout/Sidebar.tsx` + `Sidebar.css` portando `.side`, `.side__panel`, `.logo`, `.side__name`, `.side__role`, `.nav`, `.nav__item`, `.is-active`, `.side__foot`, `.social`, `.me`, `.iconbtn`, com os 7 itens de `NAV` do protótipo, `aria-label="Navegação principal"`, `aria-current="page"` no ativo (`/projetos/:id` ativa "Projetos"), slot para o bloco do proprietário (preenchido na US3) e modo sobreposto abaixo de 860 px (`.is-open`, foco preso, `Escape`, clique fora fecha) (FR-003)
- [x] T024 [P] Criar `frontend/app/components/layout/MobileBar.tsx` + `MobileBar.css` portando `.mbar` (botão de menu com `aria-label="Abrir menu"` e `aria-expanded`, monograma `.logo__am.sm`) e `frontend/app/components/layout/Corner.tsx` + `Corner.css` portando `.corner` e `.glass`, com slot para "Entrar" ou "Novo projeto" + `.userpill` (preenchido na US3)
- [x] T025 Criar `frontend/app/App.tsx` com o layout (`MobileBar`, `Sidebar`, `<main class="main">` com `Corner`) e a tabela de rotas do React Router em modo biblioteca, com páginas carregadas por `lazy`: `/` → `routes/inicio.tsx`, `/projetos`, `/projetos/:id`, `/experiencia`, `/habilidades`, `/certificacoes`, `/sobre`, `/contato`, `*` → `routes/not-found.tsx`; portar `.main` e seus breakpoints para `frontend/app/App.css`; montar `ToastProvider` e `BrowserRouter` em `frontend/app/main.tsx` (depende de T020, T023, T024)
- [x] T026 Criar `frontend/app/lib/usePageMeta.ts`: define `document.title`, `meta description` e `meta robots` (`noindex` quando pedido) por página, com os títulos de contracts/routes.md §1; e `frontend/app/lib/useRouteChange.ts`: ao trocar de rota, rola ao topo, fecha o menu móvel e move o foco para `<main>` (`tabIndex=-1`) (FR-002, FR-004)
- [x] T027 [P] Criar `frontend/app/routes/not-found.tsx`: `PageHeader` com overline "Projeto" ou "Página", título "Não encontrado", link de volta para o Início, `usePageMeta` com `noindex` (FR-005)

### Cliente de API, tipos e mock base

- [x] T028 Criar `frontend/app/api/types.ts` com os tipos de data-model.md §1: enums `ProjectIcon`, `PublicationStatus` (`draft`, `published`), `UploadStatus` (`empty`, `uploading`, `ready`, `failed`), `NarrationStatus` (`pending`, `processing`, `completed`, `failed`), `AudioStatus` (`none`, `processing`, `completed`, `failed`, `outdated`), `JobError` (`TIMEOUT`, `INTERRUPTED`, `AI_UNAVAILABLE`, `INVALID_OUTPUT`, `VIDEO_UNREADABLE`, `TTS_FAILED`), `ApiErrorCode` (os 24 códigos do contrato §6); `ProjectPublic`, `ProjectPrivate`, `ProjectCreate`, `ProjectUpdate`, `LoginRequest`, `TokenResponse`, `Me`, `JobAccepted`, `NarrationState`, `PublishResponse` (`ProjectPrivate` + `warnings?: string[]`, GAP-05) e a interface `Api` com as funções de contracts/api-consumption.md §1
- [x] T029 Criar `frontend/app/api/http.ts`: `request(path, { method, body, auth, signal })` sobre `fetch` com base `import.meta.env.VITE_API_BASE_URL`; JSON UTF-8; `Authorization: Bearer` só se `auth` (token lido de um `tokenStore` em memória, preenchido na US3); conversão do envelope `{ error: { code, message, details } }` em `ApiError` (`status`, `code`, `message`, `details`, `requestId` de `X-Request-ID`, `retryAfterSeconds` de `Retry-After`); 401 em chamada `auth` dispara o evento `session:invalid` num `EventTarget` exportado; 204 sem corpo; nunca registra token, senha ou corpo de `/auth/login` (depende de T028)
- [x] T030 [P] Criar `frontend/app/api/media.ts`: `mediaUrl(relative)` prefixa `VITE_API_BASE_URL` em URLs que começam com `/media/` e devolve `null` para `null`
- [x] T031 Criar as implementações reais em `frontend/app/api/http/projects.ts` (`listPublished` → `GET /projects`; `get(id, { auth })` → `GET /projects/{id}`; demais funções declaradas e implementadas nas histórias), `frontend/app/api/http/auth.ts` e `frontend/app/api/http/narration.ts` como módulos com as assinaturas de `Api` (depende de T029)
- [x] T032 Criar o adaptador mock base em `frontend/app/api/mock/db.ts` (estado em memória) e `frontend/app/api/mock/seed.ts` com ao menos: 5 publicados (com e sem `narration`, com e sem `audio_url`, com e sem `technical_spec`, ícones variados, tecnologias incluindo "Airflow"), 3 rascunhos (`upload_status` `empty`, `ready` com `narration_status` `completed` e `audio_status` `outdated`, e `failed`), tudo tipado por `api/types.ts`; `frontend/app/api/mock/projects.ts` com `listPublished` (só `published`, `published_at DESC`) e `get` (rascunho sem token → `ApiError` 404 `PROJECT_NOT_FOUND`); mídia de exemplo em `frontend/public/mock-media/` (MP4 H.264 curto, capa JPG, MP3 curto) com URLs relativas iguais às do contrato (depende de T028)
- [x] T033 Criar `frontend/app/api/index.ts` que exporta `api: Api` escolhendo `http` ou `mock` por `import.meta.env.VITE_API_MODE`, com importação dinâmica do mock para que ele seja eliminado do build quando `VITE_API_MODE=http`; adicionar ao `check:tokens` (T007) uma verificação de que `dist/` de produção não contém a string `mock/seed` (depende de T031, T032)
- [x] T034 [P] Criar `frontend/app/lib/errors.ts` com `errorMessage(err)`: usa `ApiError.message` quando houver; tabela de textos e ações por código de contracts/api-consumption.md §3 e de motivos de job (§3.1); `INTERNAL_ERROR`/erro de rede → "Erro inesperado. Código de referência: {requestId}" (FR-051); escrever antes o teste `frontend/tests/unit/errors.test.ts` cobrindo os 24 códigos de `ApiErrorCode` e os 6 de `JobError` (cada um com texto em pt-BR e ação seguinte, nenhum texto técnico) (SC-007)
- [x] T035 [P] Criar `frontend/app/lib/format.ts`: `formatDuration(seconds)` → `mm:ss`, `formatBytes(n)` → "212 MB", `formatDate(iso)` em pt-BR, `formatElapsed(fromIso)`

### Regras puras compartilhadas

- [x] T036 [P] Criar `frontend/app/lib/badges.ts` com a regra única do contrato §2.5 (data-model §2): `ownerBadges(p: ProjectPrivate)` → badge de publicação (`draft` → "Rascunho" neutro; `published` → "Publicado" `success` + `check`) + no máximo um de processamento na ordem `upload_status = uploading` → "Processando" (`warning`, `clock`); `narration_status = processing` → "Gerando" (`warning`, `clock`); `upload_status = failed` → "Falha no upload" (`danger`, `alert`); `narration_status = failed` → "Falha na narração" (`danger`, `alert`); `narration_status = completed` → "Narração pronta" (`spark`, `zap`); `upload_status = ready` → "Vídeo pronto" (`success`, `check`); caso contrário nenhum; `visitorBadge(p: ProjectPublic)` → `narration ≠ null` ? "Narração pronta" : "Publicado"
- [x] T037 [P] Teste unitário `frontend/tests/unit/badges.test.ts` cobrindo as 4 × 4 combinações de `upload_status` × `narration_status` para `draft` e `published` e a visão de visitante (data-model §2.3) (escrever antes de T036 e ver falhar)

### Conteúdo estático

- [x] T038 Criar `frontend/app/content/types.ts` e os arquivos `profile.json`, `competencies.json`, `experience.json`, `skills.json`, `certifications.json`, `about.json`, `contact.json`, `social.json`, `site.json` em `frontend/app/content/` conforme contracts/content-schema.md, preenchidos por enquanto com os textos do protótipo **marcados para substituição** (o portão T039 os bloqueia no build de produção); `frontend/app/content/index.ts` exporta tudo tipado
- [x] T039 Criar `frontend/scripts/check-content.mjs` (Node puro): valida campos obrigatórios de cada arquivo (content-schema), URLs só `https` (e `mailto:` só em `contact.channels`), ícones existentes no mapa de `Icon`, imagens com `width`/`height`, ausência de HTML, e — quando `NODE_ENV=production` — ausência dos textos de exemplo do protótipo ("Empresa atual", "Empresa anterior", "Faculdade", "Exemplos — substitua pelas suas.", "linkedin.com/in/…", "github.com/…"); ligado a `npm run check:content` e ao `build` (DV-13, NFR-009)

**Checkpoint**: `npm run dev` abre o layout com sidebar e rotas vazias; `npm run test` passa
(badges); `npm run check:tokens` passa.

---

## Phase 3: User Story 1 - Visitante navega pelo portfólio público (Priority: P1) 🎯 MVP

**Goal**: as 7 páginas públicas do protótipo, responsivas, com projetos publicados vindos da API (ou
do mock), filtro por tecnologia e "Não encontrado".

**Independent Test**: sem login, abrir cada página por URL direta e pela sidebar em 1440, 1024, 375
e 320 px; filtrar por "Airflow"; abrir URL inexistente; comparar com o protótipo.

### Tests for User Story 1 ⚠️

- [x] T040 [P] [US1] Teste unitário `frontend/tests/unit/filters.test.ts` da função `techFilters(projects)` (T046): "Todos" + tecnologias distintas na ordem de aparição, no máximo 10 chips incluindo "Todos", e `applyFilter` que volta para "Todos" quando o filtro ativo não tem projetos (FR-012)
- [x] T041 [P] [US1] E2E `frontend/tests/e2e/us1-navegacao.spec.ts` (modo mock): cenários 1–9 da US1 — Início com 3 destaques na ordem do backend; menos de 3 e zero publicados (estado vazio); filtro "Airflow" e "Todos"; `aria-current` na sidebar e "Projetos" ativo em `/projetos/:id`; menu móvel em 375 px abre, fecha com `Escape`, clique fora e ao navegar; URL direta de cada página com o título de aba de contracts/routes.md; "Baixar Currículo" dispara download + toast; rota inexistente → "Não encontrado"; nenhum controle de estúdio sem sessão; sem rolagem horizontal em 320 px

### Implementation for User Story 1

- [x] T042 [P] [US1] Criar `frontend/app/routes/inicio.tsx` + `inicio.css` portando `.hero`, `.hero__img` (usando `/hero.svg` com `width`/`height`, `aria-hidden`, gradiente `::after`), `.hero__text`, `.hero__btns`, `.comp`, `.comp__item` e a seção "Projetos em destaque" com `.sec-head` e "Ver todos"; textos de `content/profile.json` e `content/competencies.json`; botões "Ver Projetos" (link `/projetos`, ícone `rocket`) e "Baixar Currículo" (ícone `download`, só se `profile.cv` existir, baixa o PDF e mostra o toast "Download do currículo iniciado") (FR-007, FR-009, FR-011)
- [x] T043 [P] [US1] Criar `frontend/app/features/projects/usePublishedProjects.ts`: chama `api.listPublished()` com `AbortController`, expõe `{ status: "loading"|"ready"|"error", projects, retry }`
- [x] T044 [P] [US1] Criar `frontend/app/features/projects/ProjectCard.tsx` + `ProjectCard.css` portando `.pcard`, `.pcard__top`, `.pcard__icon`, `.pcard__ext`, hover e `.pcard--new` (este usado na US4): card inteiro é link para `/projetos/{id}`, ícone por `projectIcon(icon)` (32 px), título `card-title`, descrição `body muted`, chips da stack, slot de badges (0, 1 ou 2); ocupa o espaço sem quebrar quando descrição ou stack estão vazias (FR-013)
- [x] T045 [P] [US1] Criar `frontend/app/features/projects/ProjectGrid.tsx` (`.grid3` com os breakpoints do protótipo: 3 → 2 colunas em 1200 px → 1 em 860 px) com estado `loading` (6 cards de `Skeleton` com as dimensões finais, sem CLS), `error` (painel com mensagem de `errorMessage` e "Tentar de novo") e `empty` (mensagem derivada do protótipo) (FR-015, NFR-010)
- [x] T046 [P] [US1] Criar `frontend/app/features/projects/filters.ts` (`techFilters`, `applyFilter`) e `frontend/app/features/projects/Filters.tsx` portando `.filters` com `Chip` `btn`, um ativo por vez (`aria-pressed`) (FR-012) — **Nota (2026-11-29)**: o componente ficou em `TechFilters.tsx` (+ `TechFilters.css`), porque `Filters.tsx` e `filters.ts` colidem em sistemas de arquivos que não diferenciam maiúsculas (Windows).
- [x] T047 [US1] Integrar o Início: `inicio.tsx` usa `usePublishedProjects` e mostra os 3 primeiros em `ProjectGrid` **sem badge** (FR-011) (depende de T042–T045)
- [x] T048 [US1] Criar `frontend/app/routes/projetos.tsx`: `PageHeader` ("Portfólio", "Projetos", lead de `content/site.json`), `Filters`, `ProjectGrid` com todos os publicados e o badge de visitante `visitorBadge` (FR-011, FR-012, US2 cenário 7) (depende de T043–T046, T036)
- [x] T049 [P] [US1] Criar `frontend/app/routes/experiencia.tsx` + `experiencia.css` portando `.tl`, `.tl__dot`, `.is-cur`, `.tl__title` a partir de `content/experience.json` (posição `current` destacada) (FR-008)
- [x] T050 [P] [US1] Criar `frontend/app/routes/habilidades.tsx` + `habilidades.css` portando `.skills` (grupos em `Panel` com `section-title sm` e chips) a partir de `content/skills.json`
- [x] T051 [P] [US1] Criar `frontend/app/routes/certificacoes.tsx` com `.grid3` de `article.pcard` (ícone `award`, nome, emissor · ano em `mono`, "Ver credencial" em nova aba com `rel="noopener noreferrer"` só se `credentialUrl` existir) a partir de `content/certifications.json` (FR-008)
- [x] T052 [P] [US1] Criar `frontend/app/routes/sobre.tsx` + `sobre.css` portando `.about`, `.about__card`, `.about__photo` (avatar com `width`/`height`), `.links`, `.linkrow`, `.linkrow__t` a partir de `content/profile.json` e `content/about.json`
- [x] T053 [P] [US1] Criar `frontend/app/routes/contato.tsx`: `PageHeader` ("Contato", "Vamos conversar", lead) e painel "Canais" com `.linkrow` para LinkedIn, GitHub e e-mail de `content/contact.json`, **sem formulário** (DV-08, FR-010)
- [x] T054 [US1] Preencher a sidebar e os links sociais com `content/profile.json` e `content/social.json` (nome, `sidebarRole`, `aria-label` dos links) em `frontend/app/components/layout/Sidebar.tsx`, e chamar `usePageMeta` em todas as rotas de T042–T053 com os títulos de contracts/routes.md §1 (FR-002, FR-007)

**Checkpoint**: US1 completa e testável sozinha (T041 verde); é o MVP publicável.

---

## Phase 4: User Story 2 - Visitante assiste ao projeto, lê a apresentação técnica e ouve o áudio (Priority: P1)

**Goal**: página pública do projeto com vídeo, "Detalhes do projeto", painel "Narração IA" com
Markdown seguro (sem "Pontos a confirmar") e áudio, e painel "Especificação técnica".

**Independent Test**: sem login, abrir projeto publicado com vídeo, apresentação e áudio; outro sem
áudio e sem especificação; URL de rascunho; conferir cada estado.

### Tests for User Story 2 ⚠️

- [x] T055 [P] [US2] Teste unitário `frontend/tests/unit/markdown.test.tsx` do componente `Markdown` (T058): HTML bruto (`<script>`, `<img onerror>`) aparece como texto; links `javascript:`, `data:` e `ftp:` não viram `<a>`; links `http(s)` têm `target="_blank"` e `rel="noopener noreferrer"`; imagens Markdown viram só o texto alternativo; tabelas GFM renderizam; código usa `.mono`
- [x] T056 [P] [US2] Teste unitário `frontend/tests/unit/narration-sections.test.ts` de `splitSections`/`hideOpenPoints` (T057): remove só a seção de nível 2 "Pontos a confirmar" (até o próximo `##` ou o fim), sem alterar as demais; `summarySection` devolve a primeira seção (FR-019, FR-022)
- [x] T057 [P] [US2] E2E `frontend/tests/e2e/us2-projeto-publico.spec.ts` (modo mock): cenários 1–8 da US2, incluindo do Início ao play do vídeo em no máximo 3 cliques (SC-002), play com teclado, expandir/recolher a apresentação (`aria-expanded`), "Ouvir voz" só com áudio, iniciar o áudio pausa o vídeo e vice-versa, especificação ausente oculta o painel, rascunho → "Não encontrado", "Pontos a confirmar" ausente da visão pública

### Implementation for User Story 2

- [x] T058 [P] [US2] Criar `frontend/app/features/markdown/Markdown.tsx` + `Markdown.css` com `react-markdown` + `remark-gfm`, **sem** `rehype-raw`, `urlTransform` que só aceita `http:`/`https:` (outros esquemas → `null`, renderizado como texto), componente `a` com `target="_blank" rel="noopener noreferrer"`, `img` renderizado como texto do `alt`, mapeamento `h2` → `section-title sm`, `h3` → `card-title`, `p`/`li` → `body-lg`, `code`/`pre` → `mono` com rolagem horizontal interna em `pre` (sem quebrar 320 px), tabelas com bordas `--border` (research.md §6, FR-020)
- [x] T059 [P] [US2] Criar `frontend/app/features/narration/sections.ts` com `splitSections(md)`, `hideOpenPoints(md)` (remove a seção `## Pontos a confirmar`, comparação sem diferenciar maiúsculas e acentos) e `summarySection(md)` (FR-019, FR-022)
- [x] T060 [P] [US2] Criar `frontend/app/features/media/mediaCoordinator.ts`: registra elementos `<video>`/`<audio>` e pausa os demais quando um começa a tocar (FR-017)
- [x] T061 [US2] Criar `frontend/app/features/media/VideoPlayer.tsx` + `VideoPlayer.css` portando `.frame`, `.frame__grid`, `.frame__play`, `.frame__pill`, `.frame__name`, `.frame__time` (grade e barras decorativas com `aria-hidden="true"`, FR-006): antes do play mostra a capa (`thumbnail_url` via `mediaUrl`, com `width`/`height` 16:9) com a grade e o botão de play do protótipo (botão real com `aria-label="Reproduzir vídeo de {título}"`) e a duração em `mono`; ao clicar, monta `<video preload="none" controls poster>` com `src = mediaUrl(video_url)` e dá `play()`; registra no `mediaCoordinator`; em `error` chama `onMediaExpired` uma vez (FR-016, FR-018) (depende de T060)
- [x] T062 [US2] Criar `frontend/app/features/narration/AudioPlayer.tsx` + `AudioPlayer.css` com `<audio preload="none">` e controles próprios com tokens: tocar/pausar (`aria-label` alternando), `input type="range"` de progresso navegável (setas avançam 5 s), tempo atual/total em `mono`, volume; registra no `mediaCoordinator`; erro chama `onMediaExpired` (FR-017) (depende de T060)
- [x] T063 [US2] Criar `frontend/app/features/narration/NarrationPanel.tsx` + `NarrationPanel.css` portando `.narr`, `.narr__head`, `.aitag` (tag dourada "Narração IA" com ícone `zap`), `.nfoot`; modo visitante: `Markdown` de `summarySection(hideOpenPoints(text))`, botão "Ler apresentação completa"/"Recolher" com `aria-expanded` e `aria-controls` que expande inline sem limite de altura, e "Ouvir voz" (ícone `mic`) que mostra o `AudioPlayer` só se `audio_url` existir; deixar pontos de extensão para os estados do proprietário (US6) (FR-019, FR-021, FR-022) (depende de T058, T059, T062)
- [x] T064 [P] [US2] Criar `frontend/app/features/projects/TechnicalSpecPanel.tsx` + `TechnicalSpecPanel.css`: painel de largura total com `overline-sm` "Especificação técnica" e `Markdown`; oculto quando `technical_spec` é vazio ou `null` no modo visitante; ponto de extensão para edição (US4)
- [x] T065 [P] [US2] Criar `frontend/app/features/projects/ProjectDetailsPanel.tsx`: `Panel` com `overline-sm` "Detalhes do projeto" e os chips da stack no modo visitante, **sem** o texto "Entre para editar…" (DV-10); ponto de extensão para o formulário (US4)
- [x] T066 [US2] Criar `frontend/app/features/projects/useProject.ts` (`get(id)` com `AbortController`; `PROJECT_NOT_FOUND` → `notFound`; `reload()`; `onMediaExpired` recarrega uma única vez) e `frontend/app/routes/projeto.tsx` + `projeto.css` portando `.proj` (1,15fr/1fr, uma coluna abaixo de 1200 px): `SectionLink` "← Projetos", `PageHeader` (overline "Projeto", título, descrição, `visitorBadge`), coluna 1 com `VideoPlayer` (se `video_url`) e `ProjectDetailsPanel`, coluna 2 com `NarrationPanel` (se `narration`), `TechnicalSpecPanel` abaixo; `usePageMeta` com título e descrição do projeto; `notFound` → `not-found.tsx` (FR-005, FR-014, FR-018) (depende de T061–T065)

**Checkpoint**: US1 + US2 entregam o portfólio público completo (T041, T057 verdes); SC-002 verificável.

---

## Phase 5: User Story 3 - Proprietário entra e sai do estúdio (Priority: P1)

**Goal**: login por usuário e senha, sessão de 120 min só da aba, confirmação por `/auth/me`, aviso
de expiração, 401 centralizado e logout.

**Independent Test**: entrar com credenciais válidas e inválidas, bloqueio, recarregar, fechar a aba,
expirar (mock com `VITE_MOCK_SESSION_SECONDS`) e sair.

### Tests for User Story 3 ⚠️

- [x] T067 [P] [US3] Teste unitário `frontend/tests/unit/session.test.tsx` do `SessionProvider` (T070) com timers falsos: estados `checking` → `owner`/`anonymous`; token e `expiresAt` em `sessionStorage` (nunca em `localStorage`); aviso em `expiresAt − VITE_SESSION_WARNING_SECONDS`; expiração limpa a sessão; evento `session:invalid` limpa e pede login; `logout` limpa memória e `sessionStorage`
- [x] T068 [P] [US3] E2E `frontend/tests/e2e/us3-sessao.spec.ts` (modo mock): cenários 1–8 da US3 — foco no campo "Usuário", `Escape`/fechar/clique fora com retorno do foco; login ok (spinner, toast "Bem-vindo de volta, Anderson", "Novo projeto", pílula e bloco da sidebar); erro "Usuário ou senha inválidos."; campos vazios apontados antes do envio; bloqueio com tempo de espera e botão desabilitado; recarregar mantém a sessão sem piscar controles; "Sair" → "Sessão encerrada" e rascunho aberto vira "Não encontrado"; aviso a 5 min e login ao expirar preservando um campo editado; nova aba/contexto exige login

### Implementation for User Story 3

- [x] T069 [P] [US3] Implementar no mock `frontend/app/api/mock/auth.ts`: credencial `dev`/`dev-nocturne`; qualquer falha → `ApiError` 401 `INVALID_CREDENTIALS` com `message` "Usuário ou senha inválidos."; 5 falhas seguidas → 429 `TOO_MANY_ATTEMPTS` com `retryAfterSeconds` 900; `TokenResponse` com `expires_in = VITE_MOCK_SESSION_SECONDS`; `me()` valida o token e a expiração; chamadas privadas do mock com token expirado → 401 `UNAUTHORIZED`
- [x] T070 [US3] Implementar `frontend/app/api/http/auth.ts` (`login` → `POST /auth/login` com `{ username, password }`; `me` → `GET /auth/me` com Bearer) e `frontend/app/features/auth/SessionProvider.tsx` + `useSession.ts`: estado (`checking`, `anonymous`, `owner`), `token`/`expiresAt` em memória + `sessionStorage` (chave `nocturne.session`), `tokenStore` de `api/http.ts` atualizado, confirmação por `me()` ao montar, temporizador de aviso (toast `warning` persistente "Sua sessão termina em 5 minutos." com ação "Entrar de novo") e de expiração, escuta de `session:invalid` (limpa, abre login, toast "Sua sessão terminou. Entre de novo para continuar."), `login()`, `logout()`; montar em `frontend/app/main.tsx` (FR-025, FR-026) (depende de T029, T069)
- [x] T071 [US3] Criar `frontend/app/features/auth/LoginDialog.tsx` + `LoginDialog.css` com `Dialog`: ícone `lock` em `.sq`, título "Entrar no estúdio", texto do protótipo, campos **Usuário** (`autocomplete="username"`) e **Senha** (`autocomplete="current-password"`), validação de vazios antes do envio, erro `INVALID_CREDENTIALS` no campo senha com `hint err`, `TOO_MANY_ATTEMPTS` com "Muitas tentativas. Tente de novo em N min." e botão desabilitado até `retryAfterSeconds` acabar, botão "Entrar" com `loading`, rodapé `mono` "Sem cadastro público · contas criadas pelo administrador"; sucesso → fecha e toast "Bem-vindo de volta, {profile.firstName}" (DV-01, FR-023, FR-024, FR-028) (depende de T019, T070)
- [x] T072 [US3] Preencher o modo proprietário do layout: em `Corner.tsx`, "Entrar" (`btn--ghost btn--sm glass`, ícone `lock`) sem sessão e "Novo projeto" + `.userpill` (avatar e `profile.firstName`) com sessão `owner`; em `Sidebar.tsx`, o bloco `.me` (avatar, `profile.shortName`, "admin" em `mono`, botão "Sair" com `aria-label="Sair"`) só com sessão `owner`; nada de estúdio aparece em `checking`; "Sair" chama `logout()` e mostra "Sessão encerrada" (FR-027, FR-028, SC-008) (depende de T070, T071)
- [x] T073 [US3] Fazer as páginas de projeto reagirem à sessão: `useProject` usa `get(id, { auth: true })` quando `owner` e, em 401, limpa a sessão e repete **sem** token (contracts/api-consumption.md §2); ao entrar ou sair, `projeto.tsx` e `projetos.tsx` recarregam os dados (FR-027) (depende de T066, T070)
- [x] T074 [US3] Criar `frontend/app/features/auth/useRequireOwner.ts`: envolve ações de estúdio; sem sessão válida abre o `LoginDialog` e não executa; usado pelas histórias US4–US6 (Edge Case "sessão expira durante a edição": o estado dos formulários permanece montado) (FR-026)

**Checkpoint**: US3 testável sozinha (T067, T068 verdes); as páginas públicas continuam iguais sem sessão.

---

## Phase 6: User Story 4 - Proprietário cria, edita, publica, despublica e exclui projetos (Priority: P2)

**Goal**: estúdio integrado em Projetos e na página do projeto: diálogo "Novo projeto", rascunhos na
lista com até 2 badges, edição dos dados e da especificação técnica, publicar com pendências,
despublicar e excluir.

**Independent Test**: logado, criar, editar cada campo, publicar incompleto e completo, despublicar e
excluir, conferindo badges, mensagens e a visão de visitante.

### Tests for User Story 4 ⚠️

- [x] T075 [P] [US4] Teste unitário `frontend/tests/unit/validation.test.ts` de `frontend/app/lib/validation.ts` (T078) com os limites de data-model §7: título "3–80, sem espaços nas pontas"; descrição "0–280" no rascunho e "1–280" para publicar; tecnologias "0–8 itens de 1–40, sem repetição (ignora maiúsculas)" e "1–8" para publicar; `ai_context` "até 5.000"; `technical_spec` "Markdown até 50.000"; valores antigos acima do limite marcados como erro sem truncar; `diffPatch(original, edited)` envia só campos alterados
- [x] T076 [P] [US4] Teste unitário `frontend/tests/unit/actions.test.ts` de `frontend/app/lib/actions.ts` (T079) cobrindo cada linha da tabela de data-model §3 (disponível/indisponível e o motivo exibido)
- [x] T077 [P] [US4] E2E `frontend/tests/e2e/us4-gerenciar.spec.ts` (modo mock): cenários 1–10 da US4 — diálogo "Novo projeto" (título obrigatório, cancelar não cria), toast "Projeto criado — envie o vídeo" e badge "Rascunho"; lista com rascunhos primeiro e card tracejado; editar e salvar com contadores; seletor dos 10 ícones; aviso de alterações não salvas ao sair; publicar incompleto mostra pendências com links; publicar completo e aviso de "Pontos a confirmar"; despublicar com confirmação; excluir com confirmação irreversível; ações bloqueadas durante processamento com motivo; visitante (outro contexto) vê só o publicado

### Implementation for User Story 4

- [x] T078 [P] [US4] Criar `frontend/app/lib/validation.ts` com as regras de data-model §7 e `diffPatch` (FR-032, FR-033)
- [x] T079 [P] [US4] Criar `frontend/app/lib/actions.ts` com `availableActions(p: ProjectPrivate)` conforme data-model §3, devolvendo `{ available, reason }` por ação (FR-036)
- [x] T080 [US4] Implementar em `frontend/app/api/http/projects.ts` `listDrafts` (`GET /projects/drafts`), `create` (`POST /projects`, campos `title` obrigatório, `description`, `technologies`, `icon`), `update` (`PATCH /projects/{id}` só com os campos alterados; `null` só em `ai_context`, `technical_spec` e `narration_text`), `publish` (`POST /projects/{id}/publish` → `PublishResponse`), `unpublish` (`POST /projects/{id}/unpublish`), `remove` (`DELETE /projects/{id}`, 204); e as mesmas funções no mock `frontend/app/api/mock/projects.ts` com validação D-13, `PUBLISH_VALIDATION_FAILED` com `details` por item (título, descrição, tecnologias, ícone, vídeo `ready`, narração não vazia, nada em processamento), `warnings: ["NARRATION_HAS_OPEN_POINTS"]` quando a seção existir, `409 JOB_IN_PROGRESS`/`UPLOAD_IN_PROGRESS` quando aplicável e `ALREADY_PUBLISHED` (depende de T031, T032) — **Nota (2026-11-29)**: o banco do mock passou a ser espelhado no `localStorage` (compartilhado entre abas, sobrevive ao recarregar; `?mock=<cenário>` reinicia) e o seed ganhou o rascunho "Detecção de Anomalias" com narração em `processing` (cenário 10).
- [x] T081 [US4] Criar `frontend/app/features/projects/useOwnerProjects.ts`: com sessão `owner`, carrega `listDrafts()` e `listPublished()`, e para cada publicado `get(id, { auth: true })` em paralelo limitado a 4 (GAP-02); devolve rascunhos (`updated_at DESC`) + publicados (ordem do backend) como `ProjectPrivate`, com os publicados exibindo só "Publicado" até o detalhe chegar (FR-030) (depende de T080)
- [x] T082 [US4] Atualizar `frontend/app/routes/projetos.tsx` para o modo proprietário: usa `useOwnerProjects`, filtro aplicado a todos, `ownerBadges` em cada card (até 2) e, ao final da grade, o `ProjectCard` `.pcard--new` ("Novo projeto", "Crie e envie o vídeo", ícone `plus` 28) (FR-029, FR-030, FR-031) (depende de T044, T081, T036)
- [x] T083 [P] [US4] Criar `frontend/app/features/projects/IconPicker.tsx` + `IconPicker.css`: grupo de rádio acessível (`role="radiogroup"`, setas mudam a seleção) com os 10 `PROJECT_ICONS` desenhados por `Icon`, selecionado com `--accent-soft`/`--accent-text` (FR-032)
- [x] T084 [P] [US4] Criar `frontend/app/features/projects/TechInput.tsx`: chips `removable` + campo que adiciona com Enter ou vírgula; recusa duplicado (sem diferenciar maiúsculas) e acima de 8 itens com `hint err`; cada item de 1–40 caracteres (FR-032)
- [x] T085 [US4] Criar `frontend/app/features/projects/NewProjectDialog.tsx` com `Dialog`: título "Novo projeto", campos título (obrigatório, 3–80), descrição (até 280), `IconPicker` (padrão `layers`), `TechInput` (até 8); "Criar projeto" (`loading`) chama `api.create` via `useRequireOwner`, navega para `/projetos/{id}` e mostra "Projeto criado — envie o vídeo"; erros `VALIDATION_ERROR` por campo; "Cancelar" não cria nada; abrir pelo "Novo projeto" do `Corner` e pelo `.pcard--new` (DV-12, FR-029) (depende de T078, T083, T084, T074)
- [x] T086 [US4] Estender `frontend/app/features/projects/ProjectDetailsPanel.tsx` para o modo proprietário: `IconPicker`, título (contador 80), descrição (contador 280), `TechInput` e o campo "Direcionamento técnico para a IA" (`ai_context`, contador 5.000, dica "Explique objetivo, problema, decisões e destaques. Isso orienta a IA a apresentar o projeto e não aparece para visitantes."), posicionado logo abaixo do painel de envio na coluna 1; estado de edição mantido num `useProjectDraft(project)` que calcula `dirty` e `diffPatch` (FR-032, briefing §9) (depende de T078, T083, T084)
- [x] T087 [P] [US4] Criar `frontend/app/features/markdown/MarkdownEditor.tsx` + `MarkdownEditor.css`: abas "Editar" e "Pré-visualizar" (`role="tablist"`), `textarea.input` em `mono`, contador com `maxLength` por prop sem truncar, pré-visualização com o mesmo `Markdown` público, slot para avisos; usado também pela US6 (FR-047)
- [x] T088 [US4] Estender `frontend/app/features/projects/TechnicalSpecPanel.tsx` para o proprietário: "Adicionar especificação"/"Editar especificação" abre o `MarkdownEditor` (criado em T087) com limite de 50.000 caracteres; o texto entra no mesmo `useProjectDraft` e é salvo por "Salvar alterações" (FR-032, plano §8) (depende de T087)
- [x] T089 [US4] Criar `frontend/app/features/projects/ProjectActions.tsx` no slot `actions` do `PageHeader`: "Salvar alterações" (primário quando `dirty`, `loading`, envia `diffPatch`, toast "Alterações salvas", erros por campo a partir de `details[].field`), "Publicar" ou "Despublicar" e "Excluir" (`danger`), todos via `useRequireOwner` e `availableActions` (desabilitado com o motivo em `hint` ligado por `aria-describedby`); em 320 px os botões empilham sem rolagem horizontal (FR-033, FR-036) (depende de T079, T086)
- [x] T090 [US4] Implementar o fluxo de publicação em `frontend/app/features/projects/PublishChecklist.tsx`: em `PUBLISH_VALIDATION_FAILED`, `Panel` com a lista de pendências em pt-BR, cada item com link que rola e foca o campo ou painel (título, descrição, tecnologias, ícone, envio de vídeo, painel "Narração IA"); sucesso → badge "Publicado", toast "Projeto publicado" e, com `NARRATION_HAS_OPEN_POINTS`, toast `warning` "A apresentação ainda tem "Pontos a confirmar". Essa seção não aparece para visitantes." (FR-034) (depende de T089)
- [x] T091 [US4] Implementar "Despublicar" (confirmação "O projeto deixa de aparecer para visitantes.") e "Excluir" (confirmação `danger` "Excluir projeto? Esta ação é irreversível e apaga o vídeo, a apresentação e o áudio.") em `ProjectActions.tsx`; excluir navega para `/projetos` com toast "Projeto excluído"; erros 409 → `errorMessage` + `reload()` (FR-035, FR-052) (depende de T089)
- [x] T092 [US4] Criar `frontend/app/lib/useLeaveGuard.ts` (bloqueador de navegação do React Router + `beforeunload`) e usá-lo em `projeto.tsx` quando `dirty`: diálogo "Descartar alterações?" com "Ficar" e "Descartar" (US4 cenário 5) — **Nota (2026-11-29)**: `useBlocker` só existe no roteador em modo "data"; `main.tsx` passou a usar `createBrowserRouter` com uma rota coringa que monta o `App` (as `<Routes>` continuam em `App.tsx`; segue sem o modo framework, só no cliente).
- [x] T093 [US4] Integrar o modo proprietário em `frontend/app/routes/projeto.tsx`: `ownerBadges` no `PageHeader`, `ProjectActions`, `ProjectDetailsPanel` e `TechnicalSpecPanel` editáveis; rascunho do proprietário encontrado pela leitura privada; os componentes do estúdio (`NewProjectDialog`, `ProjectActions`, `MarkdownEditor`, `IconPicker`, `TechInput`) carregados por `lazy` só com sessão `owner` (plano §11) (depende de T085–T092)

**Checkpoint**: US4 testável com US3 (T075–T077 verdes); visitante continua vendo só publicados.

---

## Phase 7: User Story 5 - Proprietário envia e troca o vídeo do projeto (Priority: P2)

**Goal**: painel de envio com arrastar e soltar, validação prévia, pré-visualização local, progresso
real, cancelamento, falhas com motivo, troca de vídeo e estado de envio de outra sessão.

**Independent Test**: logado, enviar MP4 válido, `.mov`, arquivo > 500 MB, > 600 s, codec inválido
(mock), cancelar no meio e repetir um envio que falhou.

### Tests for User Story 5 ⚠️

- [x] T094 [P] [US5] Teste unitário `frontend/tests/unit/video-validation.test.ts` de `validateVideoFile` (T096): recusa extensão diferente de `.mp4` ou tipo diferente de `video/mp4`; recusa tamanho > `VITE_MAX_VIDEO_SIZE_MB` (padrão 500 MB); recusa duração > `VITE_MAX_VIDEO_DURATION_SECONDS` (padrão 600 s) quando os metadados forem lidos; aceita e marca "duração não verificada" quando os metadados não puderem ser lidos (FR-038)
- [x] T095 [P] [US5] E2E `frontend/tests/e2e/us5-upload.spec.ts` (modo mock): cenários 1–8 da US5 — estado vazio com "MP4 (H.264) até 500 MB e 10 minutos"; soltar e escolher arquivo; progresso com porcentagem, `role="progressbar"` e badge "Enviando"/"Processando"; recusas locais; recusas do backend (`UNSUPPORTED_MEDIA`, `VIDEO_TOO_LARGE`, `VIDEO_TOO_LONG`, `VIDEO_INVALID` codec e ilegível) com badge "Falha no upload" sem vídeo anterior e vídeo anterior mantido quando havia; "Validando vídeo…" sem porcentagem; vídeo pronto com "Narrar projeto com IA" e "Trocar vídeo"; cancelar com confirmação; aviso ao sair durante o envio; avisos de troca (apresentação mantida; publicado vale na hora); outra aba vê "Envio em andamento em outra sessão"

### Implementation for User Story 5

- [x] T096 [P] [US5] Criar `frontend/app/features/upload/validateVideoFile.ts`: valida tipo/extensão e tamanho e lê a duração carregando só os metadados num `<video preload="metadata">` oculto com `URL.createObjectURL` (tempo máximo de 5 s; falha → segue como "duração não verificada"); devolve também a URL de objeto para a pré-visualização local (FR-038, research.md §8)
- [x] T097 [US5] Implementar `frontend/app/api/upload.ts` (real): `uploadVideo(id, file, { onProgress, signal })` com `XMLHttpRequest`, `POST /projects/{id}/video`, `FormData` com o campo `file`, Bearer do `tokenStore`, `xhr.upload.onprogress` → porcentagem real de bytes, evento de "bytes completos" para a fase `finalizing`, `signal` → `xhr.abort()`, resposta convertida em `ProjectPrivate` ou `ApiError` (mesma conversão de `http.ts`, incluindo 401 → `session:invalid`) (FR-039, research.md §8) (depende de T029)
- [x] T098 [US5] Implementar o envio no mock em `frontend/app/api/mock/upload.ts`: progresso simulado por eventos de tempo (~6 s para 100%), `upload_status` `uploading` durante o envio, recusas por regra (nome com `invalid` → `VIDEO_INVALID`; nome com `codec` → `VIDEO_INVALID` com `details: [{ field: "file", issue: "codec" }]`; `.mov` → `UNSUPPORTED_MEDIA`; tamanho > limite → `VIDEO_TOO_LARGE`), aborto restaura o estado anterior, sucesso → `ready` com `original_filename`, `size_bytes`, `duration_seconds` e URLs de `mock-media`, 409 `UPLOAD_IN_PROGRESS`/`JOB_IN_PROGRESS` quando aplicável (depende de T032)
- [x] T099 [US5] Criar `frontend/app/features/upload/useUpload.ts` com a máquina de data-model §4 (`idle` → `validating` → `uploading(%)` → `finalizing` → `done`; `rejected`, `cancelled`, `failed`): ao terminar com sucesso substitui o projeto da página pela resposta e mostra o toast "Vídeo enviado"; em `failed`/`cancelled` chama `reload()`; ativa `useLeaveGuard` durante `uploading`/`finalizing` com a mensagem "O envio será perdido." (FR-039, FR-040) (depende de T092, T096, T097)
- [x] T100 [US5] Criar `frontend/app/features/upload/VideoUploader.tsx` + `VideoUploader.css` portando `.upload`, `.upload--empty`, `.upload__meta`, `.progress`: estado `empty`/`failed` com `sq` + ícone `upload`, "Envie o vídeo do projeto", texto "Arraste um arquivo MP4 (H.264) até {MAX} MB e {MAX/60} minutos." (DV-02), área de soltar acessível (realce de borda `--accent` no `dragover`, só o primeiro arquivo é usado) e "Escolher arquivo" (`input type=file accept="video/mp4"` oculto, ícone `film`); motivo da falha em `hint err` com "Escolher outro arquivo"; estado de envio com pré-visualização local na `.frame`, nome, tamanho em `mono` · porcentagem, `Progress` e badge "Enviando" + "Cancelar envio" (confirmação); estado `finalizing` com spinner e "Validando vídeo…"; estado `ready` com `VideoPlayer`, nome, tamanho e duração em `mono` e as ações "Narrar projeto com IA" (botão `spark`, ação ligada na US6) e "Trocar vídeo"; estado `uploading` sem máquina local → "Envio em andamento em outra sessão" com polling do projeto a cada `VITE_POLL_INTERVAL_MS` até mudar (FR-037–FR-042) (depende de T061, T099)
- [x] T101 [US5] Implementar "Trocar vídeo" no `VideoUploader.tsx`: confirmação que avisa "A apresentação atual será mantida e você poderá regerá-la depois." e, quando `status = published`, "O novo vídeo passa a valer para visitantes assim que o envio terminar."; recusas 409 → `errorMessage` + `reload()` (FR-042, FR-052) (depende de T100)
- [x] T102 [US5] Integrar o `VideoUploader` na coluna 1 de `frontend/app/routes/projeto.tsx` no modo proprietário (acima de "Detalhes do projeto"), mantendo o `VideoPlayer` simples no modo visitante; badges do cabeçalho e do card refletem `uploading` como "Processando" (FR-031) (depende de T093, T100)

**Checkpoint**: US5 testável com US3/US4 (T094, T095 verdes).

---

## Phase 8: User Story 6 - Proprietário gera, revisa e edita a apresentação técnica por IA e o áudio (Priority: P2)

**Goal**: "Narrar projeto com IA" com salvamento do direcionamento, processamento com polling,
apresentação revisável e editável, regerar com confirmação, falhas explicadas e áudio opcional.

**Independent Test**: logado, com vídeo pronto, gerar, sair e voltar durante o processamento, forçar
falha e timeout (mock), regerar com confirmação, editar e salvar, gerar áudio e editar depois.

### Tests for User Story 6 ⚠️

- [x] T103 [P] [US6] Teste unitário `frontend/tests/unit/polling.test.ts` de `usePolling` (T106) com timers falsos: consulta a cada `VITE_POLL_INTERVAL_MS` (3000) só enquanto `narration_status` ou `audio_status` for `processing`; pausa com `document.visibilityState = "hidden"` e retoma ao voltar; para ao desmontar; não sobrepõe requisições
- [x] T104 [P] [US6] E2E `frontend/tests/e2e/us6-narracao.spec.ts` (modo mock): cenários 1–11 da US6 — estado `pending` com "Prompt do sistema · v1 · Definido pela equipe" somente leitura e botão indisponível sem vídeo ("Envie o vídeo primeiro."); `ai_context` alterado é salvo antes de gerar; onda dourada, mensagem `aria-live`, skeletons e tempo decorrido sem porcentagem; badge "Gerando" no cabeçalho e na lista; sair e voltar mantém o estado; conclusão com "Narração pronta"; regerar com confirmação; cada motivo de falha com "Tentar de novo" e texto anterior visível; editor com contador de 12.000, pré-visualização, aviso de "Pontos a confirmar" e de áudio desatualizado; projeto publicado bloqueia regerar e oferece "Despublicar"; áudio: gerar, tocar, desatualizado após edição e falha; `AI_DAILY_LIMIT` e `TTS_UNAVAILABLE`; a tag "Narração IA" sempre presente

### Implementation for User Story 6

- [x] T105 [US6] Implementar `frontend/app/api/http/narration.ts`: `start(id, overwrite)` → `POST /projects/{id}/narration` com corpo `{ "overwrite": boolean }` → `JobAccepted`; `state(id)` → `GET /projects/{id}/narration` → `NarrationState`; `startAudio(id)` → `POST /projects/{id}/narration/audio`; e o mock `frontend/app/api/mock/narration.ts` seguindo a ordem de checagens do contrato (rota 7: `PROJECT_PUBLISHED`, `VIDEO_REQUIRED`, `NARRATION_EXISTS` sem `overwrite`, `AI_DAILY_LIMIT` após 20 gerações no dia, `NARRATION_IN_PROGRESS`/`JOB_IN_PROGRESS`), `processing` por ~8 s e resultado em Markdown com as seções "Visão geral", "Problema", "Como funciona", "Tecnologias", "Decisões de engenharia", "Destaques" e "Pontos a confirmar"; falhas forçáveis por `ai_context` contendo `#falha:TIMEOUT` (e os demais códigos de `JobError`); áudio `processing` ~5 s → `completed` com `mock-media` MP3, `#falha:TTS_UNAVAILABLE` → 503; `update` com `narration_text` muda `audio_status` `completed` → `outdated` e responde 409 `NARRATION_IN_PROGRESS` durante a geração; `prompt_version` "v1" (depende de T031, T032)
- [x] T106 [P] [US6] Criar `frontend/app/features/narration/usePolling.ts` (data-model §5) e `frontend/app/features/narration/useNarration.ts`: lê `state(id)`, inicia polling enquanto houver `processing`, ao concluir chama `reload()` do projeto (badges e URLs); expõe `start({ overwrite })` (salva antes o `ai_context` pendente via `update`; se o salvamento falhar, não gera), `startAudio()`; trata `NARRATION_EXISTS` abrindo a confirmação de regerar (FR-044, FR-045)
- [x] T107 [US6] Estender `frontend/app/features/narration/NarrationPanel.tsx` com o estado `pending` do proprietário: texto "A IA assiste ao vídeo e escreve uma apresentação técnica do projeto.", `Field` somente leitura `.promptbox` com `overline-sm` "Prompt do sistema" e "Versão {prompt_version} · Definido pela equipe" em `mono` (GAP-01, FR-043), e o botão `spark` "Narrar projeto com IA" via `useRequireOwner` e `availableActions` (indisponível com o motivo) (DV-06, DV-14) (depende de T063, T106)
- [x] T108 [US6] Implementar o estado `processing` no `NarrationPanel.tsx`: `Wave`, parágrafo `aria-live="polite"` "Analisando o vídeo e escrevendo a apresentação…", três `Skeleton` (78%, 92%, 64%), tempo decorrido desde `narration_started_at` em `mono` via `formatElapsed`, nenhum percentual, botões de geração desabilitados (FR-044) (depende de T107)
- [x] T109 [US6] Implementar os estados `completed` e `failed` do proprietário no `NarrationPanel.tsx`: `completed` mostra o texto completo (com "Pontos a confirmar" visível só para o proprietário, com a indicação "Não aparece para visitantes"), data da geração em `mono` (`narration_generated_at`, FR-049) e `.nfoot` com "Editar", "Regerar" (ícone `refresh`; confirmação "Gerar uma nova apresentação? O texto atual, incluindo suas edições, será substituído quando a nova geração terminar."; em `published` mostra "Despublique o projeto para gerar uma nova apresentação." + ação "Despublicar") e o bloco de áudio; `failed` mostra o motivo de `narration_error` (api-consumption §3.1), "Tentar de novo" e o texto anterior, se houver (FR-045, FR-046) (depende de T107)
- [x] T110 [US6] Implementar a edição da apresentação no `NarrationPanel.tsx` com `MarkdownEditor` (limite `VITE_NARRATION_TEXT_MAX_CHARS` = 12.000, sem truncar), aviso fixo "A seção "Pontos a confirmar" não aparece para visitantes." e, quando `audio_status = completed`, aviso "Salvar deixa o áudio desatualizado; ele não aparecerá para visitantes até ser gerado de novo."; "Salvar" → `update({ narration_text })` (409 `NARRATION_IN_PROGRESS` tratado) com toast "Apresentação salva"; "Cancelar" pede confirmação se houver mudanças; o rascunho de edição entra no `useLeaveGuard` (FR-047) (depende de T087, T109)
- [x] T111 [US6] Criar `frontend/app/features/narration/AudioBlock.tsx` no rodapé do painel do proprietário, por `audio_status`: `none` → "Gerar áudio" (ícone `mic`); `processing` → spinner + "Gerando o áudio…" (`aria-live`); `completed` → `AudioPlayer`; `outdated` → `hint` `warning` "O áudio está desatualizado e não aparece para visitantes." + "Gerar áudio novamente"; `failed` → motivo de `audio_error` + "Tentar de novo"; `NARRATION_TEXT_REQUIRED`, `AI_DAILY_LIMIT` e `TTS_UNAVAILABLE` por `errorMessage`, sem alterar o que existe (FR-048) (depende de T062, T106)
- [x] T112 [US6] Ligar o botão "Narrar projeto com IA" do `VideoUploader` (estado `ready`) a `useNarration().start` e garantir que a tag dourada "Narração IA" aparece em todos os estados do painel, inclusive após edição (FR-019, FR-021, Constituição VII) (depende de T100, T106, T107)

**Checkpoint**: todas as histórias funcionam juntas; fluxo do briefing §15 completo no modo mock.

---

## Phase 9: Polish & Cross-Cutting Concerns

**Purpose**: portões da constituição, integração real, contrato, performance e documentação

- [ ] T113 [P] Teste de contrato `frontend/tests/contract/api-contract.spec.ts` (projeto `real`): contra o backend local, valida `GET /projects`, `GET /projects/{id}` (público e privado), `GET /projects/drafts`, `POST /auth/login`, `GET /auth/me`, `GET /projects/{id}/narration` contra os tipos de `frontend/app/api/types.ts` (campos obrigatórios, enums de data-model §1.1) e verifica que a visão pública **não** contém `ai_context`, `status`, `upload_status`, `narration_status`, `audio_status`, `*_error`, `*_path`, `created_at` nem `video`; divergências registradas em `specs/002-portfolio-frontend/research.md` §15, sem alterar o backend
- [ ] T114 [P] E2E de integração `frontend/tests/e2e/real-fluxos-criticos.spec.ts` (projeto `real`): navegar, abrir projeto, login, criar, upload de um MP4 H.264 pequeno de `frontend/tests/fixtures/`, gerar narração (aguardando até o timeout do backend), editar, publicar, conferir em contexto anônimo, despublicar e excluir (portão funcional)
- [ ] T115 [P] Acessibilidade `frontend/tests/a11y/axe.spec.ts`: `@axe-core/playwright` em todas as rotas públicas e nos estados de estúdio (diálogos de login, novo projeto e confirmação; envio; narração `pending`/`processing`/`completed`/`failed`; editor; áudio), tags WCAG 2.2 AA, zero violações `serious`/`critical`; mais `frontend/tests/a11y/teclado.spec.ts` percorrendo por Tab todos os fluxos e conferindo `Escape` em diálogos e menu (SC-005, NFR-004)
- [ ] T116 [P] Comparação visual `frontend/tests/visual/prototipo.spec.ts`: abre `frontendRef/nocturne-prototipo-v2.html` direto do arquivo (somente leitura) e a aplicação em modo mock com os mesmos dados de exemplo, captura cada página e estado (Início, Projetos visitante/proprietário, projeto com vídeo vazio/enviando/pronto, narração pendente/gerando/pronta, login com e sem erro, Experiência, Habilidades, Certificações, Sobre, Contato) em 1440, 1024 e 375 px e gera um relatório lado a lado em `frontend/test-results/visual/` listando as diferenças esperadas pela tabela DV-01–DV-14 da spec (SC-004, NFR-001)
- [ ] T117 [P] Responsividade `frontend/tests/e2e/responsivo.spec.ts`: em 320, 375, 860, 1024, 1200 e 1440 px, confere `document.documentElement.scrollWidth <= innerWidth` em todas as rotas e estados de estúdio, e as quebras de grade do protótipo (SC-011, NFR-005)
- [ ] T118 [P] Medição de início de vídeo `frontend/tests/perf/video-start.spec.ts` (projeto `real`): 20 repetições do clique no play até o evento `playing` com um vídeo de 200 MB servido pelo backend local, com e sem rede limitada (4G simulado via CDP no Chromium); grava p50/p95, navegador, hardware e perfil de rede em `frontend/test-results/perf/video-start.json` (SC-003)
- [ ] T119 Rodar Lighthouse (perfil mobile, 4G simulado) com `npm run build; npm run preview` em `/`, `/projetos` e `/projetos/{id}` por `frontend/scripts/lighthouse.mjs` (usa o pacote `lighthouse`), gravando os relatórios em `frontend/test-results/lighthouse/` e falhando se LCP > 2,5 s, CLS > 0,1, INP/TBT acima da meta ou Performance/Accessibility < 90; corrigir o que reprovar (divisão de código, tamanho de imagens, fontes) (SC-001, NFR-006)
- [ ] T120 [P] Verificar a resiliência: com o backend desligado (modo `http`), conferir em `frontend/tests/e2e/resiliencia.spec.ts` que Experiência, Habilidades, Certificações, Sobre e Contato funcionam e que Início/Projetos/projeto mostram o estado de erro com "Tentar de novo" (SC-010, NFR-010)
- [ ] T121 [P] Revisão de segurança do cliente registrada em `frontend/SECURITY.md`: CSP efetiva do `index.html`, ausência de `dangerouslySetInnerHTML` e de scripts de terceiros (`check:tokens`), token só em memória/`sessionStorage`, nenhum token/senha em `console` (busca em `frontend/app/`), mock ausente do `dist/`, cabeçalhos recomendados para a hospedagem (`frame-ancestors 'none'`, `X-Content-Type-Options`, *SPA fallback*) (NFR-008)
- [ ] T122 Substituir o conteúdo de exemplo de `frontend/app/content/*.json`, `frontend/public/avatar.webp` e `frontend/public/curriculo.pdf` pelo conteúdo real **fornecido pelo proprietário** e confirmar `npm run check:content` com `NODE_ENV=production` (bloqueia a publicação enquanto não houver conteúdo real; DV-13)
- [ ] T123 Escrever `frontend/README.md` com a execução local de [quickstart.md](./quickstart.md) (pré-requisitos, `npm install`, `.env`, modos mock e integrado, credencial do mock, build e preview, todos os comandos de teste e portões) e a exigência de *SPA fallback* na hospedagem
- [ ] T124 Executar a validação completa de [quickstart.md](./quickstart.md) §4–§6 (roteiro manual, testes automatizados e os 5 portões) e registrar o resultado em `specs/002-portfolio-frontend/checklists/validacao.md`, incluindo as condições da medição de vídeo, a medição do SC-006 (com o proprietário: criar um projeto, preencher os dados, enviar um vídeo de 200 MB com rede limitada a 10 Mbps e iniciar a geração em até 8 minutos, sem consultar instruções; registrar o tempo e as dificuldades) e quaisquer divergências do protótipo fora da tabela DV

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências.
- **Foundational (Phase 2)**: depende do Setup; **bloqueia todas as histórias**.
- **US1 (Phase 3)** e **US2 (Phase 4)**: dependem só da Phase 2; podem andar em paralelo (US2 usa
  `ProjectCard`/`usePublishedProjects` só na integração de Projetos, não para a página do projeto).
- **US3 (Phase 5)**: depende da Phase 2; T073 integra com a página do projeto da US2.
- **US4 (Phase 6)**: depende da US3 (sessão e `useRequireOwner`) e das páginas de US1/US2.
- **US5 (Phase 7)**: depende da US3 e de T092/T093 da US4 (guarda de saída e página do proprietário).
  Dependência aceita pelo proprietário na análise de 2026-11-28 (finding F2): a US5 não é
  independente da US4.
- **US6 (Phase 8)**: depende da US3, do `MarkdownEditor` (T087) e do `VideoUploader` (T100) para o
  botão do estado pronto (T112).
- **Polish (Phase 9)**: depende das histórias desejadas; T113, T114 e T118 exigem o backend local.

### User Story Dependencies

```text
Setup → Foundational ─┬─► US1 (P1) ─┐
                      ├─► US2 (P1) ─┼─► US3 (P1) ─► US4 (P2) ─► US5 (P2) ─► US6 (P2) ─► Polish
                      └─────────────┘
```

### Within Each User Story

- Testes primeiro (devem falhar), depois regras puras (`lib/`), depois API/mock, depois componentes,
  depois integração na rota.
- Mesmo arquivo nunca em duas tarefas `[P]` simultâneas.

### Parallel Opportunities

- Setup: T003–T008 e T010 em paralelo depois de T001/T002.
- Foundational: T013–T022 (componentes `ui/`), T030, T034–T037 em paralelo; T023/T024 em paralelo.
- US1: T040–T046 e T049–T053 em paralelo.
- US2: T055–T060, T064, T065 em paralelo.
- US4: T075–T079, T083, T084, T087 em paralelo.
- Polish: T113, T115–T118, T120, T121 em paralelo.

---

## Parallel Example: User Story 1

```text
Task: "T040 [US1] Teste unitário frontend/tests/unit/filters.test.ts"
Task: "T041 [US1] E2E frontend/tests/e2e/us1-navegacao.spec.ts"
Task: "T044 [US1] ProjectCard em frontend/app/features/projects/ProjectCard.tsx"
Task: "T049 [US1] Experiência em frontend/app/routes/experiencia.tsx"
Task: "T050 [US1] Habilidades em frontend/app/routes/habilidades.tsx"
Task: "T051 [US1] Certificações em frontend/app/routes/certificacoes.tsx"
Task: "T052 [US1] Sobre em frontend/app/routes/sobre.tsx"
Task: "T053 [US1] Contato em frontend/app/routes/contato.tsx"
```

## Parallel Example: User Story 4

```text
Task: "T075 [US4] frontend/tests/unit/validation.test.ts"
Task: "T076 [US4] frontend/tests/unit/actions.test.ts"
Task: "T078 [US4] frontend/app/lib/validation.ts"
Task: "T079 [US4] frontend/app/lib/actions.ts"
Task: "T083 [US4] frontend/app/features/projects/IconPicker.tsx"
Task: "T084 [US4] frontend/app/features/projects/TechInput.tsx"
Task: "T087 [US4] frontend/app/features/markdown/MarkdownEditor.tsx"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. Phase 1 (Setup) → Phase 2 (Foundational).
2. Phase 3 (US1) → validar com T041 e a comparação visual das páginas públicas.
3. Com conteúdo real (T122), o portfólio já pode ir ao ar só com projetos publicados pelo backend.

### Incremental Delivery

1. US1 → portfólio navegável (MVP).
2. + US2 → página de projeto com vídeo, apresentação e áudio (portfólio público completo).
3. + US3 → login/logout, sem mudança para visitantes.
4. + US4 → estúdio: criar, editar, publicar, excluir.
5. + US5 → envio de vídeo.
6. + US6 → narração por IA e áudio.
7. Phase 9 → portões da constituição e integração real antes de considerar a feature pronta.

### Desenvolvimento paralelo ao backend

Todas as histórias rodam em `VITE_API_MODE=mock`. A troca para a API real é só a variável de
ambiente; T113 (contrato) e T114 (fluxos reais) confirmam a compatibilidade quando o backend
estiver disponível.

---

## Notes

- `[P]` = arquivos diferentes, sem dependência pendente.
- A feature só está pronta com os 5 portões verdes (quickstart §6), não apenas com componentes
  renderizados (briefing §20).
- Incompatibilidades com o backend são registradas em `research.md` §15 e levadas ao proprietário;
  nenhuma tarefa altera `backend/`, o contrato, a constituição ou `frontendRef/`.
- Commit após cada tarefa ou grupo lógico.
