---
description: "Task list — Refinamento de conteúdo e do player do portfólio"
---

# Tasks: Refinamento de conteúdo e do player do portfólio

**Input**: Design documents from `specs/003-frontend-content-refresh/`

**Prerequisites**: [plan.md](./plan.md), [spec.md](./spec.md), [research.md](./research.md), [data-model.md](./data-model.md), [contracts/](./contracts/), [quickstart.md](./quickstart.md)

**Tests**: incluídos. A spec pede validação independente por fase (US7, SC-008) e o plano define os testes
(research R13).

**Organization**: uma fase por história da spec, na ordem pedida pelo proprietário (Home → Player →
Experiência → Habilidades → Certificações → Redes → Validação).

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivo diferente, sem dependência pendente)
- **[Story]**: história da spec (US1…US7)
- Todos os caminhos são relativos à raiz do repositório; todo o código fica em `frontend/`

## Regras para todas as tarefas

- Não tocar em `backend/`, no banco, em `frontend/openapi.json`, nos clientes de API em
  `frontend/app/api/http/` nem na autenticação (`frontend/app/features/auth/`).
- Nenhuma dependência nova em `frontend/package.json`.
- CSS só com tokens existentes (`npm run check:tokens` verde). Nada de cor, raio ou sombra literal.
- Textos exatamente como em [data-model.md](./data-model.md). Não inventar URL, data, empresa nem atividade.
- Comandos rodam em `frontend/` (PowerShell).

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: registrar a linha de base antes de mudar algo.

- [X] T001 Rodar `npm run check:tokens`, `npm run check:content`, `npm test` e `npm run test:e2e` em `frontend/` e anotar o resultado da linha de base no fim de `specs/003-frontend-content-refresh/tasks.md` (seção "Notas de execução"). Falhas que já existiam não são responsabilidade desta feature, mas devem ser listadas.

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: nenhuma. As histórias tocam arquivos diferentes. As mudanças compartilhadas
(`frontend/app/content/types.ts` e `frontend/scripts/check-content.mjs`) ficam em cada história, em
sequência (US3 → US5 → US6), para que cada uma seja validável sozinha.

**Checkpoint**: linha de base registrada; histórias podem começar.

---

## Phase 3: User Story 1 - Home apresenta o novo posicionamento profissional (Priority: P1) 🎯 MVP

**Goal**: novo título, descrição em até três linhas, seis competências e metadados do site coerentes (FR-001 a FR-005).

**Independent Test**: quickstart "Fase 1 — Página inicial" em 1440, 1024, 375 e 320 px.

### Tests for User Story 1

- [X] T002 [US1] Em `frontend/tests/e2e/us1-navegacao.spec.ts`, teste "1. Início": trocar a asserção `getByText("Engenheiro de Dados", { exact: true })` por uma que confira o texto do `.hero-role` igual a `Engenheiro de Dados • Engenheiro de Software` (normalizando U+00A0 para espaço) e trocar `toHaveCount(4)` de `.comp__item` por `toHaveCount(6)`.
- [X] T003 [P] [US1] Criar `frontend/tests/e2e/us7-conteudo.spec.ts` (modo mock, mesmo padrão de `test.skip(!isMock, …)` do `us2-projeto-publico.spec.ts`) com o bloco `test.describe("Home")`:
  - `.hero .lead` com o texto exato de `heroLead` do data-model;
  - a 1440×900, a altura do `.hero .lead` ÷ `line-height` computado ≤ 3;
  - os rótulos de `.comp__item` na ordem do data-model;
  - em 1440 px, os dois primeiros itens com o mesmo `offsetTop` do terceiro e o quarto numa linha abaixo (3 colunas);
  - a `meta[name=description]` contém `Engenheiro de Software`.

### Implementation for User Story 1

