# Research: POC de narração de vídeo com a API do Google Gemini

**Feature**: `005-gemini-video-narration-poc` | **Date**: 2026-12-01

**Fontes** (consultadas em 2026-12-01, versões `.md.txt` da documentação oficial):
- `ai.google.dev/gemini-api/docs/models`
- `.../pricing`
- `.../video-understanding`
- `.../files`
- `.../structured-output`
- `.../rate-limits`
- PyPI `google-genai` (3.6.1, `requires_python >=3.11`), instalado **só** numa pasta temporária para inspecionar a API
- O código da POC 004 (`backend/tests/openrouter/`)

---

## R1. Modelo: `gemini-2.5-flash-lite` está restrito; o substituto previsto é `gemini-3.5-flash-lite`

**Achado** (página *models*, seção "Gemini 2.5 Flash-Lite"):

> *"we are limiting access to the 2.5 models to users who have actively used them in the past. `gemini-2.5-flash-lite` is not deprecated and will continue to be served […]. For any new projects, use our latest models: Gemini 4 Hydrogen or 3.5 Flash-Lite."*

| Modelo | Situação na documentação | Plano gratuito (página *pricing*) | Vídeo |
|---|---|---|---|
| `gemini-2.5-flash-lite` | Estável, **acesso restrito a quem já usava** | Entrada e saída "Free of charge" | Sim (*"text, image, video"*) |
| `gemini-3.5-flash-lite` | Estável, recomendado para projetos novos | Entrada e saída "Free of charge"; Search e Maps "Not available" | Sim (preço pago cita *"text / image / video / audio"*) |
| `gemini-3.1-flash-lite` | Estável | Tem seção com coluna Free Tier | Sim |
| `gemini-2.0-flash-lite` | **Desligado** | — | — |
| `*-flash-lite-tts` / `*-flash-lite-image` | Outras modalidades | — | Não servem |

**Decision**: manter `GEMINI_MODEL=gemini-2.5-flash-lite`, como pede a descrição. A regra de troca única da Clarificação 1 (FR-005) cobre o cenário provável de a chave ser nova e não ter acesso. O substituto é escolhido assim:

1. `client.models.list()` → nomes no formato `models/gemini-<versão>-flash-lite` (com ou sem sufixo de data), **excluindo** os que contêm `tts`, `image`, `live`, `audio` ou `embedding`, e só os que têm `generateContent` em `supported_actions`.
2. **Lista de permissão de gratuidade com vídeo**: `{"gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "gemini-2.5-flash-lite"}`. A API **não** expõe preço nem modalidades por modelo, por isso a gratuidade e o suporte a vídeo vêm da documentação acima e ficam numa constante com a data da consulta. Assim a POC não usa um Flash-Lite novo que ainda não foi conferido.
3. Escolhe a maior versão que esteja nas duas listas e seja diferente do modelo que falhou. Prefere a versão estável (sem `-preview`).

**Quando acontece a troca**: o `models.get(GEMINI_MODEL)` pode responder mesmo para um modelo restrito, e a restrição só aparecer na geração (403 `PERMISSION_DENIED` ou 404 `NOT_FOUND` citando o modelo). Por isso a troca acontece **uma única vez**: no `models.get`, ou na **primeira** geração (o teste de texto) quando ela falhar com erro de acesso ao modelo. Nesse caso o teste de texto é repetido com o substituto. Assim a troca sempre ocorre **antes da narração** e nunca depois. (A FR-005 foi ajustada de "antes da primeira geração" para "antes da geração da narração".)

**Alternatives considered**: usar direto `gemini-3.5-flash-lite` na configuração. Foi descartado porque o proprietário pediu `gemini-2.5-flash-lite` como modelo inicial, e a troca automática registrada está coberta pela Clarificação 1.

---

## R2. SDK e API: `google-genai` 3.6.1 com `models.generate_content`

**Decision**: usar o SDK oficial `google-genai` (3.6.1) com `client.models.generate_content`, `client.files.upload/get/delete` e `client.models.get/list`.

**Rationale**:
- A documentação agora mostra os exemplos com a nova **Interactions API** (`client.interactions.create`). A inspeção do SDK 3.6.1 confirma que `models.generate_content` continua disponível, com `GenerateContentConfig.response_mime_type`, `response_json_schema`, `media_resolution`, `thinking_config` e `tools`.
- `generate_content` devolve `usage_metadata` com `prompt_token_count`, `candidates_token_count`, `thoughts_token_count`, `total_token_count`, **`prompt_tokens_details` por modalidade** (texto, vídeo e áudio separados, ótimo para o relatório) e `traffic_type`. Também devolve `model_version`, `response_id`, `candidates[0].finish_reason` e `prompt_feedback.block_reason`.
- É a API mais estável do SDK. Se a POC for promovida, a troca para Interactions fica isolada num único módulo.
- O cliente é criado com `genai.Client(api_key=..., http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_SECONDS*1000))`, passando a chave **explicitamente**, para não pegar por engano uma `GOOGLE_API_KEY` do ambiente.

