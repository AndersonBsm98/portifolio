> **POC congelada; código definitivo em `app/integrations/ai/`** (feature 006).

# POC 004 — OpenRouter + Gemma 4 para narração de vídeo

Experimento **isolado**. Ele não muda a aplicação (`app/`), o frontend, o banco nem o provedor de IA em uso (Ollama). Spec, plano e decisões: [`specs/004-openrouter-narration-poc/`](../../../specs/004-openrouter-narration-poc/). O roteiro completo de validação está em [`quickstart.md`](../../../specs/004-openrouter-narration-poc/quickstart.md).

## Pré-requisitos

- `backend/.venv` com `requirements-dev.txt` instalado. A POC não traz dependência nova.
- `ffmpeg` e `ffprobe` no PATH.
- Uma chave do OpenRouter. Conta gratuita, sem créditos.

## Configuração (`backend/.env`)

As variáveis já estão no fim do arquivo. Só falta preencher a chave:

```env
OPENROUTER_API_KEY=<sua chave>
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=google/gemma-4-26b-a4b-it:free
```

Variáveis opcionais (os padrões estão em [`data-model.md`](../../../specs/004-openrouter-narration-poc/data-model.md#pocsettings-configuração)):

| Variável | Padrão | Para quê |
|---|---|---|
| `OPENROUTER_VIDEO_PATH` | vídeo do projeto `0e07309e-…` | Outro vídeo (por exemplo, em `tests/openrouter/assets/`) |
| `OPENROUTER_STRATEGY` | `auto` | `video` (envio direto) ou `frames` (forçar a extração de frames) |
| `OPENROUTER_PROMPT_PATH` | `tests/openrouter/prompts/narration.md` | Outro prompt, sem mexer no código |
| `OPENROUTER_MAX_FRAMES` / `OPENROUTER_FRAME_INTERVAL_SECONDS` / `OPENROUTER_FRAME_DIFF_THRESHOLD` | `20` / `2.0` / `4.0` | Amostragem de frames |
| `OPENROUTER_MAX_VIDEO_MB` / `OPENROUTER_MAX_VIDEO_SECONDS` | `20` / `120` | Limites do envio direto |
| `OPENROUTER_TIMEOUT_SECONDS` / `OPENROUTER_MAX_RETRIES` | `180` / `1` | Tempo limite e retentativa (de 0 a 1) |

## Como rodar (em `backend/`)

```powershell
# 0. Testes sem rede (não precisam de chave). Também rodam na suíte padrão.
.\.venv\Scripts\python -m pytest tests/openrouter -q

# 1. Conectividade: valida chave e modelo e faz 1 pergunta de texto
.\.venv\Scripts\python -m pytest tests/openrouter -m openrouter -k connection -s

# 2/3. Vídeo + narração. Só roda se a etapa 1 terminou com ok=true
.\.venv\Scripts\python -m pytest tests/openrouter -m openrouter -k narration -s

# Regerar o relatório depois da avaliação humana. NÃO chama a API
.\.venv\Scripts\python -m tests.openrouter.report
```

Cada execução das etapas 1 a 3 gasta a cota gratuita. Um ciclo completo faz no máximo **5 requisições de geração**, e só **1 retentativa** é permitida no ciclo inteiro. Repita uma execução apenas quando quiser comparar resultados.

## Resultados (`tests/openrouter/results/`, fora do versionamento)

| Arquivo | Conteúdo |
|---|---|
| `connection.json` | Resultado da etapa 1 (chave, modelo, resposta de texto, métricas) |
| `raw_response.json` | Respostas originais da API, metadados do vídeo, frames, achados e erros |
| `narracao.json` | Narração devolvida pelo modelo, segmentos com palavras por segundo e as validações automáticas |
| `avaliacao_humana.json` | **Preencha à mão**: nota de 1 a 5 em 4 critérios, comentários e `recomendacao` (`viavel`, `viavel_com_ressalvas` ou `nao_viavel`) |
| `relatorio.md` | Relatório técnico com 12 seções e a recomendação final |

A narração é aprovada com **média ≥ 4** e **nota 5 em "ausência de invenções"**. Até as 4 notas serem preenchidas, a recomendação fica "pendente de avaliação humana".

## Garantias

- Só o modelo `:free` configurado é usado, sem lista de fallback. A execução para se a resposta vier de outro modelo ou com custo maior que 0.
- A chave só vai no cabeçalho HTTP. Cada arquivo de resultado é conferido para não conter a chave antes de ser gravado.
- Erros e respostas reais são gravados como vieram. Nada é simulado.