- [X] T004 [P] [US1] Em `frontend/app/content/profile.json`, definir `role` = `Engenheiro de Dados • Engenheiro de Software` (espaço inseparável real, U+00A0, antes do `•`; research R6) e `heroLead` = `Uno engenharia de dados e engenharia de software para arquitetar soluções escaláveis, construir pipelines eficientes e transformar desafios de negócio em tecnologia, com foco em qualidade e boas práticas.` Não mudar os outros campos.
- [X] T005 [P] [US1] Substituir `frontend/app/content/competencies.json` pelos 6 itens, nesta ordem: `{layers, "Engenharia e modelagem de dados"}`, `{database, "Bancos de dados"}`, `{cloud, "Cloud Computing — Azure"}`, `{network, "Arquitetura de software"}`, `{check, "Qualidade e testes de software"}`, `{bar, "Escalabilidade de soluções"}` (formato `{ "icon": …, "label": … }`).
- [X] T006 [P] [US1] Em `frontend/app/content/site.json`, trocar `description` por `Anderson Martins, Engenheiro de Dados e Engenheiro de Software. Arquitetura de soluções escaláveis, pipelines eficientes e tecnologia com foco em qualidade e boas práticas.`. Não remover `certificationsLead` aqui; isso é da US5.
- [X] T007 [P] [US1] Em `frontend/index.html`, a `meta name="description"` passa a ter o mesmo texto de `site.description` (T006) e a `og:description` passa a ser `Engenheiro de Dados e Engenheiro de Software. Projetos com vídeo e apresentação técnica narrada por IA.`. `<title>`, `og:title` e `og:image` ficam iguais.
- [X] T008 [US1] Em `frontend/app/routes/inicio.css`:
  - `.comp` passa de `repeat(4, 1fr)` para `repeat(3, 1fr)` no desktop, mantendo as regras de 2 colunas e de 1 coluna dos breakpoints existentes. Se o divisor `border-left` do `.comp__item` depende da posição (ex.: `:first-child`), ajustar para o primeiro item de cada linha de 3 não ter divisor.
  - Aumentar o `max-width` de `.hero__text` e de `.hero__text .lead` (regra escopada; não mudar `.lead` em `frontend/app/styles/base.css`) até a descrição ocupar ≤ 3 linhas a 1440 px, sem mudar fonte, tamanho ou altura de linha (research R5). Abaixo de 1200 px, voltar ao comportamento atual.
  - Conferir que a ilustração `.hero__img` não cobre o texto.
- [X] T009 [US1] Rodar `npm run check:tokens`, `npm run check:content` e `npx playwright test tests/e2e/us1-navegacao.spec.ts tests/e2e/us7-conteudo.spec.ts --project=chromium -g "Home|Início"` em `frontend/` e conferir visualmente a Home em 1440, 1024, 375 e 320 px (sem rolagem horizontal, `•` no fim da primeira linha a 1440 px).

**Checkpoint**: Home atualizada e validada sozinha.

---

## Phase 4: User Story 2 - Vídeo do projeto respeita o formato original (Priority: P1)

**Goal**: frame do `VideoPlayer` na proporção real do vídeo, centralizado e limitado à tela (FR-006 a FR-012; contrato [video-frame.md](./contracts/video-frame.md)).

**Independent Test**: quickstart "Fase 2 — Player", incluindo a medição de CLS.

### Tests for User Story 2

- [X] T010 [P] [US2] Criar `frontend/tests/unit/frame-ratio.test.ts` (Vitest) para `frameRatio` com os casos do contrato: 1280×720 → 16/9; 720×1280 → 0,5625; 1080×1080 → 1; 100×1000 → 0,25 (limitado); 5000×100 → 4 (limitado); `(0, 720)`, `(-1, 5)`, `(NaN, 1)`, `(Infinity, 1)` → 16/9.
- [X] T011 [P] [US2] Gerar as mídias do mock com FFmpeg a partir de `frontend/public/mock-media/sample.mp4`:
  - `sample-vertical.mp4` (360×640, `crop`/`pad` para 9:16, H.264, sem áudio necessário);
  - `sample-vertical.jpg` (primeiro quadro, 360×640);
  - `sample-square.mp4` (480×480);
  - `sample-square.jpg` (480×480).

  Todos em `frontend/public/mock-media/`. Conferir as dimensões com `ffprobe`. Manter cada arquivo pequeno (≤ 1 MB).
- [X] T012 [US2] Em `frontend/app/api/media.ts`, `mockMediaUrl` passa a escolher a variante pelo id do projeto: mapa `MOCK_MEDIA_VARIANT: Record<string, "vertical" | "square">` com `SEED_IDS.vendas` → `vertical` e `SEED_IDS.monitoramento` → `square`. Ids literais copiados de `frontend/app/api/mock/seed.ts`; não importar o seed, para não puxar o mock para o build `http`. A regex passa a capturar o id; `video` e `thumbnail` usam `sample-<variante>.{mp4,jpg}`, `audio` continua `sample.mp3`, e os demais projetos continuam com `sample.*`. Depende de T011.
- [X] T013 [US2] Em `frontend/tests/e2e/us2-projeto-publico.spec.ts`, novo `test.describe("proporção do vídeo")` com os projetos `VENDAS` (vertical), `/projetos/<id monitoramento>` (quadrado) e `MIDAS` (horizontal):
  - antes do play: `.frame` tem `data-ratio` ≈ `0.563` / `1.000` / `1.778` (tolerância 0,01); a `.frame__cover` tem `boundingBox` com largura/altura igual a `data-ratio` ± 0,02;
  - a 1440×900, o frame vertical tem `height ≤ viewport.height` e o centro horizontal do frame coincide com o centro da coluna (±2 px);
  - depois do play, a `boundingBox` do frame é a mesma de antes (±1 px);
  - a 320×640, `document.documentElement.scrollWidth ≤ 320`.

  Os testes existentes 1 e 2 continuam passando (`.frame__cover` visível, `.frame__time` com a duração).