**Retentativas**: no SDK 3.6.1, `retry_options=None` significa *"never retry"* (`stop_after_attempt(1)`). A POC controla a política sozinha (R6).

**Dependência nova (exigência da constituição)**: `google-genai>=3.6,<4` só em `backend/requirements-dev.txt`. Ela é necessária porque a descrição exige o SDK oficial, e o `httpx` atual não cobre o protocolo de upload resumível da Files API nem os tipos de resposta estruturada. Ela não vai para `requirements.txt`, então não entra na aplicação. Ela traz `tenacity`, `google-auth` e `websockets` como dependências transitivas, aceitáveis no ambiente de desenvolvimento.

**Alternatives considered**: REST com `httpx`, que exigiria reimplementar o upload resumível e contraria o pedido do SDK oficial. Interactions API, que é mais nova e menos estável e não dá uma contagem de tokens equivalente por modalidade.

---

## R3. Envio do vídeo: Files API

**Achados** (*video-understanding*, *files*):
- Métodos de entrada: **File API** com até **2 GB por arquivo no plano gratuito** (20 GB no pago), 20 GB por projeto, **arquivos guardados por 48 h**. Dados embutidos na requisição só para menos de 100 MB ou 20 MB por requisição.
- Fluxo: `files.upload(file=path)`, depois consultar `files.get(name)` até `state == ACTIVE`. Estados possíveis: `STATE_UNSPECIFIED`, `PROCESSING`, `ACTIVE`, `FAILED`. A documentação consulta a cada 5 s.
- `files.delete(name)` remove o arquivo antes das 48 h.
- Processamento padrão: *static*, **1 frame por segundo**, juntando **imagem e áudio**. O modelo entende timestamps no formato `MM:SS`.
- Para Gemini 2.5 ou mais novo, até 10 vídeos por requisição. A *agentic video understanding* existe, mas é recomendada para vídeos longos e gasta mais tokens, então **não** é usada (a documentação recomenda *static* para clipes com menos de 5 minutos).

**Decision**:
- **Estratégia principal "vídeo direto"**: `files.upload(file=<caminho original>, config={"mime_type": "video/mp4", "display_name": "poc005-<uuid8>"})`. O arquivo é lido do armazenamento existente, **sem cópia nem modificação** (FR-012).
- **Espera**: consulta a cada `GEMINI_POLL_INTERVAL_SECONDS=5` s, até `GEMINI_TIMEOUT_SECONDS=300` s de espera total. `FAILED` → `FILE_PROCESSING_FAILED` (com `file.error`). Passar do tempo → `FILE_PROCESSING_TIMEOUT`. Não há laço sem fim (FR-013).
- **Limpeza**: `files.delete` num `finally`, sempre que o upload tiver devolvido um `name` (FR-014). Uma falha aqui → `FILE_DELETE_FAILED`, com `name` e `expiration_time` registrados.
- **Pedido**: `contents=[file_ref, prompt]`, com o vídeo **antes** do texto, como na documentação, e uma instrução de formato com a duração real.
- **Estratégia alternativa** (FR-015): só quando a validação local indicar tamanho acima de 2 GB ou duração acima do limite calculado (R4). Para o vídeo de referência (5,8 MB, 41,6 s) ela **não se aplica**, então fica documentada e **não implementada** nesta POC. Se acontecer, o erro é `VIDEO_TOO_LARGE` ou `VIDEO_TOO_LONG` e o relatório registra "estratégia alternativa necessária e não executada". Isso evita infraestrutura nova (FR-030).

---

## R4. Limites e validação local do vídeo

