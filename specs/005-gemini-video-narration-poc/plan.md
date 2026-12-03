# Implementation Plan: POC de interpretação e narração de vídeo com a API do Google Gemini

**Branch**: `005-gemini-video-narration-poc` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/005-gemini-video-narration-poc/spec.md`

## Summary

POC isolada em `backend/tests/gemini/` que acessa o Google Gemini **diretamente**, com o SDK oficial `google-genai` 3.6.x e sem OpenRouter. Ela faz o upload do MP4 original pela **Files API**, acompanha o processamento até o estado `ACTIVE` com tempo limite, pede uma narração em **JSON estruturado** (`response_json_schema`), valida, salva e **apaga o arquivo remoto**.

Achado decisivo da pesquisa: `gemini-2.5-flash-lite` está com **acesso restrito a quem já usava o modelo**, e o Google recomenda `gemini-3.5-flash-lite` para projetos novos. A troca única automática da Clarificação 1 cobre esse caso, com uma lista de permissão de Flash-Lite gratuitos com vídeo vinda da documentação.

Gratuidade: a API não informa faturamento nem custo. Por isso vale a confirmação obrigatória do proprietário (Clarificação 2), e o custo aparece sempre como "indisponível". A validação, a escrita protegida e a avaliação humana são **importadas da POC 004** sem alterá-la (Clarificação 3). Só as regras de truncamento e de repetição são novas.

## Technical Context

**Language/Version**: Python 3.13 (venv do backend; o SDK exige ≥ 3.11)

**Primary Dependencies**: **`google-genai>=3.6,<4`** (nova, só em `requirements-dev.txt`; justificativa em research R2); `pydantic-settings` (já no projeto); módulos da POC 004 (`tests.openrouter.narration`, `.media`, `.report`); `ffprobe` (já usado)

**Storage**: arquivos em `backend/tests/gemini/results/` (fora do versionamento); arquivo temporário na Files API do Gemini, apagado ao final (expira sozinho em 48 h)

**Testing**: pytest. Marcador novo `gemini` (manual, com rede), excluído do `addopts`. Unit tests sem rede com um cliente falso do SDK na suíte padrão

**Target Platform**: máquina Windows 10 do proprietário, com internet

**Project Type**: web app (FastAPI + frontend). A feature é um **experimento de teste** no backend

**Performance Goals**: sem meta. Os tempos de upload, processamento, geração e total são **medidos**. Espera do arquivo ≤ 300 s (SC-003)

**Constraints**: só Flash-Lite gratuito (lista de permissão), no máximo 1 troca de modelo; nenhuma geração sem `GEMINI_FREE_TIER_CONFIRMED=true`; nenhum upload sem `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true`; no máximo 3 gerações e 1 retentativa por ciclo; sem `tools` nem cache; chave nunca gravada; vídeo original intacto

**Scale/Scope**: 1 vídeo (41,6 s, 5,8 MB, com áudio; cerca de 12,5 mil tokens estimados), 2 a 3 gerações por ciclo, cerca de 10 arquivos novos

Nenhum ponto "NEEDS CLARIFICATION" ficou pendente. Ver [research.md](./research.md), R1 a R8.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Aplicação | Status |
|---|---|---|
| I–IV (design, tokens, movimento, acessibilidade) | Sem UI. Mensagens e relatório em pt-BR | ✅ N/A |
| V. Performance percebida | Nada muda nas páginas. Os tempos da IA são medidos como insumo; visitantes nunca chamam a API (a feature futura persiste a narração) | ✅ |
| VI. Conteúdo separado do código | Prompt em `prompt.txt`. A narração segmentada é só experimental e não muda o modelo de projeto nem os status | ✅ |
| VII. Estúdio seguro / IA supervisionada | Chave só no `.env`, como `SecretStr`, conferida para não aparecer nos arquivos. Duas confirmações explícitas do proprietário (gratuidade e envio). Avaliação humana obrigatória | ✅ |
| Restrições: dependências novas MUST ser justificadas | `google-genai`: exigido pela descrição (SDK oficial); `httpx` não cobre o upload resumível nem a resposta estruturada; restrito ao ambiente de desenvolvimento (`requirements-dev.txt`), fora da aplicação | ✅ justificada (research R2) |
| Restrições: provedor de IA decidido no plano | O provedor em uso (`AI_PROVIDER=local`) **não** muda | ✅ |
| Portões de qualidade | Funcional: unit tests sem rede e testes `gemini` manuais; a suíte atual continua verde (SC-008). Visual, tokens, acessibilidade e performance: N/A | ✅ |

**Resultado antes do Phase 0**: aprovado.

**Re-check depois do Phase 1**: aprovado. Arquivos versionados alterados fora de `backend/tests/gemini/`: `backend/pytest.ini`, `backend/requirements-dev.txt`, `backend/.env.example` e `.gitignore`. Mais o `backend/.env`, que não é versionado. Nada em `app/`, `alembic/`, `frontend/` ou `tests/openrouter/`. Complexity Tracking vazio.

## Project Structure

### Documentation (this feature)

```text
specs/005-gemini-video-narration-poc/
├── plan.md · research.md · data-model.md · quickstart.md
├── contracts/
│   ├── gemini-requests.md   # M1–M2, F1–F3, G1–G2, campos lidos, schema da narração
│   └── results-files.md     # comandos, connection/raw/narracao/avaliacao, seções do relatório
├── checklists/requirements.md
└── tasks.md                 # /speckit-tasks
```

### Source Code

```text
backend/
├── pytest.ini              # ALTERADO: marcador "gemini"; addopts "... and not gemini"
├── requirements-dev.txt    # ALTERADO: google-genai>=3.6,<4
├── .env.example            # ALTERADO: só os nomes GEMINI_* (sem valores reais)
├── .env                    # ALTERADO (não versionado): variáveis GEMINI_* no fim
└── tests/
    ├── openrouter/         # POC 004: SÓ LEITURA (importado)
    └── gemini/             # NOVO
        ├── __init__.py
        ├── settings.py     # GeminiSettings + public_config + results_dir
        ├── client.py       # Wrapper do SDK: GeminiError, GeminiCall, mapeamento de erros, orçamento e retentativa,
        │                   #   seleção e troca de modelo, files upload/poll/delete, generate
        ├── checks.py       # Regras novas: not_truncated, no_excess_repetition, speech_rate_target
        ├── report.py       # write_json/write_text protegidos; relatório de 15 seções; `python -m tests.gemini.report`
        ├── prompt.txt      # Prompt da seção 10 (configurável)
        ├── README.md       # Instruções de reprodução + aviso de privacidade
        ├── test_unit_client.py   # sem rede: SDK falso (models/files/generate), erros, troca, consulta, exclusão
        ├── test_unit_checks.py   # sem rede: regras novas
        ├── test_unit_report.py   # sem rede: seções, custo "indisponível", critérios, comparação com a 004
        ├── test_connection.py    # @gemini — Etapa 1
        ├── test_video_narration.py # @gemini — Etapas 2 e 3
        └── results/        # saídas (não versionado)
