# Implementation Plan: POC de narração de vídeo com modelo gratuito via OpenRouter

**Branch**: `004-openrouter-narration-poc` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/004-openrouter-narration-poc/spec.md`

## Summary

Prova de conceito isolada em `backend/tests/openrouter/`. Ela valida se `google/gemma-4-26b-a4b-it:free` no OpenRouter consegue gerar, só a partir do vídeo real, uma narração em pt-BR segmentada com timestamps.

O catálogo confirma (2026-12-01) que o modelo é gratuito e aceita `image`, `text` e `video`, com um único provedor (Google AI Studio). Por isso a abordagem prioriza a **estratégia A**: o MP4 vai como data URL base64 numa parte `video_url` da Chat Completions API. A **estratégia B** (até 20 frames extraídos com FFmpeg, a cada cerca de 2 s, sem frames quase iguais) só entra se a A for recusada ou passar dos limites.

A chave e o modelo são checados antes por endpoints de metadados (`GET /key`, `GET /models/{id}/endpoints`), que não gastam geração. Há uma trava contra modelo pago (só `model`, nunca `models`, e conferência de `response.model` e `usage.cost`). O orçamento é de no máximo 5 gerações. A validação automática usa regras puras com unit tests. O relatório é regenerável e incorpora a avaliação humana (notas de 1 a 5).

**Nenhuma dependência nova.** Não há mudanças em `app/`, no frontend, no banco nem nas rotas.

## Technical Context

**Language/Version**: Python 3.13 (venv do backend)

**Primary Dependencies**: `httpx` (já no projeto) para HTTP; `pydantic-settings` (já no projeto) para a configuração própria da POC; FFmpeg/ffprobe 9.0.2 (já usados pelo backend); `app.integrations.ai.media_processor.probe` reutilizado só para leitura

**Storage**: arquivos locais em `backend/tests/openrouter/results/` (fora do versionamento). Nada no banco

**Testing**: pytest. Marcador novo `openrouter` para testes manuais com rede, excluído do `addopts`. Unit tests sem rede para validação e seleção de frames, que rodam na suíte padrão

**Target Platform**: máquina de desenvolvimento Windows 10 do proprietário (PowerShell), com acesso à internet

**Project Type**: web application (backend FastAPI + frontend). A feature é um **experimento de teste** dentro do backend

**Performance Goals**: sem meta de latência. O tempo de cada chamada é **medido e registrado**. Tempo limite de 180 s por geração

**Constraints**: só o modelo `:free` (FR-003, Clarificação 2); no máximo 5 gerações por ciclo e no máximo 1 retentativa (FR-022, SC-006); vídeo de até 20 MB e 120 s na estratégia A; até 20 frames na B (Clarificação 3); nenhum contexto além do vídeo e do prompt, sem acesso ao banco (Clarificação 1); a chave nunca é gravada (FR-002)

**Scale/Scope**: 1 vídeo (cerca de 41,6 s, cerca de 6 MB, 576×1280, H.264 + AAC), cerca de 3 gerações por execução, cerca de 8 arquivos novos

Nenhum ponto "NEEDS CLARIFICATION" ficou pendente. Todos foram resolvidos em [research.md](./research.md) (R1–R12).

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Aplicação nesta feature | Status |
|---|---|---|
| I. Fidelidade ao Design Nocturne | Sem UI. Nenhuma tela é criada ou alterada | ✅ N/A |
| II. Tokens e componentes únicos | Sem UI | ✅ N/A |
| III. Luxo com propósito | Sem UI | ✅ N/A |
| IV. Acessibilidade e responsividade | Sem UI. O relatório e as mensagens estão em pt-BR | ✅ N/A |
| V. Performance percebida | Nada muda nas páginas. O tempo de processamento da IA é medido como insumo para decisão futura | ✅ |
| VI. Conteúdo separado do código | O prompt fica em arquivo configurável (`prompts/narration.md`), fora do código. A narração **segmentada** vai além da apresentação em Markdown do princípio, mas é só avaliada experimentalmente, não é persistida no modelo de projeto e não muda os status | ✅ (registrado na spec, seção Contexto) |
| VII. Estúdio seguro e IA supervisionada | Chave só no `.env` do servidor, como `SecretStr`, conferida para não aparecer nos arquivos e nunca enviada ao cliente. A narração passa por avaliação humana obrigatória (FR-016). O prompt de sistema continua definido pela equipe | ✅ |
| Restrições de arquitetura | Provedor de IA "decidido no plan de cada feature": a POC **não** muda o provedor em uso (`AI_PROVIDER=local`). **Nenhuma dependência nova** | ✅ |
| Portões de qualidade | Portão funcional: unit tests das regras de validação e de frames, mais testes manuais `openrouter`. A suíte atual continua verde (SC-008). Os portões visual, de tokens, de acessibilidade e de performance não se aplicam (sem UI) | ✅ |

**Resultado (antes do Phase 0)**: aprovado, sem exceções.

**Re-check depois do Phase 1**: aprovado. O design confirma: nenhum arquivo em `app/`, `alembic/` ou `frontend/` é alterado; os únicos arquivos fora da pasta da POC são `backend/pytest.ini` (marcador), `.gitignore` (resultados e assets) e `backend/.env` (3 variáveis acrescentadas). Nada em Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/004-openrouter-narration-poc/
├── plan.md              # Este arquivo
├── research.md          # Phase 0 — decisões R1–R12
├── data-model.md        # Phase 1 — entidades em memória e nos arquivos
├── quickstart.md        # Phase 1 — como reproduzir e validar
├── contracts/
│   ├── openrouter-requests.md   # Requisições M1, M2, G1–G3 e campos lidos
│   ├── narration.schema.json    # Formato da narração devolvida pelo modelo
│   └── results-files.md         # Comandos e formatos de results/*
├── checklists/requirements.md
└── tasks.md             # Gerado por /speckit-tasks
```