**Decision**:
- **Metadados**: reutilizar `app.integrations.ai.media_processor.probe` (só leitura, exige MP4/H.264) e o `inspect_video` da POC 004 (`tests.openrouter.media`), que já traz tamanho e presença de áudio.
- **Tamanho**: ≤ 2 GB (limite gratuito da Files API), configurável por `GEMINI_MAX_VIDEO_MB=2048`.
- **Duração**: a documentação não traz uma duração máxima fixa para upload (só limita YouTube no plano gratuito). O limite real é a janela de contexto. Estimativa da documentação: cerca de **300 tokens por segundo** no processamento padrão (1 frame/s + áudio). A POC calcula `max_seconds = input_token_limit (de models.get) × 0,8 ÷ 300`. Ela registra esse valor e reprova com `VIDEO_TOO_LONG` acima dele. Para o vídeo de referência, a estimativa fica em cerca de 12,5 mil tokens.
- **Autorização** (FR-011): `GEMINI_VIDEO_UPLOAD_AUTHORIZED=false` por padrão. Com `false`, nenhum upload acontece (`UPLOAD_NOT_AUTHORIZED`).

---

## R5. Resposta estruturada

**Decision**: `GenerateContentConfig(response_mime_type="application/json", response_json_schema=NARRATION_SCHEMA, temperature=0.2, max_output_tokens=8192)`.
- `NARRATION_SCHEMA` = o schema da POC 004 (`specs/004-openrouter-narration-poc/contracts/narration.schema.json`), reduzido ao que o Gemini aceita: `object`, `required`, `properties`, `array`, `items` e `string` com `pattern` para `MM:SS`. **Sem** `oneOf`, para evitar recusa.
- **Sem** `tools` (FR-018a: nada de Search, Maps ou execução de código) e sem `cached_content`.
- O texto da resposta (`response.text`) passa pela **mesma extração em 3 passos** da 004 (`extract_json`), porque o modelo pode ainda assim envolver o JSON em texto. O `response.parsed` não é usado como fonte de verdade.
- Se o modelo recusar o schema (400 `INVALID_ARGUMENT` citando o schema): **não** há nova requisição automática, porque isso gastaria cota. O erro `SCHEMA_UNSUPPORTED` é registrado, e o proprietário pode rodar de novo com `GEMINI_STRUCTURED_OUTPUT=false` (o JSON é pedido só pelo prompt).

---

## R6. Plano gratuito, cota e política de erros

**Achados** (*rate-limits*, *pricing*):
- Os limites são **por projeto**, não por chave: RPM, TPM e RPD. O RPD zera à meia-noite do horário do Pacífico. Os valores exatos por modelo e por nível **não** estão na página; eles aparecem em `aistudio.google.com/rate-limit`.
- Nível "Free": projeto ativo, sem faturamento. O nível 1 exige uma conta de faturamento vinculada.
- No plano gratuito, o conteúdo é *"Used to improve our products: Yes"* (FR-033).
- A API **não** informa custo nem se há faturamento. `usage_metadata.traffic_type` (`ON_DEMAND`, etc.) não distingue gratuito de pago.

**Decision**:
- **Gratuidade** (Clarificação 2, FR-007): `GEMINI_FREE_TIER_CONFIRMED=false` por padrão. Sem `true`, nada é gerado (`FREE_TIER_NOT_CONFIRMED`). O relatório mostra *"declarada pelo proprietário em <data da execução>"*. O custo aparece **sempre** como "indisponível (a API não informa)" e nunca como 0.
- **Orçamento**: no máximo **3 gerações por ciclo**: o texto, o texto repetido com o modelo substituto (só se houver troca) e a narração. No máximo **1 retentativa** no ciclo inteiro, e ela também conta no orçamento. Se o orçamento acabar, a execução para.
- **Repetir** só em: timeout, falha de conexão, 500, 503, 504, ou 429 com `retryDelay` ≤ 30 s nos `details` (`google.rpc.RetryInfo`). 429 de cota diária (`RESOURCE_EXHAUSTED` com `quotaId` contendo `PerDay`) → **parar** (`QUOTA_EXHAUSTED`, FR-027).