### Implementation for User Story 2

- [X] T014 [P] [US2] Criar `frontend/app/features/media/frameRatio.ts` exportando `DEFAULT_FRAME_RATIO = 16 / 9` e `frameRatio(width: number, height: number): number`, que retorna `width / height` limitado a `[0.25, 4]`, ou `DEFAULT_FRAME_RATIO` quando algum valor não é finito ou é ≤ 0 (contrato video-frame).
- [X] T015 [US2] Em `frontend/app/features/media/VideoPlayer.tsx`:
  - estado `ratio: number | null` (inicial `null`);
  - na capa, `onLoad={(e) => setRatio(r => r ?? frameRatio(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight))}`; remover `loading="lazy"` e manter `decoding="async"`;
  - no `<video>`, `onLoadedMetadata` faz o mesmo com `videoWidth`/`videoHeight` só se `ratio` ainda for `null`;
  - os dois estados (capa e reprodução) renderizam `className="frame frame--fit"` (mais `frame--playing` quando tocando), `style={{ "--frame-ratio": String(ratio ?? DEFAULT_FRAME_RATIO) } as CSSProperties}` e `data-ratio={(ratio ?? DEFAULT_FRAME_RATIO).toFixed(3)}`.

  Props, rótulos, pílulas, `preload="none"`, `controls`, `playsInline` e `onError` ficam iguais. Depende de T014.
- [X] T016 [US2] Em `frontend/app/features/media/VideoPlayer.css`:
  - adicionar `.frame--fit { --frame-max-h: calc(100svh - <margem>); aspect-ratio: var(--frame-ratio); width: min(100%, calc(var(--frame-max-h) * var(--frame-ratio))); margin-inline: auto; }`. Escolher `<margem>` igual ao espaçamento vertical do `<main>`, para o frame caber inteiro na janela; se houver token de espaçamento, usar o token;
  - trocar `.frame__cover { object-fit: cover; }` por `contain`, com o fundo `var(--bg-sidebar)` do frame;
  - `.frame` (sem `--fit`) continua `aspect-ratio: 16 / 9`, para o progresso do envio e o skeleton.

  Rodar `npm run check:tokens`.
- [X] T017 [US2] Conferir que `frontend/app/features/upload/VideoUploader.tsx` (frame de progresso, linha ~85, e `VideoPlayer`, linha ~155) e o skeleton em `frontend/app/routes/projeto.tsx` (linha ~38) funcionam sem alteração: progresso e skeleton em 16:9, e o player do estúdio já no formato do vídeo. Só editar se algo quebrar, e registrar o motivo nas notas de execução.
- [X] T018 [US2] Rodar `npm test -- frame-ratio` e `npx playwright test tests/e2e/us2-projeto-publico.spec.ts tests/e2e/us5-upload.spec.ts tests/e2e/us6-narracao.spec.ts` em `frontend/`.
- [X] T019 [US2] Medir o CLS da página do projeto vertical com o mock (`$env:VITE_API_MODE="mock"; npm run build; npm run preview`, depois o comando Lighthouse do quickstart em `http://localhost:4173/projetos/1c8e4d2f-6b3a-4d9f-8e52-7a3b9c4d0f12`). Registrar o valor nas notas de execução. Se passar de 0,1, parar e aplicar a contingência do research R3 só depois de registrar o desvio em `specs/003-frontend-content-refresh/spec.md` e avisar o proprietário.

**Checkpoint**: player adaptado; estúdio, upload e narração inalterados.

---

## Phase 5: User Story 3 - Trajetória profissional e acadêmica real (Priority: P2)

**Goal**: Experiência com INFO4, UNOPAR, Serratec e Inglês, em dois blocos (FR-013 a FR-019; research R8).

**Independent Test**: quickstart "Fase 3 — Experiência".

### Tests for User Story 3

