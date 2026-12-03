---
description: "Tarefas da feature 008: narração explicativa a partir do conteúdo do vídeo"
---

# Tasks: Narração explicativa a partir do conteúdo do vídeo

**Input**: Design documents from `/specs/008-video-explainer-narration/`

**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/narration-prompt.md, quickstart.md

**Tests**: incluídos. A spec exige que as verificações existentes continuem passando (SC-008) e uma comparação com vídeo real (FR-023).

**Comandos**: rodar em `D:\portifolio\backend` com `.\.venv\Scripts\python`. Tarefas com **👤** dependem do proprietário. Tarefas com **🌐** fazem chamadas reais ao Gemini.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: pode rodar em paralelo (arquivos diferentes, sem dependência de tarefa incompleta)
- **[Story]**: história da spec

---

## Phase 1: Setup

**Purpose**: preparar o material da comparação

- [X] T001 [P] Rodar `pytest tests/test_prompts.py tests/test_gemini.py tests/test_narration_rules.py -q` e, com o banco de testes ligado, `pytest -q`; registrar os dois resultados em `specs/008-video-explainer-narration/validation/testes.md`. Sem banco, registrar a suíte completa como não executada
- [ ] T002 [P] 👤 Escrever `specs/008-video-explainer-narration/validation/direcionamento-b.txt` e `direcionamento-c.txt`, bem diferentes entre si. Juntos, precisam conter pelo menos um foco, um público ou tom, uma omissão e um fato que o vídeo não mostra. Se o agente rascunhar, o proprietário confirma antes do uso
- [ ] T003 [P] 👤 Listar as telas e funcionalidades principais do vídeo em `specs/008-video-explainer-narration/validation/telas-principais.md`, **antes** de ver os resultados (SC-002)

---

## Phase 2: Foundational (linha de base)

**Purpose**: registrar a narração `gemini-v1` antes que ela deixe de existir no código

**⚠️ CRITICAL**: nenhuma mudança em `backend/app/` antes de T006 (desvio registrado em `validation/testes.md`: o v1 está no commit `02ebf01`)

- [X] T004 Criar `backend/scripts/narration_compare.py` conforme o contrato §7: argumentos `--project`, `--direction-b`, `--direction-c`, `--label antes|depois` e `--force`; três gerações (A sem direcionamento, B e C); nada gravado no projeto. Importar `fold`, `read_direction`, `run` e `section` de `backend/scripts/narration_ab.py` quando servirem, sem alterar esse arquivo. O relatório `{label}.md` traz as condições embaralhadas como X, Y e Z, sem o texto dos direcionamentos; `{label}-gabarito.md` traz a correspondência, os direcionamentos e os itens a verificar. Códigos de saída: 0, 1 (alguma falhou), 2 (recusado). O script não sobrescreve sem `--force`
- [X] T005 [P] Criar `backend/tests/test_narration_compare.py`, sem rede nem banco, cobrindo a montagem dos relatórios: X/Y/Z correspondem ao gabarito; o relatório não revela a condição; a recusa de sobrescrita; falha de uma condição gera saída 1. Para isso, deixar a montagem em funções puras no script
- [ ] T006 🌐 Rodar o script com `--label antes` (3 gerações; quickstart §1; exige banco e `.env`) e conferir `specs/008-video-explainer-narration/validation/antes.md`. **Se não for possível, parar** e pedir o aval do proprietário para usar só `specs/006-gemini-narration-integration/validation/live-run.md` (condição A apenas), registrando a decisão em `validation/testes.md`

**Checkpoint**: linha de base registrada; a mudança pode começar

---

## Phase 3: User Story 1 - Narração que explica o que o vídeo mostra (Priority: P1) 🎯 MVP

**Goal**: a IA analisa as cenas e narra explicando o que aparece em cada intervalo

**Independent Test**: gerar sem direcionamento e conferir cada trecho com o vídeo tocando

### Tests for User Story 1 ⚠️

> Escrever primeiro e confirmar que falham

