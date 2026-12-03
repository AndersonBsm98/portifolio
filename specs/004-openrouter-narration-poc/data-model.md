# Data Model: POC de narração de vídeo com modelo gratuito via OpenRouter

**Feature**: `004-openrouter-narration-poc` | **Date**: 2026-12-01

Nada aqui vai para o banco de dados (FR-024). As entidades existem só em memória e nos arquivos de `backend/tests/openrouter/results/`. Os formatos dos arquivos estão em [contracts/](./contracts/).

---

## PocSettings (configuração)

Lida de `backend/.env` e das variáveis de ambiente, com `extra="ignore"`. É separada de `app.core.config.Settings`.

| Campo | Tipo | Padrão | Regras |
|---|---|---|---|
| `OPENROUTER_API_KEY` | `SecretStr` | `""` | Obrigatório para chamar a API. Vazio → `KEY_MISSING`. Nunca é serializado |
| `OPENROUTER_BASE_URL` | `str` | `https://openrouter.ai/api/v1` | Sem `/` no final |
| `OPENROUTER_MODEL` | `str` | `google/gemma-4-26b-a4b-it:free` | MUST terminar em `:free`, senão `MODEL_NOT_FREE` antes de qualquer chamada (FR-003) |
| `OPENROUTER_VIDEO_PATH` | `Path` | `D:\portifolio\video\projects\0e07309e-7a90-4c16-9d2a-59151ce67ae1\video.mp4` | Vídeo de referência |
| `OPENROUTER_PROMPT_PATH` | `Path` | `tests/openrouter/prompts/narration.md` | Prompt configurável (FR-013) |
| `OPENROUTER_STRATEGY` | `auto \| video \| frames` | `auto` | Ver research R6 |
| `OPENROUTER_TIMEOUT_SECONDS` | `int` | `180` | > 0 |
| `OPENROUTER_MAX_RETRIES` | `int` | `1` | De 0 a 1 (FR-022) |
| `OPENROUTER_MAX_FRAMES` | `int` | `20` | De 1 a 20 (Clarificação 3) |
| `OPENROUTER_FRAME_INTERVAL_SECONDS` | `float` | `2.0` | > 0 |
| `OPENROUTER_FRAME_DIFF_THRESHOLD` | `float` | `4.0` | De 0 a 255 |
| `OPENROUTER_MAX_VIDEO_MB` | `int` | `20` | Limite da estratégia A |
| `OPENROUTER_MAX_VIDEO_SECONDS` | `int` | `120` | Limite da POC |
| `FFMPEG_BIN` / `FFPROBE_BIN` | `str` | `ffmpeg` / `ffprobe` | Mesmos nomes de variável que o backend já usa |

Só os três primeiros campos vão para o `.env` (pedido do proprietário). Os demais são opcionais e funcionam pelo padrão.

---

## ApiCall (registro de cada requisição)

| Campo | Tipo | Observação |
|---|---|---|
| `kind` | `metadata \| generation` | Só `generation` entra no orçamento de 5 chamadas (SC-006) |
| `purpose` | `key_check \| model_check \| text \| video \| frames` | |
| `attempt` | `int` | 1, ou 2 numa retentativa |
| `started_at` / `elapsed_seconds` | `datetime` / `float` | Medido no cliente (`time.perf_counter`) |
| `http_status` | `int \| null` | `null` em timeout ou falha de conexão |
| `requested_model` / `used_model` | `str` / `str \| null` | `used_model` vem de `response.model` |
| `generation_id` | `str \| null` | `response.id` |
| `prompt_tokens` / `completion_tokens` / `reasoning_tokens` | `int \| null` | `usage.*`. `null` aparece como "indisponível" |
| `cost` | `float \| null` | `usage.cost`. Maior que 0 → `MODEL_NOT_FREE` |
| `finish_reason` | `str \| null` | |
| `error` | `PocError \| null` | |

## PocError

| Campo | Tipo | Observação |
|---|---|---|
| `code` | enum | Os códigos de research R5 |
| `message` | `str` | Em pt-BR e acionável. Nunca traz a chave nem cabeçalhos |
| `retryable` | `bool` | Segue a política de R5 |
| `detail` | `str \| null` | Mensagem da API (`error.message`), se houver |

---

## VideoInfo (vídeo de referência)