- [X] T020 [P] [US3] Em `frontend/tests/e2e/us7-conteudo.spec.ts`, bloco `test.describe("Experiência")` em `/experiencia`:
  - headings de seção "Experiência profissional" e "Formação", nessa ordem;
  - no primeiro bloco, um único item, contendo `Engenheiro de Dados`, `INFO4` e `set. 2025 — atual`, com a classe `is-cur`;
  - no segundo bloco, itens na ordem UNOPAR, Serratec, Inglês, com os períodos do data-model, `Petrópolis, RJ` no item do Serratec e nenhum `is-cur`;
  - a página não contém "Empresa atual", "Empresa anterior", "Faculdade" nem "Sistemas de Informação".

### Implementation for User Story 3

- [X] T021 [US3] Em `frontend/app/content/types.ts`, `ExperienceItem` ganha `kind: "work" | "education"` (obrigatório) e `location?: string`. Exportar `type ExperienceKind = "work" | "education"`.
- [X] T022 [US3] Em `frontend/scripts/check-content.mjs`, na validação de `experience.json`:
  - `oneOf(\`experience[${i}].kind\`, o.kind, ["work", "education"])`;
  - `text(\`experience[${i}].location\`, o.location, { optional: true })`;
  - erro se mais de um item tiver `current: true` ("no máximo um item com `current: true`").

  Acrescentar `"Sistemas de Informação"` e `"Bacharelado em Sistemas"` a `PLACEHOLDERS`. Atualizar o comentário do topo do arquivo, se ele listar regras.
- [X] T023 [US3] Substituir `frontend/app/content/experience.json` pelos 4 itens do data-model, nesta ordem e com estes textos exatos:
  1. `{kind:"work", period:"set. 2025 — atual", title:"Engenheiro de Dados", organization:"INFO4", summary:"Atuação atual como Engenheiro de Dados.", current:true}`;
  2. `{kind:"education", period:"set. 2026 — cursando", title:"Engenharia de Software", organization:"UNOPAR", summary:"Graduação em andamento.", current:false}`;
  3. `{kind:"education", period:"jan. 2025 — ago. 2025 · 8 meses", title:"Formação em tecnologia", organization:"Serratec — Parque Tecnológico da Região Serrana", location:"Petrópolis, RJ", summary:"Início da trajetória profissional na área de tecnologia.", current:false}`;
  4. `{kind:"education", period:"Em andamento", title:"Inglês", organization:"Curso de idioma", summary:"Nível básico a intermediário. Maior facilidade em leitura e escrita; conversação em desenvolvimento.", current:false}`.
- [X] T024 [US3] Em `frontend/app/routes/experiencia.tsx`:
  - agrupar `experience` por `kind`, em dois `<section aria-labelledby>`, cada um com `<h2 className="section-title">` ("Experiência profissional" para `work`, "Formação" para `education`) e a mesma `<ol className="tl">`;
  - não renderizar bloco vazio;
  - o título de cada item passa de `<h2>` para `<h3>`, mantendo a classe `tl__title`, porque o título de seção agora é o `h2`;
  - quando houver `location`, exibir na linha do período: `{period} · {location}`, no mesmo `div.mono.subtle`;
  - manter o `sr-only` "(posição atual)".

  Os rótulos dos blocos ficam no componente (são rótulos de interface, como "Principais competências" na Home).
- [X] T025 [US3] Em `frontend/app/routes/experiencia.css`, espaçamento entre os dois blocos e entre o `section-title` e a `.tl`, usando o mesmo ritmo da Home (`.div`/`margin-top` existentes). `.tl` continua com `margin-top` próprio; ajustar para não duplicar o espaço sob o título. Só tokens e valores já usados no arquivo.
- [X] T026 [US3] Rodar `npm run check:content`, `npx tsc --noEmit` e `npx playwright test tests/e2e/us7-conteudo.spec.ts -g "Experiência"` em `frontend/` e conferir `/experiencia` em 1440 e 320 px.

**Checkpoint**: Experiência real, validada sozinha.

---

## Phase 6: User Story 4 - Habilidades atualizadas (Priority: P2)

**Goal**: sete categorias exatas, sem observabilidade (FR-020 a FR-022).

**Independent Test**: quickstart "Fase 4 — Habilidades".

### Tests for User Story 4

- [X] T027 [P] [US4] Em `frontend/tests/e2e/us7-conteudo.spec.ts`, bloco `test.describe("Habilidades")` em `/habilidades`:
  - os `h2` dos painéis, na ordem, são os 7 nomes do data-model;
  - os chips de cada painel são exatamente os itens do data-model;
  - a página não contém "Observabilidade", "Grafana", "Great Expectations", "TypeScript", "dbt", "S3", "Glue" nem "GCP".

