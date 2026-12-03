# Quickstart: validar a narração explicativa (feature 008)

Comandos em `D:\portifolio\backend`, no PowerShell. Detalhes: [contrato](./contracts/narration-prompt.md).

## 0. Pré-requisitos

- `.env` com chave do Gemini, `GEMINI_FREE_TIER_CONFIRMED=true`, `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true` e, de preferência, `GEMINI_MODEL=gemini-3.5-flash-lite`.
- Docker e banco ligados para o script, o estúdio e a suíte completa.
- Dois direcionamentos bem diferentes em `specs/008-video-explainer-narration/validation/`: `direcionamento-b.txt` (o do projeto: arquitetura e decisões) e `direcionamento-c.txt` (por exemplo, fluxo de uso passo a passo, omitindo o login), ambos para quem quer entender o app, não para leigos.
- Lista das telas principais do vídeo, feita **antes** de ver os resultados (SC-002).

## 1. Linha de base (antes de mudar o prompt; 3 gerações)

```powershell
$v = "..\specs\008-video-explainer-narration\validation"
.\.venv\Scripts\python -m scripts.narration_compare --project <uuid> --direction-b "$v\direcionamento-b.txt" --direction-c "$v\direcionamento-c.txt" --label antes
```

## 2. Testes automáticos (sem rede)

```powershell
.\.venv\Scripts\python -m pytest tests/test_prompts.py tests/test_gemini.py tests/test_narration_rules.py -q
.\.venv\Scripts\python -m pytest -q
```

O primeiro não precisa de banco (69 testes passavam antes da mudança). O segundo é a suíte padrão (SC-008).

## 3. Chamada real (2 chamadas)

```powershell
.\.venv\Scripts\python -m pytest tests/live -m gemini_live -s
```

Esperado: validação `passed`, arquivo remoto excluído e mais tokens de entrada que os 4.199 da 006 (confirma `HIGH`).

## 4. Depois da mudança (3 gerações)

Repetir o passo 1 com `--label depois`.

## 5. Avaliação humana

Sem abrir os gabaritos, assistir ao vídeo com cada relatório e registrar em `validation/avaliacao.md`:

| Critério | Meta |
|---|---|
| Trechos que correspondem ao vídeo | ≥ 90% (SC-001) |
| Telas principais explicadas | ≥ 90% (SC-002) |
| Afirmações sem origem | 0 (SC-003) |
| X, Y e Z associadas à condição certa | 3 de 3 (SC-004) |
| Pedidos do direcionamento atendidos | 100% (SC-005) |
| Clareza explicativa | ≥ 4 e ≥ "antes" (SC-006) |
| Trechos dentro do ritmo | ≥ 90% (SC-007) |
| Dados pessoais ou credenciais narrados | 0 (FR-016) |

Se alguma meta falhar, ajustar o prompt e repetir os passos 4 e 5. Se persistir, avaliar `high` ou `AGENTIC` (research R1 e R2).

## 6. Fluxo do estúdio

Gerar a narração de um projeto já aprovado e conferir: a versão pública não muda antes da aprovação; `prompt_version` é `gemini-v2`; editar, aprovar e ouvir a voz funcionam.
