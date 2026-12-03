# Implementation Plan: Integração definitiva do Google Gemini para narração inteligente de projetos

**Branch**: `006-gemini-narration-integration` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/006-gemini-narration-integration/spec.md`

## Summary

A feature troca o "motor" da narração: sai o Ollama (frames + Markdown) e entra o **Gemini**, que recebe o vídeo inteiro e devolve **segmentos com horários**. O código validado na POC 005 é **promovido** de `backend/tests/gemini` para `backend/app/integrations/ai/` (research R2).

O resto da infraestrutura de jobs continua: executor de 1 worker, claims atômicos, watchdog e recuperação no boot.

Os dados mudam pouco: uma migração aditiva (`0003`) acrescenta à tabela `projects` uma narração **em revisão** e uma narração **aprovada**, em JSONB, mais a etapa e as métricas. Não há tabela nova.

O estúdio ganha a lista e o editor de segmentos, com texto e horários, além de "Aprovar". A geração passa a ser permitida em projetos publicados, porque só escreve no rascunho.

A página pública toca a narração aprovada com a **Web Speech API do navegador**, em sincronia com o vídeo. Ela começa desligada e é ligada por um botão. A página nunca chama o Gemini.

O Piper fica só para as narrações antigas.

O projeto não tem git, e o proprietário decidiu **não criar o repositório por enquanto** (2026-12-02). Por isso, os arquivos do Ollama são **arquivados** em `specs/006-gemini-narration-integration/archive/ollama/` antes de serem removidos (research R14).

## Technical Context

**Language/Version**: Python 3.13 (backend, venv atual); TypeScript 5 + React 19 (frontend Vite)

**Primary Dependencies**:
- **Backend**: FastAPI, SQLAlchemy 2, Alembic, pydantic-settings e **`google-genai>=3.6,<4`**, que passa de `requirements-dev.txt` para `requirements.txt` (justificativa em research R1). Nenhuma dependência nova no frontend.

**Storage**:
- Supabase/PostgreSQL, tabela `public.projects`: +9 colunas, sem tabela nova ([data-model](./data-model.md)).
- Vídeos no disco local (`STORAGE_ROOT`).
- Arquivo temporário na Files API do Gemini, apagado ao final.

**Testing**:
- **Backend**: pytest, com a suíte padrão usando um narrador falso e o banco de testes no Docker. O marcador manual `gemini_live` faz chamadas reais.
- **Frontend**: Vitest e Playwright (mock). O E2E real é manual, pelo roteiro do [quickstart](./quickstart.md).

**Target Platform**: computador Windows 10 do proprietário (uvicorn com 1 worker) e navegadores com Web Speech (Chrome e Edge, com voz pt-BR). A hospedagem definitiva fica para depois (research R16).

**Project Type**: aplicação web (backend FastAPI + frontend SPA)

**Performance Goals**:
- Geração do vídeo de 42 s em ≤ 3 min de ponta a ponta (SC-001).
- Fala até 0,5 s depois do horário de cada segmento (SC-007).
- Nenhum impacto nas metas LCP/CLS/INP das páginas públicas, já que não existe áudio a baixar.

**Constraints**:
- Só modelos Flash-Lite gratuitos (lista de permissão).
- Exige `GEMINI_FREE_TIER_CONFIRMED` e `GEMINI_VIDEO_UPLOAD_AUTHORIZED`.
- Uma geração por projeto e 20 por dia.
- No máximo 1 nova tentativa, só para conexão ou erro 5xx.
- Nenhuma chamada ao Gemini em rotas públicas.
- A chave nunca sai do backend.
- Sem Redis, Celery ou filas.

**Scale/Scope**: 1 proprietário, poucas gerações por dia e vídeos de até 600 s (até cerca de 120 segmentos). São cerca de 8 arquivos de backend alterados ou criados, cerca de 10 de frontend, 1 migração e os documentos de validação e implantação.

Nenhum "NEEDS CLARIFICATION" ficou pendente (research R1 a R16).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Como é atendido | Situação |
|---|---|---|
| I. Fidelidade ao design | Usa o painel "Narração IA", o botão `spark`, o Wave, o `Elapsed`, `Field`, `Button`, `Badge`, `ConfirmDialog` e `hint`. Peças **sem equivalente no protótipo** (lista e editor de segmentos, controle de voz e destaque do segmento falado) são derivadas desses componentes, conforme [ui-narration](./contracts/ui-narration.md). Elas MUST ser registradas como desvio intencional na spec e aprovadas pelo proprietário **antes** de implementar a interface | ✅ desvios aprovados pelo proprietário em 2026-12-02 (registrados na spec) |
| II. Tokens e componentes únicos | Nenhuma cor ou tamanho literal. O controle de voz é uma variante de `Button` (`aria-pressed`), sem componente "switch" novo. `SegmentList` é um componente único, usado no estúdio e na página pública. O dourado aparece só em IA | ✅ |
| III. Inovação controlada | O destaque do segmento falado é sutil e desativado com `prefers-reduced-motion`. Não há animação em loop fora do Wave | ✅ |
| IV. Acessibilidade | `aria-pressed`, etapa em `aria-live`, erros de campo com `aria-describedby`, uso por teclado e editor empilhado em 320 px | ✅ |
| V. Performance | Sem download de áudio, voz sintetizada no cliente, vídeo continua progressivo e polling de 3 s já existente | ✅ |
| VI. Conteúdo separado / narração | Os estados persistidos são preservados (`pending`, `processing`, `completed`, `failed`) e os badges não mudam. **Conflito**: o princípio exige "apresentação técnica textual em **Markdown**", e a decisão Q1 = C torna os segmentos a fonte, com o texto corrido derivado deles (FR-041). A segmentação é a "evolução futura como feature própria" que o próprio princípio prevê | ✅ resolvido pela emenda 2.2.0 da constituição (2026-12-02) |
| VII. Estúdio seguro e IA supervisionada | Todas as rotas de escrita exigem token. A chave fica só no servidor (`SecretStr`, filtro de log). O prompt de sistema é fixo e versionado (`gemini-v1`), e o direcionamento é tratado como dado delimitado. A narração passa por revisão e aprovação antes de ir ao ar e mantém a etiqueta "Narração IA" | ✅ |
| Restrições de stack | A dependência nova (`google-genai`) está justificada (R1). Nenhuma biblioteca de interface nova | ✅ |
| Portões de qualidade | Os portões visual, de tokens, de acessibilidade, de performance e funcional são cobertos pelo quickstart e pelas tarefas de teste (R15) | ✅ |

**Resultado do gate (pré-pesquisa)**: o plano pode seguir. Nenhum item bloqueante: a emenda 2.2.0 resolveu o Princípio VI, e os desvios visuais (Princípio I) foram aprovados em 2026-12-02.

**Reavaliação pós-design**: o design não criou violação nova. O conflito do Princípio VI foi confirmado e está restrito à frase do Markdown. A compatibilidade com o Markdown antigo foi preservada ([data-model §7](./data-model.md)).

## Project Structure

### Documentation (this feature)

```text
specs/006-gemini-narration-integration/
├── spec.md
├── plan.md              # este arquivo
├── research.md          # R1–R16
├── data-model.md        # colunas novas, documento Narration, estados e etapas
├── quickstart.md        # roteiro de validação (automático, real, A/B, E2E)
├── contracts/
│   ├── narration-api.md # mudanças REST e códigos de erro
│   └── ui-narration.md  # comportamento do estúdio, da página pública e da sincronia
├── checklists/requirements.md
├── validation/          # (implementação) ab-report.md, e2e-real.md, evidências
├── deployment.md        # (implementação) implantação e rollback
└── tasks.md             # gerado por /speckit-tasks
```

### Source Code (repository root)

```text
backend/
├── requirements.txt                     # + google-genai
├── .env.example                         # bloco AI_PROVIDER=gemini / GEMINI_*; remove AI_BASE_URL etc.
├── pytest.ini                           # + gemini_live; − ai_local
├── alembic/versions/0003_gemini_narration.py   # NOVO (aditiva; downgrade remove só as colunas novas)
├── app/
│   ├── main.py                          # _default_narrator; /health deep: ai ok|not_configured
│   ├── core/config.py                   # AI_PROVIDER="gemini", GEMINI_*, AI_JOB_TIMEOUT_SECONDS=900; remove AI_* do Ollama
│   ├── integrations/ai/
│   │   ├── base.py                      # Narrator, NarrationResult, ProjectContext ampliado
│   │   ├── gemini.py                    # NOVO — promovido de tests/gemini/client.py
│   │   ├── narration.py                 # NOVO — promovido de checks.py + openrouter/narration.py
│   │   ├── prompts.py                   # NARRATION_SYSTEM_PROMPT (seção 10), blocos de contexto
│   │   ├── media_processor.py           # remove extract_frames
│   │   ├── tts.py                       # sem mudança (Piper só para narração antiga)
│   │   └── local.py                     # REMOVIDO (Ollama)
│   └── projects/
│       ├── models.py                    # 9 colunas novas
│       ├── schemas.py                   # Segment, NarrationDoc, NarrationState+, NarrationPublic+
│       ├── repository.py                # set_stage, complete_narration (condição de edição), save_draft, approve
│       ├── service.py                   # request_narration (sem PROJECT_PUBLISHED; AI_NOT_CONFIGURED), save_draft, approve
│       ├── jobs.py                      # run_narration_job com etapas e Narrator
│       └── router.py                    # PUT .../narration/draft, POST .../narration/approve, mapeamentos
├── scripts/narration_ab.py              # NOVO — Testes A/B (manual, não grava no projeto)
└── tests/
    ├── fakes.py                         # FakeNarrator (substitui FakePresenter)
    ├── test_gemini.py                   # NOVO — FakeGenaiClient (da POC)
    ├── test_narration_rules.py          # NOVO — validação, edição, assemble_text
    ├── test_ai.py                       # atualizado: fluxo, etapas, rascunho/aprovada, descarte, publicação
    ├── test_contract.py                 # atualizado: campos aditivos e rotas novas
    ├── live/test_gemini_live.py         # NOVO — marcador gemini_live
    ├── test_ai_local.py                 # REMOVIDO
    └── gemini/  openrouter/             # POCs congeladas (sem mudança)