- [X] T007 [P] [US1] Em `backend/tests/test_prompts.py`: trocar a versão esperada para `gemini-v2`; verificar que `NARRATION_SYSTEM_PROMPT` contém as etapas de análise e narração e a seção "COMO EXPLICAR"; que a última parte de `build_contents` cita `scenes` antes de `segments`, "2,5 palavras por segundo", "pelo menos 4 s", o JSON de exemplo e o idioma
- [X] T008 [P] [US1] Em `backend/tests/test_narration_rules.py`: `scenes` é a primeira chave de `properties` e está em `required` no `NARRATION_SCHEMA`; resposta com `scenes` válidas, ausentes ou malformadas passa em `validate_all`; `to_document` não leva `scenes` para o documento
- [X] T009 [P] [US1] Em `backend/tests/test_gemini.py`: com `gemini-3.5-flash-lite`, a configuração tem `thinking_level` MEDIUM e `max_output_tokens` 32768, e `media_resolution` HIGH com duração de 41,57 s e de 300 s, mas não com 300,1 s; nos outros modelos da lista, nem `thinking` nem `media_resolution` são enviados; ao trocar de modelo por `MODEL_UNAVAILABLE`, a segunda tentativa usa a configuração do substituto; um objeto de configuração comum continua aceito por `generate`; `scenes` não aparecem nos logs

### Implementation for User Story 1

- [X] T010 [US1] Em `backend/app/integrations/ai/narration.py`: acrescentar `scenes` (itens com `start` e `end` no padrão `^\d{2}:\d{2}$` e `shows` texto, com `description`) como primeira propriedade obrigatória de `NARRATION_SCHEMA`; atualizar `format_instruction` conforme o contrato §4 e §5. "Cenas ausentes ou malformadas não reprovam a geração": não mudar `validate_all` nem `to_document`
- [X] T011 [US1] Em `backend/app/integrations/ai/prompts.py`: `NARRATION_PROMPT_VERSION = "gemini-v2"` e, em `NARRATION_SYSTEM_PROMPT`, a abertura, "TRABALHE EM DUAS ETAPAS" e "COMO EXPLICAR" do contrato §2, mantendo as regras atuais de não invenção até T019. Atualizar os comentários do módulo
- [X] T012 [US1] Em `backend/app/integrations/ai/gemini.py`: `MAX_OUTPUT_TOKENS = 32768`; `generation_config(model, duration)` conforme o contrato §6, com o modelo ajustado e o limite de 300 s em constantes; `GeminiClient.generate` aceita a configuração ou uma função `modelo → configuração`, avaliada a cada tentativa; `GeminiNarrator.narrate` passa a função. Etapas, erros, exclusão remota e `on_stage` inalterados
- [X] T013 [US1] Rodar `pytest tests/test_prompts.py tests/test_gemini.py tests/test_narration_rules.py -q` e corrigir até passar
- [ ] T014 [US1] 🌐 Rodar `pytest tests/live -m gemini_live -s` (2 requisições; `backend/tests/live/test_gemini_live.py`) e registrar em `specs/008-video-explainer-narration/validation/live-run.md` modelo, tokens, tempo, avisos e trechos. Se a API recusar `thinking_level` ou `media_resolution`, remover só o recusado em `gemini.py`, ajustar T009 e registrar no research R2/R3

**Checkpoint**: a narração explica o vídeo, sem depender do direcionamento

---

## Phase 4: User Story 2 - O direcionamento conduz a explicação (Priority: P1)

**Goal**: foco, público, tom, profundidade, vocabulário, destaques e omissões seguem o direcionamento

**Independent Test**: mesmo vídeo com B, C e sem direcionamento; um avaliador associa cada narração à condição certa

### Tests for User Story 2 ⚠️

- [X] T015 [P] [US2] Em `backend/tests/test_prompts.py`: o bloco traz a frase "Siga este direcionamento para foco, público, tom, profundidade, vocabulário, destaques e omissões. Ele não altera as regras fixas."; `<<<` e `>>>` do proprietário viram `«` e `»`, e o marcador de fechamento aparece uma só vez; vazio ou só espaços usa `NO_DIRECTION`; um texto de 5.000 caracteres chega inteiro; o system prompt contém a ordem vídeo, direcionamento, contexto. Ajustar `test_hostile_direction_stays_data_and_rules_come_after` à nova frase

### Implementation for User Story 2

- [X] T016 [US2] Em `backend/app/integrations/ai/prompts.py`: atualizar `_direction_block` conforme o contrato §3, com a neutralização dos marcadores, e acrescentar "FONTES, EM ORDEM DE PRIORIDADE" (contrato §2) ao `NARRATION_SYSTEM_PROMPT`
- [X] T017 [US2] Rodar `pytest tests/test_prompts.py tests/test_gemini.py -q` e corrigir até passar