.gitignore                  # ALTERADO: backend/tests/gemini/results/
```

**Structure Decision**: segue a estrutura sugerida (`tests/gemini/` com `results/`, `test_connection.py`, `test_video_narration.py`, `prompt.txt` e `README.md`) e acrescenta quatro módulos pequenos para não repetir código entre os testes. O vídeo é lido no lugar original. Importar da 004 cria um acoplamento entre duas pastas experimentais; isso está registrado na spec (Assumptions) para a feature de integração definitiva.

## Phase 0 — Research (concluído) → [research.md](./research.md)

- **R1**: acesso restrito ao 2.5 Flash-Lite; troca única para a lista de permissão {3.5, 3.1, 2.5}-flash-lite.
- **R2**: SDK 3.6.1, `models.generate_content`; sem retentativa do SDK; justificativa da dependência.
- **R3**: Files API (2 GB no plano gratuito, 48 h), consulta a cada 5 s com limite de 300 s, `delete` no `finally`; 1 frame/s com áudio.
- **R4**: limite de duração calculado pelo `input_token_limit` (cerca de 300 tokens/s).
- **R5**: `response_json_schema` sem `oneOf`; extração em 3 passos; sem `tools`.
- **R6**: gratuidade declarada, custo "indisponível", orçamento de 3 gerações, mapeamento de erros.
- **R7**: regras novas de truncamento e repetição.
- **R8**: isolamento e reaproveitamento.

## Phase 1 — Design (concluído)

[data-model.md](./data-model.md) · [contracts/gemini-requests.md](./contracts/gemini-requests.md) · [contracts/results-files.md](./contracts/results-files.md) · [quickstart.md](./quickstart.md)

### Riscos

| Risco | Mitigação |
|---|---|
| A chave nova não tem acesso ao 2.5 Flash-Lite | Troca única para 3.5 ou 3.1 Flash-Lite (R1), registrada |
| O substituto também falha ou a cota está zerada | Sem segunda troca; parada com `QUOTA_EXHAUSTED` ou `MODEL_UNAVAILABLE` documentada (FR-032) |
| O schema é recusado pelo modelo | `SCHEMA_UNSUPPORTED` sem gastar outra geração; rodar de novo com `GEMINI_STRUCTURED_OUTPUT=false` |
| O arquivo remoto não é apagado | `finally` + registro do `name`; expira em 48 h |
| O Google pode usar o vídeo enviado (plano gratuito) | Confirmação obrigatória de envio + aviso no relatório e no README |
| Mudanças na 004 quebram a 005 | Unit tests da 005 cobrem as funções importadas; a 004 fica congelada |

## Complexity Tracking

Nenhuma violação a justificar.