frontend/
├── app/api/types.ts, api/http/narration.ts, api/mock/{narration,jobs,db}.ts
├── app/lib/errors.ts                    # novos códigos e mensagens
├── app/lib/format.ts                    # parse/format MM:SS.s
├── app/features/narration/
│   ├── OwnerNarrationPanel.tsx          # etapas, rascunho/aprovada, editor, aprovar; sem alerta de publicado
│   ├── NarrationPanel.tsx               # format=segments: texto simples + lista; markdown: como hoje
│   ├── SegmentList.tsx                  # NOVO
│   ├── SegmentEditor.tsx                # NOVO
│   ├── VoiceToggle.tsx                  # NOVO (Button aria-pressed; oculto sem voz pt)
│   ├── useSyncedNarration.ts            # NOVO
│   └── useNarration.ts                  # saveDraft / approve
├── app/features/media/VideoPlayer.tsx   # expõe o elemento <video>
├── app/routes/projeto.tsx               # liga VideoPlayer ↔ voz ↔ NarrationPanel
└── tests/unit/{synced-narration,segment-time,errors}.test.ts, tests/e2e/{us6-narracao,us2-projeto-publico}.spec.ts
```

**Structure Decision**: a estrutura atual do monólito modular (backend) e da SPA (frontend) se mantém. A lógica nova entra nos módulos que já existem: `integrations/ai`, `projects` e `features/narration`. As únicas peças novas são o cliente e as regras promovidos da POC, o script A/B e os quatro arquivos de narração do frontend.

## Ordem de execução sugerida (para o /speckit-tasks)

1. **Gates**: arquivamento dos arquivos do Ollama em `archive/ollama/` (R14; sem git, por decisão do proprietário).
2. **Fundação do backend**: configuração, migração 0003, promoção da POC (`gemini.py`, `narration.py`, prompts) e `Narrator`/`FakeNarrator`.
3. **US1 + US2**: job com etapas, `request_narration` e `GET` ampliado, mais os testes unitários e de integração. Depois, a conexão real e o A/B.
4. **US3**: rascunho, edição e aprovação (API + estúdio).
5. **US4**: leitura pública, `useSyncedNarration`, controle de voz e lista de segmentos.
6. **US5**: remoção do Ollama, segurança (varredura da chave), health, `.env.example` e documentação.
7. **Polimento**: suítes completas, E2E real, `deployment.md` e relatórios.

## Complexity Tracking

| Violação / exceção | Por que é necessária | Alternativa mais simples rejeitada porque |
|---|---|---|
| Princípio VI: narração deixa de ser "Markdown" e passa a ser derivada dos segmentos | Decisão Q1 = C do proprietário. A voz e o texto nunca divergem, e a sincronia exige segmentos | Manter o Markdown junto (opção B) dobra a revisão e o risco de os dois textos divergirem. **Resolvido** pela emenda 2.2.0 da constituição (2026-12-02); não é mais uma exceção |
| Duplicação temporária do código da POC (`tests/gemini`, `tests/openrouter`) e do código promovido em `app/` | As POCs são a evidência da validação, e o projeto não tem git para guardar esse histórico | Apagar as POCs perderia a evidência. Fazer delas reexportações mudaria artefatos já validados. **Prazo**: remover as pastas das POCs só depois que existir controle de versão (hoje adiado pelo proprietário) |
| Piper (`tts.py`, `run_audio_job`) mantido sem uso nas narrações novas | Projetos antigos podem ter áudio Piper, e a spec proíbe mexer fora do escopo sem necessidade | Remover agora quebraria o "Ouvir voz" das narrações antigas. **Prazo**: avaliar a remoção numa feature futura, quando não houver mais narração Markdown |