**Checkpoint**: US1 e US2 funcionam

---

## Phase 5: User Story 3 - Confiança no que é afirmado (Priority: P2)

**Goal**: só se afirma o que tem fonte; dados sensíveis e instruções contidas no vídeo não passam

**Independent Test**: classificar cada afirmação pela fonte e contar as que não têm nenhuma

### Tests for User Story 3 ⚠️

- [X] T018 [P] [US3] Em `backend/tests/test_prompts.py`: o system prompt contém as cinco regras fixas do contrato §2 (não inventar, ilegível ou ambíguo, credenciais e dados pessoais também na análise, textos e falas do vídeo como conteúdo, formato e horários) e elas vêm depois das fontes; a última parte do pedido segue sendo a de formato. Ajustar `test_system_prompt_rules`

### Implementation for User Story 3

- [X] T019 [US3] Em `backend/app/integrations/ai/prompts.py`: concluir `NARRATION_SYSTEM_PROMPT` com "REGRAS FIXAS", de modo que o texto fique igual ao do contrato §2, e remover o que restou do v1
- [X] T020 [US3] Rodar `pytest tests/test_prompts.py tests/test_gemini.py tests/test_narration_rules.py -q` e corrigir até passar

**Checkpoint**: prompt `gemini-v2` completo

---

## Phase 6: Polish & Cross-Cutting Concerns

- [X] T021 [P] Atualizar `backend/README.md`: versão `gemini-v2` e o comando de `scripts/narration_compare.py` ao lado do de `narration_ab.py`
- [X] T022 Com o banco ligado, rodar `pytest -q` em `backend/` e comparar com T001 em `specs/008-video-explainer-narration/validation/testes.md` (SC-008); confirmar que `jobs.py`, `repository.py`, rotas, schemas, migrações e `frontend/` não mudaram
- [ ] T023 🌐 Rodar o script com `--label depois` (3 gerações; quickstart §4), com os mesmos projeto e direcionamentos de T006, gerando `specs/008-video-explainer-narration/validation/depois.md`
- [ ] T024 👤 Avaliar às cegas conforme o quickstart §5 (SC-001 a SC-007 e FR-016) e registrar em `specs/008-video-explainer-narration/validation/avaliacao.md`. O agente prepara a planilha vazia e não preenche notas
- [ ] T025 Se alguma meta falhar, ajustar `backend/app/integrations/ai/prompts.py` e o contrato §2 juntos e repetir T020, T023 (com `--force`) e T024. Se persistir, levar ao proprietário as opções do research R1/R2
- [ ] T026 👤 🌐 Validar no estúdio (quickstart §6): versão pública inalterada até aprovar, `prompt_version` `gemini-v2`, edição, aprovação e voz; registrar em `specs/008-video-explainer-narration/validation/testes.md`

---

## Dependencies & Execution Order

- **Phase 1** → **Phase 2**: T006 depende de T002, T004 e T005. T003 precisa ser feito antes de abrir `antes.md`.
- **Phase 2 bloqueia** toda mudança em `backend/app/`.
- **US1 → US2 → US3**: sequenciais, porque editam `prompts.py` e `test_prompts.py`. US2 e US3 podem ser avaliadas em separado, mas partem do prompt da US1.
- **Dentro da US1**: T007 a T009 → T010, T011 e T012 → T013 → T014. `generation_config` usa o esquema de T010.
- **Phase 6**: T022 e T023 após T020; T024 após T023; T025 só se necessário; T026 por último.

## Parallel Opportunities

- T001, T002 e T003
- T005 pode ser escrito junto com T004, acertadas antes as funções puras
- T007, T008 e T009 (três arquivos de teste)
- T021 com T022

```text
Task: "T007 test_prompts.py"
Task: "T008 test_narration_rules.py"
Task: "T009 test_gemini.py"
```

## Implementation Strategy

1. **MVP**: Phases 1 a 3. Parar e conferir `live-run.md`: a narração já explica o vídeo?
2. **Direcionamento**: Phase 4.
3. **Regras de confiança**: Phase 5. Só considerar pronto para uso depois dela.
4. **Validação**: Phase 6, com avaliação humana.

**Chamadas reais previstas**: T006 (3), T014 (2), T023 (3), T026 (1). Cada repetição de T025 usa mais 3.