### Source Code (repository root)

```text
backend/
├── pytest.ini                      # ALTERADO: marcador "openrouter" + addopts "not ai_local and not openrouter"
├── .env                            # ALTERADO pelo proprietário: + OPENROUTER_API_KEY/BASE_URL/MODEL (não versionado)
└── tests/
    └── openrouter/                 # NOVO — tudo da POC
        ├── __init__.py
        ├── settings.py             # PocSettings (SecretStr, padrões, trava ":free")
        ├── client.py               # Cliente httpx: get_key, get_model_endpoints, chat; ApiCall/PocError; retentativa e orçamento
        ├── media.py                # VideoInfo (reusa media_processor.probe), candidatos e seleção de frames, data URLs
        ├── narration.py            # Extração do JSON (R8) e regras de validação puras (R9)
        ├── report.py               # Escrita segura dos results/* + relatorio.md; `python -m tests.openrouter.report`
        ├── prompts/
        │   └── narration.md        # Prompt da seção 10 da descrição original (configurável)
        ├── test_narration_rules.py # Unit tests sem rede (validação, extração, parse de timestamps)
        ├── test_frame_selection.py # Unit tests sem rede (amostragem, limite 20, descarte por diferença)
        ├── test_connection.py      # @openrouter — Etapa 1
        ├── test_video_narration.py # @openrouter — Etapas 2 e 3
        ├── assets/                 # opcional, para outro vídeo (não versionado)
        └── results/                # saídas (não versionado)
.gitignore                          # ALTERADO: + backend/tests/openrouter/results/ e assets/
```

**Structure Decision**: segue a estrutura sugerida na spec (`backend/tests/openrouter/` com `assets/`, `results/`, `test_connection.py` e `test_video_narration.py`), com quatro módulos auxiliares pequenos para não repetir código entre os dois testes e para permitir unit tests das regras.

O vídeo de referência é lido do caminho original (`OPENROUTER_VIDEO_PATH`), **sem copiar** para `assets/`. Isso evita duplicar 6 MB; `assets/` fica para outros vídeos.

Os módulos ficam dentro de `tests/` de propósito. Se a POC for aprovada, `client.py` e `narration.py` podem virar `app/integrations/ai/openrouter.py` numa nova feature, sem que esta mexa em `app/`.

## Phase 0 — Research (concluído)

Ver [research.md](./research.md). Decisões principais:

- **R1–R2**: o modelo aceita vídeo. Estratégia A pela Chat Completions API com `video_url` em base64. Limites próprios de 20 MB e 120 s.
- **R3**: trava contra modelo pago (só `model`, conferência de `response.model` e `usage.cost`).
- **R4–R5**: `GET /key` e `GET /models/{id}/endpoints` antes de gerar; política de retentativa e mapeamento de erros.
- **R6**: estratégia B só depois de recusa ou estouro de limite da A, ou quando forçada por `OPENROUTER_STRATEGY`.
- **R7**: frames com FFmpeg, sem dependência nova, comparando miniaturas cinza 32×32.
- **R8–R9**: `response_format: json_object`, extração do JSON em 3 passos, 13 regras de validação.
- **R10–R12**: marcador pytest, configuração própria, segurança da chave, relatório regenerável com avaliação humana.

## Phase 1 — Design (concluído)

- [data-model.md](./data-model.md): `PocSettings`, `ApiCall`, `PocError`, `VideoInfo`, `Frame`, `Narration`, `ValidationResult`, `HumanEvaluation`, `RunReport` e os estados de uma execução.
- [contracts/openrouter-requests.md](./contracts/openrouter-requests.md): M1, M2 e G1–G3.
- [contracts/narration.schema.json](./contracts/narration.schema.json)
- [contracts/results-files.md](./contracts/results-files.md): comandos, `connection.json`, `raw_response.json`, `narracao.json`, `avaliacao_humana.json` e as seções do `relatorio.md`.
- [quickstart.md](./quickstart.md): configuração, validação sem rede, etapas 1 a 3, avaliação humana e checagem final.

### Riscos e mitigação

| Risco | Mitigação |
|---|---|
| O Google AI Studio recusar vídeo em base64 para o Gemma, mesmo com `video` no catálogo | `VIDEO_REJECTED` → estratégia B automática, registrada como achado |
| Cota gratuita muito baixa (429) | Metadados antes; no máximo 5 gerações; sem retentativa longa; parada registrada |
| O modelo ignorar `json_object` e responder com texto e JSON | Extração em 3 passos; resposta bruta sempre salva |
| A estratégia A "ouvir" o áudio do MP4 | Registrado no relatório como limitação. Para isolar só a imagem, usar `OPENROUTER_STRATEGY=frames` |
| Modelo sair do catálogo antes da execução | M2 detecta → `MODEL_UNAVAILABLE`, sem fallback (Clarificação 2) |

## Complexity Tracking

Nenhuma violação da constituição a justificar.