| Situação | Código interno |
|---|---|
| `GEMINI_API_KEY` vazia | `KEY_MISSING` |
| 400 `INVALID_ARGUMENT` com "API key not valid", 401 | `KEY_INVALID` |
| 403 `PERMISSION_DENIED` sem citar o modelo | `PERMISSION_DENIED` |
| 404 `NOT_FOUND` ou 403 citando o modelo; `models.get` falha | `MODEL_UNAVAILABLE` (dispara a troca única, R1) |
| Nenhum Flash-Lite gratuito com vídeo encontrado | `NO_FREE_MODEL` |
| 400 `FAILED_PRECONDITION` "billing" / free tier indisponível | `BILLING_REQUIRED` |
| `GEMINI_FREE_TIER_CONFIRMED` diferente de `true` | `FREE_TIER_NOT_CONFIRMED` |
| 429 por minuto | `RATE_LIMITED` |
| 429 por dia | `QUOTA_EXHAUSTED` |
| 400 por excesso de tokens de entrada / `MAX_TOKENS` na saída | `TOKEN_LIMIT` / `TRUNCATED` |
| Timeout / transporte | `TIMEOUT` / `CONNECTION_FAILED` |
| Vídeo ausente, formato, tamanho, duração | `VIDEO_NOT_FOUND`, `VIDEO_FORMAT`, `VIDEO_TOO_LARGE`, `VIDEO_TOO_LONG` |
| `GEMINI_VIDEO_UPLOAD_AUTHORIZED` diferente de `true` | `UPLOAD_NOT_AUTHORIZED` |
| Exceção em `files.upload` | `UPLOAD_FAILED` |
| `state == FAILED` / tempo limite | `FILE_PROCESSING_FAILED` / `FILE_PROCESSING_TIMEOUT` |
| Exceção em `files.delete` | `FILE_DELETE_FAILED` (não interrompe; vira achado) |
| Resposta sem texto | `EMPTY_RESPONSE` |
| `prompt_feedback.block_reason` ou `finish_reason` em {`SAFETY`, `PROHIBITED_CONTENT`, `BLOCKLIST`, `SPII`, `RECITATION`} | `BLOCKED` |
| Recusa do schema | `SCHEMA_UNSUPPORTED` |
| JSON ilegível / regras de tempo | `INVALID_JSON` / `TIMESTAMPS_INCONSISTENT` |

As mensagens são em pt-BR e acionáveis. A chave nunca aparece: as exceções do SDK são convertidas usando só `code`, `status` e `message`.

---

## R7. Validação da narração (FR-019)

**Decision**: importar `validate`, `extract_json`, `enrich_segments`, `parse_timestamp`, `fmt_mmss` e `words` de `tests.openrouter.narration` (Clarificação 3) e **acrescentar** duas regras em `tests/gemini/checks.py`:

| Regra nova | Critério | Tipo |
|---|---|---|
| `not_truncated` | `finish_reason == STOP` (`MAX_TOKENS` → reprovado) | bloqueante |
| `no_excess_repetition` | (a) nenhum par de segmentos com textos iguais depois de normalizar; (b) nenhum trigrama de palavras com 4 letras ou mais repetido em mais de 2 segmentos; (c) proporção de palavras distintas ≥ 0,45 | bloqueante (a); aviso (b, c) |

**Ritmo de fala**: a regra `speech_rate` da 004 reprova acima de 3,5 palavras/s e avisa abaixo de 1,0. A referência do prompt (120 a 150 palavras/min = 2,0 a 2,5 palavras/s) vira um **aviso extra** `speech_rate_target` quando o segmento sai da faixa de 1,6 a 3,0 palavras/s. Assim a regra bloqueante comum às duas POCs não muda.

---

## R8. Isolamento, configuração e reaproveitamento

**Decision**:
- **Pasta**: `backend/tests/gemini/`, com `prompt.txt` e `README.md` como sugerido.
- **Marcador pytest novo**: `gemini`. O `addopts` passa a `-m "not ai_local and not openrouter and not gemini"`.
- **Configuração**: `GeminiSettings(BaseSettings)` própria, que lê `backend/.env` com `extra="ignore"` e guarda a chave como `SecretStr`. A `app.core.config.Settings` não é alterada.
- **Reaproveitado da 004 por importação, sem alterá-la**: `narration.*` (validação), `media.inspect_video` (aceita qualquer objeto com `OPENROUTER_VIDEO_PATH`, `FFPROBE_BIN` e `OPENROUTER_MAX_VIDEO_SECONDS`; a 005 passa um adaptador simples), `report.say`, `report.fmt`, `report.assert_no_secret`, `report.evaluate_human`, `report.human_template` e `report.CRITERIA`/`CRITERIA_LABELS`.
- **Não** é reaproveitado o `report.write_json` da 004, porque ele grava em `openrouter/results`. A 005 tem um `write_json` próprio de 5 linhas que chama `assert_no_secret`.
- **Comparação com a 004** (US3): o relatório **lê** `tests/openrouter/results/connection.json` e `narracao.json`, se existirem, só para leitura.
- **Arquivos versionados alterados fora da pasta da POC**: `backend/pytest.ini` (marcador), `backend/requirements-dev.txt` (SDK), `backend/.env.example` (nomes das variáveis) e `.gitignore` (`backend/tests/gemini/results/`). O `backend/.env` não é versionado e recebe as variáveis no fim.
