# Contrato: requisições ao OpenRouter (POC 004)

Todas as requisições usam o cabeçalho `Authorization: Bearer <OPENROUTER_API_KEY>`, que nunca é registrado, e `Content-Type: application/json`. Base: `OPENROUTER_BASE_URL`.

## 1. Metadados (não contam no orçamento de geração)

| # | Chamada | Uso | Campos lidos |
|---|---|---|---|
| M1 | `GET /key` | Validar a chave (401 → `KEY_INVALID`) | `data.is_free_tier`, `data.limit`, `data.usage`, `data.rate_limit` (se houver). **Não** ler nem gravar `data.label` |
| M2 | `GET /models/{OPENROUTER_MODEL}/endpoints` | Disponibilidade, gratuidade e modalidades | `data.architecture.input_modalities`, `data.endpoints[].pricing`, `.status`, `.provider_name`, `.context_length`, `.max_completion_tokens` |

Regras de M2: lista de endpoints vazia ou 404 → `MODEL_UNAVAILABLE`. Algum `pricing.prompt` ou `pricing.completion` diferente de `"0"` → `MODEL_NOT_FREE`. Sem `image` e sem `video` → `MODEL_NO_VISUAL_INPUT`, e a etapa 2 nem começa.

## 2. Geração: `POST /chat/completions`

Corpo comum a todas as gerações, com campos **proibidos**: `models`, `route`, `provider.allow_fallbacks=true`, ou qualquer `model` diferente de `OPENROUTER_MODEL`.

```json
{ "model": "<OPENROUTER_MODEL>", "temperature": 0.2, "max_tokens": <n>, "messages": [ … ] }
```

### G1 — Texto (etapa 1)

`max_tokens: 512`. Mensagem `user` com o prompt da spec (§7): *"Responda em português do Brasil confirmando que a integração com o OpenRouter está funcionando e explique brevemente sua capacidade de interpretação visual."*

Sucesso: HTTP 200, `choices[0].message.content` com conteúdo e `model == OPENROUTER_MODEL` (sem diferenciar maiúsculas). Também aceita o modelo base sem `:free`, desde que `usage.cost` seja 0 ou não exista. Os dois casos ficam registrados.

### G2 — Vídeo direto (estratégia A)

`max_tokens: 4096`, `response_format: {"type":"json_object"}`.

```json
"messages": [{ "role": "user", "content": [
  { "type": "text", "text": "<conteúdo de prompts/narration.md>" },
  { "type": "video_url", "video_url": { "url": "data:video/mp4;base64,<…>" } },
  { "type": "text", "text": "<instrução de formato: duração real = 41.57 s; timestamps MM:SS entre 00:00 e 00:41; JSON exato {duration_seconds, language:'pt-BR', segments:[{start,end,text}]}; fale ~2–3 palavras/s>" }
]}]
```

### G3 — Frames (estratégia B)

Mesmos parâmetros de G2. O vídeo é trocado por pares em ordem cronológica:

```json
{ "type": "text", "text": "Frame 3 — t=00:05" },
{ "type": "image_url", "image_url": { "url": "data:image/jpeg;base64,<…>" } }
```

A instrução de formato acrescenta: *"Os frames são amostras do vídeo; use os timestamps indicados como referência temporal."*

## 3. Resposta: campos lidos e gravados

| Campo | Destino |
|---|---|
| Corpo JSON inteiro | `raw_response.json`, depois de conferir que não contém a chave |
| `id` | `ApiCall.generation_id` |
| `model` | `ApiCall.used_model` |
| `choices[0].message.content` | Texto para a extração do JSON (research R8) |
| `choices[0].message.reasoning` | Fica só na resposta bruta |
| `choices[0].finish_reason` | `ApiCall.finish_reason`. `length` gera aviso de resposta cortada |
| `usage.prompt_tokens`, `usage.completion_tokens`, `usage.completion_tokens_details.reasoning_tokens`, `usage.cost` | Métricas. Ausente → `null` → "indisponível" |
| `error.code`, `error.message` (respostas não 200) | `PocError.detail` |

Status e política de retentativa: ver research R5.
