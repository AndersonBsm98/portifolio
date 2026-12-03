# Data Model: Narração explicativa (feature 008)

Sem tabelas, colunas ou migrações novas.

## Documento de narração (inalterado)

Segue a [feature 006](../006-gemini-narration-integration/data-model.md): `version`, `language`, `duration_seconds`, `segments[{start, end, text}]`, `warnings`, `source`, `model`, `generated_at`.

| Campo existente | Mudança |
|---|---|
| `narration_prompt_version` | Passa a receber `gemini-v2` nas novas gerações |

Estados, aprovação e descarte de resultados tardios não mudam.

## Cena (transitória)

Existe só na resposta do modelo. Não é salva, exibida nem registrada em log.

| Campo | Tipo | Regra |
|---|---|---|
| `start`, `end` | `MM:SS` | Pedidos ao modelo; não validados |
| `shows` | texto | O que é visível; sem credenciais nem dados pessoais |

Cenas ausentes ou malformadas não reprovam a geração. A validação bloqueante segue sobre `duration_seconds`, `language` e `segments`.

## Entradas e precedência

Regras fixas > vídeo > direcionamento (`ai_context`, até 5.000 caracteres, opcional) > contexto (título, descrição, tecnologias, `technical_spec` até 4.000 caracteres).