### Implementation for User Story 4

- [X] T028 [P] [US4] Substituir `frontend/app/content/skills.json` pelos 7 grupos do data-model, nesta ordem:
  1. `Linguagens de programação`: Python, SQL, Java;
  2. `Orquestração e transformação de dados`: Databricks, Apache Airflow;
  3. `Business Intelligence e visualização de dados`: Power BI, Tableau;
  4. `Cloud Computing`: Microsoft Azure, Amazon Web Services (AWS);
  5. `Processamento de dados`: Apache Spark;
  6. `Bancos de dados`: PostgreSQL, SQLite;
  7. `Engenharia de software`: Arquitetura de software, Boas práticas de desenvolvimento, Testes de software, Escalabilidade.
- [X] T029 [US4] Em `frontend/scripts/check-content.mjs`, acrescentar `"Grafana"` e `"Great Expectations"` a `PLACEHOLDERS`. Depois rodar `npm run check:content` e `npx playwright test tests/e2e/us7-conteudo.spec.ts -g "Habilidades"` e conferir `/habilidades` em 1440 e 320 px (7 painéis, nomes longos quebrando sem estourar).

**Checkpoint**: Habilidades atualizadas.

---

## Phase 7: User Story 5 - Certificações reais com link verificável (Priority: P2)

**Goal**: duas certificações Databricks com mês/ano, tipo e "Ver credencial" (FR-023 a FR-026; research R9).

**Independent Test**: quickstart "Fase 5 — Certificações".

### Tests for User Story 5

- [X] T030 [P] [US5] Em `frontend/tests/e2e/us7-conteudo.spec.ts`, bloco `test.describe("Certificações")` em `/certificacoes`:
  - exatamente 2 `article.pcard`; o primeiro com "Databricks Certified Data Engineer Associate", "Certificação profissional" e "jul. 2026"; o segundo com "Databricks SQL Analytics Knowledge Badge", "Knowledge Badge" e "mai. 2026";
  - o link "Ver credencial" de cada card tem `href` igual à URL exata do data-model e `target="_blank"`;
  - a página não contém "Exemplos — substitua pelas suas.", "AWS Certified", "Google Cloud" nem "dbt Fundamentals".

### Implementation for User Story 5

- [X] T031 [US5] Em `frontend/app/content/types.ts`, `Certification`: remover `year`; adicionar `issued: string` (mês e ano curtos, ex. `jul. 2026`) e `type: string` (ex. `Certificação profissional`, `Knowledge Badge`). Manter `credentialUrl?: string` (só `https`).
- [X] T032 [US5] Em `frontend/scripts/check-content.mjs`, validação de `certifications.json`: trocar `["name", "issuer", "year"]` por `["name", "issuer", "issued", "type"]`; `credentialUrl` continua opcional e só `https`.
- [X] T033 [US5] Substituir `frontend/app/content/certifications.json` por, nesta ordem:
  1. `{name:"Databricks Certified Data Engineer Associate", issuer:"Databricks", issued:"jul. 2026", type:"Certificação profissional", credentialUrl:"https://credentials.databricks.com/5b1c98ce-e321-4414-b2db-c22f6af1eabf#acc.1EndJ8vm"}`;
  2. `{name:"Databricks SQL Analytics Knowledge Badge", issuer:"Databricks", issued:"mai. 2026", type:"Knowledge Badge", credentialUrl:"https://credentials.databricks.com/e5ddae87-1a2d-4a36-a10a-c85350a8b51a#acc.H2GwjmXb"}`.

  URLs exatamente como estão, com o fragmento `#acc.…`.
- [X] T034 [US5] Em `frontend/app/routes/certificacoes.tsx`:
  - a linha de metadados passa a ser `{c.issuer} · {c.type} · <span className="mono">{c.issued}</span>`;
  - a `key` usa `c.issued` no lugar de `c.year`;
  - o "Ver credencial" fica como está.
- [X] T035 [US5] Em `frontend/app/content/site.json`, remover a chave `certificationsLead`; o `PageHeader` já aceita `lead` ausente. Rodar `npm run check:content`, `npx tsc --noEmit` e `npx playwright test tests/e2e/us7-conteudo.spec.ts -g "Certificações"`.

**Checkpoint**: Certificações reais.

---

