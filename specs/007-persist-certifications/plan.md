# Implementation Plan: Certificações persistidas e gerenciadas pelo portfólio

**Branch**: `007-persist-certifications` | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-persist-certifications/spec.md`

## Summary

CRUD de certificações na página Certificações: tabela própria `public.certifications`, API no backend existente
(leitura pública, escrita com login) e diálogo único para adicionar e editar. A migração `0005` move as
certificações da tabela `experiences` criada pelo trabalho anterior e funciona com a `0004` aplicada ou não.

## Technical Context

**Language/Version**: Python 3.13 (backend); TypeScript 5.9, Node ≥ 24 (frontend)

**Primary Dependencies**: FastAPI, SQLAlchemy 2, Alembic, psycopg 3, Pydantic 2; React 19, React Router 7, Vite 8.
Nenhuma dependência nova.

**Storage**: PostgreSQL do Supabase, acessado só pelo backend

**Testing**: pytest com Postgres descartável; Vitest; Playwright e axe

**Target Platform**: navegadores atuais; backend local na porta 8000

**Project Type**: aplicação web (backend + frontend)

**Performance Goals**: LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms em `/certificacoes`

**Constraints**: migração sem perda de dados; banco real só com aprovação; WCAG 2.2 AA; 320 px sem rolagem horizontal

**Scale/Scope**: um proprietário, dezenas de certificações (sem paginação); 1 página, 4 rotas, 1 tabela

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Atendimento | Antes | Depois |
|-----------|-------------|-------|--------|
| I. Fidelidade ao design | Cards atuais mantidos; ações e estados derivados dos padrões existentes (FR-014). O bloco extra em Experiência, não previsto, é removido | ✅ | ✅ |
| II. Tokens e componentes únicos | `Button`, `IconButton`, `Dialog`, `ConfirmDialog`, `Field`, `Skeleton`. Ícone novo `edit` no mapa único, traço 1.75 | ✅ | ✅ |
| III. Luxo com propósito | Nenhum efeito novo | ✅ | ✅ |
| IV. Acessibilidade | Rótulos por item, foco preso e devolvido, erros ligados ao campo, axe e teclado | ✅ | ✅ |
| V. Performance | Skeleton com a dimensão do card para evitar CLS; erro acionável | ✅ | ✅ |
| VI. Conteúdo separado do código | Certificações saem dos arquivos para o banco, sem deploy | ✅ | ✅ |
| VII. Estúdio seguro | Escrita validada no servidor; RLS; nenhum segredo no cliente | ✅ | ✅ |
| Fluxo e portões | Spec → plan → tasks; portões visual, tokens, a11y, performance e funcional no quickstart | ✅ | ✅ |

Nenhuma violação **desta feature**. Ressalva: a edição de experiência e formação (research R7) foi implementada sem
spec; a 007 a ajusta, mas não a formaliza.

## Project Structure

### Documentation (this feature)

```text
specs/007-persist-certifications/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/certifications-api.md
└── tasks.md                          # gerado por /speckit-tasks
```

### Source Code (repository root)

```text
backend/
├── alembic/env.py                          # + certifications
├── alembic/versions/0005_certifications.py # novo
├── app/certifications/                     # novo: models, schemas, router
├── app/experiences/{models,schemas}.py     # sem certification e credential_url
├── app/main.py                             # + router
└── tests/                                  # test_certifications (novo); conftest, contract, database, experiences

frontend/
├── app/api/types.ts, index.ts, http/, mock/        # + certifications; experiences sem certificação
├── app/components/ui/Icon.tsx                      # + edit
├── app/content/                                    # - certifications.json, tipo e export
├── app/features/certifications/                    # novo: useCertifications, CertificationDialog, validação
├── app/features/experiences/                       # sem certificação
├── app/lib/{errors,format}.ts                      # + CERTIFICATION_NOT_FOUND, formatMonthYear
├── app/routes/certificacoes.tsx, .css              # CRUD
├── app/routes/experiencia.tsx                      # sem o bloco de certificações
├── scripts/check-content.mjs                       # sem certifications
└── tests/{unit,e2e,a11y}/                          # novos e ajustados
```

**Structure Decision**: módulo próprio por domínio, como `experiences` e `projects`. Sem camada de repositório: são
quatro consultas simples no router.

## Ordem sugerida

1. Backend: modelo, migração `0005` e testes de migração.
2. Backend: rotas e testes; ajuste de `experiences`.
3. Frontend: leitura e estados (US1), depois adicionar (US2), editar (US3) e excluir (US4).
4. Limpeza do JSON e do bloco em Experiência; portões do quickstart.
5. Banco real, só com aprovação do proprietário.

## Riscos

| Risco | Mitigação |
|-------|-----------|
| A `0004` pode ou não estar aplicada | A `0005` parte dela nos dois casos; testes cobrem ambos |
| Período em texto livre não conversível | Aborta sem gravar e lista os itens |
| Backend antigo rodando com o banco novo | Parar o backend antes de migrar |
| 5 testes já falham por causa da 006 | Registrar como linha de base; não mascarar |

## Complexity Tracking

Sem violações a justificar.
