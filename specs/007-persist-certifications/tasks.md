# Tasks: Certificações persistidas e gerenciadas pelo portfólio

**Input**: Design documents from `/specs/007-persist-certifications/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/certifications-api.md, quickstart.md

**Tests**: incluídos, porque o portão funcional da constituição os exige. Em cada história, escrever os testes antes
do código e vê-los falhar.

**Organization**: tarefas agrupadas por história, para entregar e validar cada uma sozinha.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa aberta)
- **[Story]**: história atendida (US1 a US4)
- Caminhos relativos a `D:\portifolio`. O projeto não é um repositório git: não há commits como pontos de retorno.

---

## Phase 1: Setup

**Purpose**: ponto de partida conhecido

- [X] T001 Subir um Postgres descartável e informar sua URL em `TEST_DATABASE_URL` (nunca o Supabase), rodar `backend/tests` (exceto `live`, `gemini`, `openrouter`) e registrar falhas por nome em specs/007-persist-certifications/validation/baseline.md. Esperado: 5 falhas da 006 (`test_contract.py::test_openapi_matches_contract`, 3 em `test_narration_review.py`, `test_projects.py::test_create_draft_with_only_title`)
- [X] T002 Rodar `npx tsc --noEmit`, `check:tokens`, `check:content`, Vitest e Playwright `us1`/`us7` em frontend/ e acrescentar o resultado em specs/007-persist-certifications/validation/baseline.md

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: tabela, migração e separação de `experiences`, usadas por todas as histórias

**⚠️ CRITICAL**: nenhuma história começa antes do fim desta fase

- [X] T003 [P] Criar o modelo `Certification` em backend/app/certifications/models.py (e `__init__.py`), tabela `public.certifications`: `id` UUID PK `gen_random_uuid()`; `name` VARCHAR(120) NOT NULL; `issued_on` DATE NOT NULL com CHECK dia = 1; `credential_url` VARCHAR(500) NULL; `issuer` VARCHAR(120) NULL; `type` VARCHAR(120) NULL; `created_at` e `updated_at` TIMESTAMPTZ NOT NULL `now()`
- [X] T004 Registrar o modelo e a tabela em backend/alembic/env.py (`ALLOWED_TABLES`) e em backend/tests/conftest.py (import, `DROP TABLE` e `TRUNCATE`) (depende de T003)
- [X] T005 Escrever em backend/tests/test_database.py os 5 cenários da tabela "Migração" do quickstart.md, em banco descartável próprio: `0003` → head; `0004` → head com certificação extra; período "2026?" aborta sem perda; head → `0004` → head; acesso de `nocturne_api` e bloqueio de `anon`. Incluir o tipo com mais de 120 caracteres abortando e atualizar a versão esperada para `0005_certifications` (depende de T004)
- [X] T006 Criar backend/alembic/versions/0005_certifications.py (`down_revision = "0004_experiences"`, sem alterar a `0004`) conforme data-model.md §2: criar tabela com RLS, REVOKE de `anon`/`authenticated`, GRANT e policy de `nocturne_api` (quando os roles existem); validar e converter os períodos pt-BR, abortando com `id` e motivo; copiar preservando `id` e `created_at`, conferir a contagem e apagar da origem; trocar `experiences_kind_check` por `('work', 'education')` e remover `experiences.credential_url`; downgrade inverso, com opcionais nulos virando "—" (depende de T005)
- [X] T007 Em backend/tests/test_experiences.py, usar item `work`/`education` e exigir 422 para `kind = certification` e para `credential_url` (depende de T004)
- [X] T008 Remover `certification` e `credential_url` de backend/app/experiences/models.py e backend/app/experiences/schemas.py (inclusive os validadores que só serviam a eles) (depende de T006 e T007)

**Checkpoint**: migração e testes de `experiences` passam; banco real intocado

---

## Phase 3: User Story 1 - Visitante vê as certificações guardadas no banco (Priority: P1) 🎯 MVP

**Goal**: página Certificações lê o cadastro, sem login, na ordem correta

**Independent Test**: com as 2 certificações migradas, abrir `/certificacoes` sem login: mesmos nomes, datas e links de hoje, nenhuma ação

### Tests for User Story 1

- [X] T009 [P] [US1] Criar backend/tests/test_certifications.py com o `GET /certifications`: público, lista vazia, formato do contrato (sem `created_at`/`updated_at`, `issued` como `AAAA-MM`), ordem `issued_on DESC, created_at DESC, id`
- [X] T010 [P] [US1] Em frontend/tests/unit/format.test.ts, testar `formatMonthYear("2026-07")` → "jul. 2026", "2026-05" → "mai. 2026" e inválido → ""
- [X] T011 [P] [US1] Em frontend/tests/e2e/us7-conteudo-certificacoes.spec.ts, manter os 2 cards e cobrir: card sem link, estado vazio ("Nenhuma certificação cadastrada."), erro com "Tentar de novo" (`?mock=erro`), nenhuma ação para visitante, nome longo sem rolagem em 320 px. Em frontend/tests/e2e/us7-conteudo-experiencia.spec.ts, exigir só os blocos Experiência profissional e Formação e trocar o teste de adicionar/excluir certificação por um de formação

### Implementation for User Story 1

- [X] T012 [US1] Criar `CertificationOut` em backend/app/certifications/schemas.py e `GET /certifications` em backend/app/certifications/router.py; registrar o router em backend/app/main.py e a rota em backend/tests/test_contract.py (depende de T009)
- [X] T013 [US1] Em frontend/app/api/types.ts, criar `Certification`, `CertificationInput` e `CertificationsApi` (`list`, `create`, `update`, `remove`) e tirar `certification` e `credential_url` dos tipos de experiência; criar `CERTIFICATION_NOT_FOUND` ali e em frontend/app/lib/errors.ts, ajustando a contagem em frontend/tests/unit/errors.test.ts
- [X] T014 [P] [US1] Criar `formatMonthYear` em frontend/app/lib/format.ts (depende de T010)
- [X] T015 [US1] Criar os 4 métodos em frontend/app/api/http/certifications.ts e em frontend/app/api/mock/certifications.ts (seed próprio com as 2 certificações, `localStorage`, cenários `vazio` e `erro`, ordem e códigos do contrato, `requireSession` nas escritas) e ligá-los em frontend/app/api/index.ts, http/index.ts e mock/index.ts (depende de T013)
- [X] T016 [US1] Criar frontend/app/features/certifications/useCertifications.ts com `loading`/`ready`/`error`, `retry`, cancelamento ao desmontar e atualização local; nenhum conteúdo fixo de reserva (depende de T015)
- [X] T017 [US1] Refazer frontend/app/routes/certificacoes.tsx e certificacoes.css com os cards atuais, skeleton na dimensão do card com `aria-busy`, vazio e erro; emissor, tipo e link só quando existirem (depende de T014 e T016)
- [X] T018 [US1] Remover certificações de frontend/app/routes/experiencia.tsx (bloco, link de credencial) e de frontend/app/features/experiences/NewExperienceDialog.tsx, staticExperiences.ts e frontend/app/api/mock/experiences.ts, trocando a chave do `localStorage` para descartar dados antigos (depende de T013 e T017)
- [X] T019 [US1] Remover frontend/app/content/certifications.json, o tipo em content/types.ts, o export em content/index.ts e a regra em frontend/scripts/check-content.mjs (depende de T018)

**Checkpoint**: US1 funciona sozinha; `/experiencia` sem certificações

---

## Phase 4: User Story 2 - Proprietário adiciona uma certificação (Priority: P1)

**Goal**: cadastrar nome, data e link sem publicar o site

**Independent Test**: entrar, adicionar, recarregar e ver a certificação também como visitante

### Tests for User Story 2

- [X] T020 [P] [US2] Em backend/tests/test_certifications.py, testar `POST`: 201 e persistência, 401 sem login, opcional ausente = `null`, trim, e 422 com `details[].field` para nome vazio ou > 120, `issued` inválido ou ano fora de 1950–2100, link não `https`, sem host ou > 500, `issuer`/`type` vazios ou > 120, campo desconhecido
- [X] T021 [P] [US2] Criar frontend/tests/unit/certification-validation.test.ts com os mesmos limites (opcional vazio vira `null`)
- [X] T022 [P] [US2] Criar frontend/tests/e2e/us2-certificacoes-adicionar.spec.ts: sucesso na posição da data, persistência ao recarregar, erros por campo com foco no primeiro, clique duplo cria um só, cancelar não grava, sessão expirada abre o login e mantém o preenchimento

### Implementation for User Story 2

- [X] T023 [US2] Criar `CertificationInput` (`extra="forbid"`) em backend/app/certifications/schemas.py: `name` 1–120 após trim; `issued` `AAAA-MM`, ano 1950–2100, gravado no dia 1; `credential_url` até 500, `https` com host, ou `null`; `issuer` e `type` 1–120 após trim, ou `null`; erro de data reportado no campo `issued`. Criar `POST /certifications` com `get_current_user` em backend/app/certifications/router.py e registrar a rota em backend/tests/test_contract.py (depende de T020)
- [X] T024 [P] [US2] Criar frontend/app/features/certifications/validation.ts com os limites de T021 (depende de T021)
- [X] T025 [US2] Criar frontend/app/features/certifications/CertificationDialog.tsx: nome, grupo "Data de emissão" (`select` de mês e ano numérico), link, emissor e tipo; trava síncrona por ref e botão em loading; erros do servidor por campo; 401 mantém o preenchimento (depende de T024)
- [X] T026 [US2] Ligar "Adicionar" no `PageHeader` de frontend/app/routes/certificacoes.tsx, só com `isStudio` e lista `ready`, via `useRequireOwner`, com toast e reordenação local (depende de T025)

**Checkpoint**: US1 e US2 funcionam

---

## Phase 5: User Story 3 - Proprietário edita uma certificação (Priority: P2)

**Goal**: corrigir dados sem recriar

**Independent Test**: alterar o link de uma certificação e conferir o novo destino como visitante

### Tests for User Story 3

- [X] T027 [P] [US3] Em backend/tests/test_certifications.py, testar `PUT`: 200 com todos os campos, opcionais para `null`, `created_at` mantido e `updated_at` renovado, 401, 404 `CERTIFICATION_NOT_FOUND` sem criar, 422 pelas regras do `POST` e para id inválido
- [X] T028 [P] [US3] Criar frontend/tests/e2e/us3-certificacoes-editar.spec.ts: dados atuais no formulário, salvar reordena e persiste, cancelar não muda, erros por campo, esvaziar opcional some do card, item excluído em outra aba avisa, relê e não recria

### Implementation for User Story 3

- [X] T029 [US3] Criar `PUT /certifications/{id}` em backend/app/certifications/router.py, com `get_current_user`, `updated_at` e 404, e registrar a rota em backend/tests/test_contract.py (depende de T027)
- [X] T030 [P] [US3] Acrescentar o ícone `edit` (traço 1.75, viewBox 24) ao mapa de frontend/app/components/ui/Icon.tsx
- [X] T031 [US3] Aceitar um item em frontend/app/features/certifications/CertificationDialog.tsx (título e botão de edição, campos preenchidos, `update`; 404 avisa, fecha e relê) e ligar "Editar {nome}" nos cards de frontend/app/routes/certificacoes.tsx (depende de T028 e T030)

**Checkpoint**: US1 a US3 funcionam

---

## Phase 6: User Story 4 - Proprietário exclui uma certificação (Priority: P2)

**Goal**: remover com confirmação

**Independent Test**: excluir e conferir, como visitante, que não aparece mais

### Tests for User Story 4

- [X] T032 [P] [US4] Em backend/tests/test_certifications.py, testar `DELETE`: 204, 401 sem remover, 404 na segunda vez, 422 para id inválido
- [X] T033 [P] [US4] Criar frontend/tests/e2e/us4-certificacoes-excluir.spec.ts: confirmar remove e persiste, cancelar e `Escape` não mudam, já excluída avisa e relê, excluir a última mostra o estado vazio

### Implementation for User Story 4

- [X] T034 [US4] Criar `DELETE /certifications/{id}` em backend/app/certifications/router.py e registrar a rota em backend/tests/test_contract.py (depende de T032)
- [X] T035 [US4] Ligar "Excluir {nome}" e `ConfirmDialog` destrutivo em frontend/app/routes/certificacoes.tsx, com 404 avisando e relendo (depende de T033)

**Checkpoint**: CRUD completo

---

## Phase 7: Polish & Cross-Cutting Concerns

- [X] T036 [P] Documentar `/certifications`, `/experiences` e a migração em backend/README.md e frontend/BACKEND_INTEGRATION.md
- [X] T037 [P] Criar frontend/tests/a11y/certificacoes.spec.ts: axe na página (visitante e proprietário), diálogos e erro; teclado completo e retorno do foco
- [ ] T038 Portão visual: capturas de `/certificacoes` e `/experiencia` em 1440, 1024, 375 e 320 px, com todos os estados, comparadas ao protótipo, em specs/007-persist-certifications/validation/visual.md
- [ ] T039 Portão de performance: Lighthouse móvel em `/certificacoes` (Performance e Accessibility ≥ 90, LCP ≤ 2,5 s, CLS ≤ 0,1), em specs/007-persist-certifications/validation/performance.md
- [ ] T040 Rodar a seção "Automatizado" e a "Manual" do quickstart.md contra banco descartável, incluindo o cronômetro de < 1 min (SC-001), e comparar com validation/baseline.md: nenhuma falha nova; registrar em specs/007-persist-certifications/validation/final.md (depende de T036 a T039)
- [ ] T041 **Proprietário**: aprovar, fazer backup, parar o backend e aplicar no Supabase a seção "Banco real" de specs/007-persist-certifications/quickstart.md (inclui a `0004`); conferir as 2 certificações no site (depende de T040)

---

## Dependencies & Execution Order

- **Setup (T001–T002)** → **Foundational (T003–T008)** → histórias → **Polish (T036–T041)**.
- **US1** depende só da Foundational.
- **US2** usa o cliente e a página da US1.
- **US3** reutiliza o diálogo e o schema da US2.
- **US4** depende da US1 (os testes usam itens do seed); pode vir antes da US2 ou US3.

```text
Setup → Foundational → US1 ─┬─→ US2 → US3 ─┐
                            └─→ US4 ───────┴─→ Polish → T041 (proprietário)