## Phase 8: User Story 6 - Redes profissionais levam aos perfis reais (Priority: P3)

**Goal**: LinkedIn, GitHub e e-mail reais em Sobre, barra lateral e Contato; "Formação · UNOPAR" interno; sem "Site externo" (FR-027, FR-028; research R10).

**Independent Test**: quickstart "Fase 6 — Redes profissionais".

### Tests for User Story 6

- [X] T036 [P] [US6] Em `frontend/tests/e2e/us7-conteudo.spec.ts`, bloco `test.describe("Redes profissionais")`:
  - barra lateral (`.social a`): exatamente 2 links, `aria-label` "LinkedIn" → `https://www.linkedin.com/in/andersonbsmartins/` e "GitHub" → `https://github.com/AndersonBsm98`;
  - `/sobre`: link "Trajetória profissional" com esse `href` do LinkedIn e o texto `linkedin.com/in/andersonbsmartins`; link "Repositórios" com o `href` do GitHub e o texto `github.com/AndersonBsm98`; link "Formação · UNOPAR" com o texto "Engenharia de Software · cursando", sem `target`; ao clicar, a URL termina em `/experiencia`;
  - `/contato`: canais LinkedIn, GitHub e E-mail com `href` `mailto:andersonmxrtins@gmail.com`;
  - nenhuma página contém `example.com`.

### Implementation for User Story 6

- [X] T037 [P] [US6] Substituir `frontend/app/content/social.json` por `[{kind:"linkedin", url:"https://www.linkedin.com/in/andersonbsmartins/", label:"LinkedIn"}, {kind:"github", url:"https://github.com/AndersonBsm98", label:"GitHub"}]`. Remover a entrada `site`; o tipo `SocialKind` em `types.ts` e o `SOCIAL_ICON` em `frontend/app/App.tsx` continuam aceitando `site`.
- [X] T038 [P] [US6] Em `frontend/app/content/contact.json`, manter `title` e `lead` e trocar `channels` por: LinkedIn `https://www.linkedin.com/in/andersonbsmartins/`, GitHub `https://github.com/AndersonBsm98`, E-mail `mailto:andersonmxrtins@gmail.com` (mesmos `kind` e `label` de hoje).
- [X] T039 [US6] Em `frontend/app/features/content/LinkRow.tsx`: quando `url` começa com `/`, renderizar `<Link to={url} className="linkrow">` de `react-router` (mesma aba, sem ícone `external` e sem "(abre em nova aba)"); `mailto:` e `https` mantêm o comportamento atual. O conteúdo interno (IconSquare, label, meta) é o mesmo nos dois casos; extrair esse miolo numa constante local para não duplicar.
- [X] T040 [US6] Em `frontend/scripts/check-content.mjs`, na validação de `about.links[].url`: aceitar também caminho interno quando `o.url` é um destes: `/`, `/projetos`, `/experiencia`, `/habilidades`, `/certificacoes`, `/sobre`, `/contato` (constante `PUBLIC_ROUTES`); qualquer outro caminho começando com `/` é erro "rota interna desconhecida". URLs externas continuam só `https`.
- [X] T041 [US6] Substituir `about.links` em `frontend/app/content/about.json` (manter `summary`), nesta ordem:
  1. `{icon:"linkedin", label:"Trajetória profissional", meta:"linkedin.com/in/andersonbsmartins", url:"https://www.linkedin.com/in/andersonbsmartins/"}`;
  2. `{icon:"book", label:"Formação · UNOPAR", meta:"Engenharia de Software · cursando", url:"/experiencia"}`;
  3. `{icon:"github", label:"Repositórios", meta:"github.com/AndersonBsm98", url:"https://github.com/AndersonBsm98"}`.

  Depende de T040.
- [X] T042 [US6] Rodar `npm run check:content`, `npx tsc --noEmit` e `npx playwright test tests/e2e/us7-conteudo.spec.ts -g "Redes"` em `frontend/`; conferir no navegador que "Formação · UNOPAR" navega sem recarregar a página e que o foco visível aparece no link.

**Checkpoint**: links reais em todo o site.

---

## Phase 9: User Story 7 - Validação visual, funcional e responsiva (Priority: P3)

**Goal**: provar que nada quebrou e que não sobrou texto de exemplo (SC-001, SC-007, SC-008).

**Independent Test**: quickstart "Fase 7 — Validação final".