| Campo | Tipo | Origem |
|---|---|---|
| `path` | `Path` | Configuração |
| `exists` | `bool` | `Path.is_file()` |
| `size_bytes` | `int` | `stat` |
| `format` / `codec` | `str` | `media_processor.probe`, que exige MP4 e H.264 |
| `duration_seconds` | `float` | `probe` |
| `width` / `height` | `int` | `probe` |
| `has_audio` | `bool` | `ffprobe` (faixa `codec_type=audio`) |
| `audio_sent` | `bool` | Sempre `false` nesta POC. Na estratégia A o arquivo vai inteiro, mas o prompt pede análise **visual**, e o relatório avisa que o provedor pode ter "ouvido" o áudio |

Validações antes do envio, na ordem: existe → formato → duração ≤ `OPENROUTER_MAX_VIDEO_SECONDS` → tamanho ≤ `OPENROUTER_MAX_VIDEO_MB` (só na estratégia A).

## Frame (estratégia B)

| Campo | Tipo | Regras |
|---|---|---|
| `index` | `int` | Ordem cronológica, a partir de 0 |
| `timestamp_seconds` | `float` | Tempo original no vídeo |
| `timestamp_label` | `str` | `MM:SS` |
| `path` | `Path` | JPEG temporário, com no máximo 768 px |
| `diff_from_previous_kept` | `float \| null` | De 0 a 255. `null` no primeiro |
| `kept` | `bool` | `false` quando a diferença fica abaixo do limiar |

Invariantes: no máximo `OPENROUTER_MAX_FRAMES` frames mantidos; timestamps em ordem crescente; o primeiro candidato é sempre mantido.

---

## Narration (resposta esperada do modelo)

Formato completo em [contracts/narration.schema.json](./contracts/narration.schema.json).

| Campo | Tipo |
|---|---|
| `duration_seconds` | `number` |
| `language` | `string` (esperado `pt-BR`) |
| `segments[]` | `{ start: "MM:SS", end: "MM:SS", text: string }` |

No processamento, cada segmento ganha `start_seconds`, `end_seconds`, `word_count` e `words_per_second`. Esses campos só aparecem em `narracao.json`; o texto do modelo não muda.

## ValidationResult

| Campo | Tipo |
|---|---|
| `status` | `passed \| failed \| not_run` |
| `checks[]` | `{ rule, severity: blocking \| warning, passed: bool, message, segment_index?: int }` |

As regras e os limites estão em research R9.

---

## HumanEvaluation (Clarificação 4)

Arquivo `results/avaliacao_humana.json`, preenchido à mão. Formato em [contracts/results-files.md](./contracts/results-files.md).

| Campo | Tipo | Regras |
|---|---|---|
| `avaliador` | `str` | Papel, sem dados pessoais (por exemplo, "proprietário") |
| `data` | `date` | |
| `criterios.fidelidade_ao_video` | `{nota: 1–5, comentario}` | |
| `criterios.ausencia_de_invencoes` | `{nota: 1–5, comentario}` | |
| `criterios.precisao_dos_timestamps` | `{nota: 1–5, comentario}` | |
| `criterios.qualidade_texto_pt_br` | `{nota: 1–5, comentario}` | |
| `recomendacao` | `viavel \| viavel_com_ressalvas \| nao_viavel \| null` | Opinião do avaliador |
| `observacoes` | `str` | |

Valores calculados: `media` (das 4 notas) e `aprovada = media >= 4 and ausencia_de_invencoes.nota == 5`. Se faltar alguma nota, o estado é `pendente`.

## RunReport

Junta `PocSettings` (sem a chave), `VideoInfo`, a estratégia usada, os `Frame`s, a lista de `ApiCall`, o `ValidationResult`, a `HumanEvaluation`, os erros, as limitações e os pontos positivos e negativos. É renderizado em `relatorio.md`.

### Estados de uma execução

```text
config_ok ──► key_ok ──► model_ok ──► text_ok ──► video_ok ──► strategy_A ──┬─► response ──► validated ──► report
   │            │           │            │           │                     └─► (VIDEO_REJECTED/limits) ─► strategy_B ──► response …
   └─ erro ─────┴───────────┴────────────┴───────────┴─► report (com o erro; a resposta da API não é simulada)
```

Qualquer erro termina a execução e gera o relatório até o ponto alcançado, menos `KEY_MISSING` na etapa 1, que só mostra a mensagem no terminal. A estratégia B só começa a partir dos erros listados em research R6.