```

`test_certifications.py`, `test_contract.py`, `router.py` e `certificacoes.tsx` são compartilhados entre histórias:
se duas correrem juntas, editar esses arquivos em sequência.

## Parallel Examples

- **Foundational**: sequencial, salvo T003.
- **US1**: T009, T010 e T011 juntas; depois T014 em paralelo a T013.
- **US2**: T020, T021 e T022 juntas; T024 em paralelo a T023.
- **US3**: T027, T028 e T030 juntas; T029 em paralelo a T031.
- **US4**: T032 e T033 juntas; T034 em paralelo a T035.

## Implementation Strategy

- **MVP**: Setup, Foundational e US1: as certificações passam a vir do banco. Não publicar antes de T041, pois a página
  deixa de ter conteúdo fixo.
- **Incremental**: US2 (adicionar), US3 (editar), US4 (excluir), validando em cada checkpoint.
- O banco real só é tocado na T041, pelo proprietário.

## Cobertura

| Requisito | Tarefas |
|-----------|---------|
| FR-001, FR-002, FR-003 | T003, T006, T023 |
| FR-004, FR-005 | T009, T012, T014, T017 |
| FR-006, FR-011 | T020–T026 |
| FR-007 | T032–T035 |
| FR-008 | T027–T031 |
| FR-009 | T011, T017, T018 |
| FR-010 | T020, T023, T027, T029, T032, T034 |
| FR-012 | T005, T006, T041 |
| FR-013 | T016, T018, T019 |
| FR-014 | T017, T025, T030, T037, T038 |
| SC-001 a SC-005 | T040; T020/T027/T032 (SC-004); T005 (SC-003); T037/T038 (SC-005) |