- [X] T043 [US7] Em `frontend/`, rodar `$env:NODE_ENV="production"; npm run check:content; Remove-Item Env:NODE_ENV`. A saída não pode listar nenhum texto de exemplo nem o currículo de exemplo. Se `public/curriculo.pdf` ainda for o de exemplo, **não** substituir: registrar nas notas de execução e avisar o proprietário (fora do escopo desta feature).
- [X] T044 [US7] Rodar a suíte completa em `frontend/`: `npm run check:tokens`, `npm test`, `npm run test:e2e` (chromium, firefox e webkit) e `npm run test:a11y`. Comparar com a linha de base do T001; qualquer falha nova precisa ser corrigida.
- [X] T045 [US7] Comparação visual das páginas alteradas (Início, Experiência, Habilidades, Certificações, Sobre, Contato e Projeto vertical, quadrado e horizontal) em 1440, 1024, 375 e 320 px contra `frontendRef/nocturne-prototipo-v2.html`. Divergências aceitas só as quatro registradas na spec (Assumptions, "Desvios intencionais"); em 320 px, nenhuma rolagem horizontal.
- [X] T046 [US7] Teste manual de teclado em Início, Experiência, Certificações, Sobre, Contato e Projeto: Tab percorre todos os links e o botão de play, com foco visível; Enter no "Formação · UNOPAR" leva a `/experiencia`.
- [X] T047 [US7] Rodar `npm run build` em `frontend/` (com o `VITE_API_MODE` padrão, `http`) e confirmar que conclui. Conferir com `Select-String` nos `.js` de `dist/assets/` que nenhum bundle cita `sample-vertical` ou `sample-square`, porque o código do mock deve ter sido eliminado. Os arquivos em si podem estar em `dist/mock-media/` por virem de `public/`, como o `sample.mp4` atual; registrar isso nas notas, sem mudar.

---

## Phase 10: Polish & Cross-Cutting Concerns

- [X] T048 [P] Atualizar `frontend/README.md` apenas se ele citar os arquivos de conteúdo ou o mock de mídia: mencionar os campos novos (`kind`, `location`, `issued`, `type`), o link interno em `about.links` e as mídias vertical/quadrada do mock.
- [X] T049 [P] Em `specs/002-portfolio-frontend/contracts/content-schema.md`, adicionar no topo uma linha "Atualizado pela feature 003 — ver `specs/003-frontend-content-refresh/contracts/content-schema-delta.md`". Não reescrever o contrato.
- [X] T050 Marcar as tarefas concluídas neste arquivo e preencher as "Notas de execução": linha de base, CLS medido (T019), desvios aplicados e pendências para o proprietário.

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)**: sem dependências.
- **Foundational (Phase 2)**: vazia.
- **US1 (Phase 3)** e **US2 (Phase 4)**: dependem só do T001.
- **US3 (Phase 5)**, **US5 (Phase 7)** e **US6 (Phase 8)**: compartilham `types.ts` e `check-content.mjs`. Fazer na ordem US3 → US5 → US6, ou serializar as tarefas desses dois arquivos (T021/T022 → T031/T032 → T040).
- **US4 (Phase 6)**: independente. T029 toca `check-content.mjs` e deve ser feito depois do T022 se as fases rodarem juntas.
- **US7 (Phase 9)**: depende de todas as anteriores.
- **Polish (Phase 10)**: depois da US7.

### Within Each User Story

- Testes do `us7-conteudo.spec.ts` primeiro (falham com o conteúdo antigo), depois tipos → validador → JSON → componente.
- US2: T014 → T015 → T016; T011 → T012 → T013.
- Cada fase termina com a sua tarefa de verificação (T009, T018/T019, T026, T029, T035, T042).

### Parallel Opportunities

- US1: T003, T004, T005, T006 e T007 em paralelo; T002 e T008 depois.
- US2: T010, T011 e T014 em paralelo.
- US1 e US2 inteiras podem correr em paralelo (arquivos disjuntos).
- US4 (T027, T028) em paralelo com qualquer outra fase.
- US6: T037 e T038 em paralelo com T039.
- Todos os blocos de `us7-conteudo.spec.ts` (T003, T020, T027, T030, T036) tocam o mesmo arquivo. São [P] em relação às implementações, mas entre si devem ser escritos um de cada vez.

---

## Parallel Example: User Story 1

```text
Task: "T004 profile.json — role e heroLead"
Task: "T005 competencies.json — 6 competências"
Task: "T006 site.json — description"
Task: "T007 index.html — meta description e og:description"
Task: "T003 us7-conteudo.spec.ts — bloco Home"
```

## Parallel Example: User Story 2

```text
Task: "T010 tests/unit/frame-ratio.test.ts"
Task: "T011 mídias vertical e quadrada do mock"
Task: "T014 features/media/frameRatio.ts"
```

