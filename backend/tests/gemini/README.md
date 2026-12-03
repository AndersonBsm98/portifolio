> **POC congelada; código definitivo em `app/integrations/ai/`** (feature 006).

# POC 005 — Narração de vídeo com a API do Google Gemini (experimental)

POC isolada: não altera a aplicação, o banco, as rotas, o frontend nem o Ollama. Roteiro completo em
`specs/005-gemini-video-narration-poc/quickstart.md`.

## Pré-requisitos

- `cd backend` e `.\.venv\Scripts\python -m pip install -r requirements-dev.txt` (inclui `google-genai`).
- `ffprobe` no PATH.
- Chave do Google AI Studio de um projeto **sem faturamento**.

## Variáveis (`backend/.env`, nunca versionado)

| Variável | Padrão | Observação |
|---|---|---|
| `GEMINI_API_KEY` (ou `GOOGLE_API_STUDIO`) | — | A chave existente em `GOOGLE_API_STUDIO` é reaproveitada |
| `GEMINI_MODEL` | `gemini-2.5-flash-lite` | Só Flash-Lite |
| `GEMINI_TIMEOUT_SECONDS` | `300` | Por requisição e para a espera do arquivo |
| `GEMINI_FREE_TIER_CONFIRMED` | `false` | `true` só depois de conferir no AI Studio que o projeto está sem faturamento |
| `GEMINI_VIDEO_UPLOAD_AUTHORIZED` | `false` | `true` só para vídeos sem dados confidenciais, pessoais sensíveis ou credenciais |

Opcionais: `GEMINI_VIDEO_PATH`, `GEMINI_PROMPT_PATH`, `GEMINI_STRUCTURED_OUTPUT`, `GEMINI_MAX_OUTPUT_TOKENS`,
`GEMINI_POLL_INTERVAL_SECONDS`, `GEMINI_MAX_RETRIES`, `GEMINI_MAX_VIDEO_MB`.

⚠️ **Privacidade**: no plano gratuito, o Google pode usar o conteúdo enviado (vídeo, prompts e respostas) para
melhorar os produtos dele.

**Modelo**: `gemini-2.5-flash-lite` não está disponível para chaves novas (HTTP 404). A POC faz **uma** troca
automática para outro Flash-Lite gratuito com vídeo (`gemini-3.5-flash-lite` / `gemini-3.1-flash-lite`) e registra
o motivo.

## Comandos (em `backend/`)

```powershell
.\.venv\Scripts\python -m pytest tests/gemini -q                            # unit tests, sem rede
.\.venv\Scripts\python -m pytest tests/gemini -m gemini -k connection -s    # etapa 1 (texto)
.\.venv\Scripts\python -m pytest tests/gemini -m gemini -k narration -s     # etapas 2 e 3 (vídeo)
.\.venv\Scripts\python -m tests.gemini.report                               # regera o relatório, sem API
```

## Resultados (`tests/gemini/results/`, fora do versionamento)

`connection.json`, `raw_response.json`, `narracao.json`, `avaliacao_humana.json`, `relatorio.md`.
A chave é conferida antes de gravar cada arquivo; o arquivo remoto é excluído ao final.

## Avaliação humana

Assista ao vídeo, preencha `avaliacao_humana.json` (notas 1 a 5 nos 4 critérios, `recomendacao` =
`viavel` | `viavel_com_ressalvas` | `nao_viavel`) e regere o relatório.

## Política de cota

No máximo 3 gerações e 1 retentativa por execução; sem execução automática ou contínua; cota diária esgotada
(`QUOTA_EXHAUSTED`) encerra sem recorrer a serviços pagos. Custo sempre "indisponível (a API não informa)".