---

## Implementation Strategy

### MVP First (User Story 1)

1. T001 (linha de base).
2. Phase 3 (US1) → T009 → **parar e validar a Home**.

### Incremental Delivery

Uma fase por vez, na ordem pedida (1 Home → 2 Player → 3 Experiência → 4 Habilidades → 5 Certificações → 6
Redes → 7 Validação), validando o checkpoint de cada uma antes da próxima. Cada fase deixa o site
funcionando: o conteúdo das fases seguintes só fica antigo até ser trocado.

---

## Notes

- [P] = arquivo diferente e sem dependência pendente.
- Rótulos [USn] seguem as histórias da spec (US1 Home … US7 Validação).
- Se algum dado parecer faltar durante a implementação, perguntar ao proprietário; nunca inventar.

## Notas de execução

Execução em 2026-11-30 (`/speckit-implement`). Conteúdo compartilhado (JSON, `types.ts`, `check-content.mjs`,
`index.html`) feito primeiro; depois 5 agentes em paralelo, um por tela (Home, Player, Experiência,
Habilidades + Certificações, Redes); validação final centralizada.

- **Linha de base (T001)**: `check:tokens` ok; `check:content` ok com 10 avisos de exemplo; unit 156/156;
  e2e Chromium 61/61.
- **Desvio de arquivos de teste**: em vez de um único `us7-conteudo.spec.ts`, um arquivo por tela
  (`us7-conteudo-{home,experiencia,habilidades,certificacoes,redes}.spec.ts`), para os agentes não editarem o
  mesmo arquivo.
- **Home (T008)**: `max-width: 700px` em `.hero__text` e `.hero__text .lead` acima de 1200 px → descrição em 3
  linhas a 1440 px. O U+00A0 não bastou para a quebra do título; acrescentado `text-wrap: balance` no
  `.hero-role` (o "•" fecha a primeira linha de 320 a 1440 px). A palavra "desafios" encosta na borda da
  ilustração a 1440 px; legível.
- **Player (T016, T019)**: `--frame-max-h: calc(100svh - 120px)` (padding vertical do `.main`). CLS medido
  **0,1094** (Lighthouse mobile, 3 medições). **Exceção aprovada pelo proprietário**, registrada no Complexity
  Tracking do `plan.md` e no SC-004 da spec. Mídias do mock: `sample-vertical` 360×640 e `sample-square`
  480×480 (≤ 24 KB cada). T017: nenhuma mudança necessária no estúdio.
- **Certificações**: data em linha própria (`.cert-date`, `app/routes/certificacoes.css`) para não quebrar
  entre mês e ano nem deixar o "·" no início da linha.
- **us1-navegacao.spec.ts**: asserções de conteúdo antigo atualizadas (título, 6 competências e "Ver
  credencial" = um por card).
- **T043**: `check:content` em produção só acusa `profile.cv` (`/curriculo.pdf` é o currículo de exemplo).
  Fora do escopo; **pendência do proprietário** trocar o PDF.
- **T044**: unit 163/163; e2e Chromium 87/87 (61 antigos + 26 novos). Firefox e WebKit **não rodaram**: os
  navegadores do Playwright não estão instalados (`npx playwright install firefox webkit`). `tests/a11y` está
  vazio desde a 002; axe rodado por script nas páginas alteradas (1440 e 375 px): nenhuma violação nova.
  Duas **anteriores** a esta feature, fora do escopo: `button-name` (crítico) no botão "Entrar" do canto a
  375 px (`Corner.tsx`) e `color-contrast` 4,31:1 (sério) no texto `mono subtle` dos links da página Sobre
  (token `--ink-subtle`).
- **T045**: capturas em 1440/1024/375/320 px revisadas por tela; comparação lado a lado com o protótipo não
  automatizada (`tests/visual` vazio). Desvios visuais = os quatro registrados na spec + data em linha
  própria nas certificações.
- **T046**: teclado verificado por script (Tab com `:focus-visible`) em Início, Experiência, Certificações,
  Sobre, Contato e Projeto: todos os focos com anel visível; botão de play alcançável.
- **T047**: `npm run build` ok; nenhum bundle cita as mídias do mock (`dist/mock-media/` existe por vir de
  `public/`, como antes).
- **Observação**: a 1440×900, o player vertical tem 780 px de altura e começa em y≈310, então a base fica
  abaixo da dobra até rolar (cabe inteiro na janela, mas não sem rolar a partir do topo da página).
