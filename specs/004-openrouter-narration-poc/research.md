# Research: POC de narração de vídeo com modelo gratuito via OpenRouter

**Feature**: `004-openrouter-narration-poc` | **Date**: 2026-12-01

Fontes consultadas em 2026-12-01: o catálogo público `GET https://openrouter.ai/api/v1/models`, que não precisa de chave, e `GET /api/v1/models/google/gemma-4-26b-a4b-it:free/endpoints`. Também as páginas da documentação do OpenRouter: *Video Inputs* (`docs/guides/overview/multimodal/videos.md`) e *Free Variant* (`docs/guides/routing/model-variants/free.md`). E o código atual do backend: `app/integrations/ai/media_processor.py`, `app/core/config.py`, `tests/conftest.py` e `pytest.ini`.

---

## R1. Disponibilidade e modalidades do modelo

**Decision**: o modelo `google/gemma-4-26b-a4b-it:free` está disponível e é o único modelo usado (Clarificação 2).

**Achado (catálogo em 2026-12-01)**:

| Campo | Valor |
|---|---|
| `architecture.input_modalities` | `image`, `text`, `video` |
| `architecture.modality` | `text+image+video->text` |
| `pricing.prompt` / `pricing.completion` | `0` / `0` |
| `context_length` | 262 144 |
| `max_completion_tokens` | 32 768 |
| Provedor único do endpoint `:free` | Google AI Studio |
| `supported_parameters` | `reasoning`, `include_reasoning`, `max_tokens`, `temperature`, `top_p`, `seed`, `response_format`, `tools`, `tool_choice` |

**Rationale**: o catálogo informa que o modelo aceita vídeo, então a estratégia A é viável em tese. A POC repete essa consulta no início de cada execução (FR-005), porque modelos gratuitos podem sair do catálogo ou mudar.

**Alternatives considered**: `google/gemma-4-31b-it:free` também é gratuito e aceita vídeo, mas foi descartado pela Clarificação 2, que permite só um modelo.

---

## R2. Como enviar o vídeo (estratégia A)

**Decision**: usar a **Chat Completions API** (`POST {OPENROUTER_BASE_URL}/chat/completions`) com uma parte de conteúdo `video_url` que leva o MP4 como **data URL base64** (`data:video/mp4;base64,...`).

**Rationale**:
- A documentação diz que o vídeo pode ir pela Responses API (`input_video`) ou pela Chat Completions API (parte `video_url`).
- Para arquivos locais, o caminho indicado é a data URL base64. URL remota no Google AI Studio só aceita links do YouTube, e o vídeo é privado.
- A Chat Completions API devolve `usage` (tokens e custo) e `model` (o modelo usado de fato), e é o mesmo formato da conectividade e da estratégia B. Assim um único cliente atende as três chamadas.
- Formatos aceitos: `video/mp4`, `video/mpeg`, `video/mov`, `video/webm`. O vídeo de referência é MP4 H.264, cerca de 6 MB (cerca de 8 MB em base64).

**Limites**: o OpenRouter não publica limite de tamanho por modelo. A POC usa limites próprios e configuráveis, verificados **antes** do envio: **20 MB** de arquivo e **120 s** de duração. A spec prefere vídeos de 30 a 60 s, e 20 MB fica dentro do limite de dados embutidos da API Gemini. Se a API recusar o vídeo, o erro é registrado como achado da estratégia A e a execução passa para a estratégia B (ver R6).

**Alternatives considered**: Responses API com `input_video`, que funciona mas exigiria um segundo formato de requisição e de resposta. Hospedar o vídeo numa URL pública, que foi descartado porque o vídeo é privado e o provedor não aceita esse tipo de link.

---

## R3. Garantir que só o modelo gratuito seja usado

**Decision**: enviar **apenas** o campo `model` com o identificador `:free`. Nunca enviar `models` (lista de fallback) nem usar `openrouter/free` ou `openrouter/auto`. Depois de cada resposta, conferir `response.model`. Se ele for diferente do modelo pedido, ou se `usage.cost` for maior que 0, a chamada é marcada como **falha crítica** e a execução para.

**Rationale**: a documentação avisa que *"Fallbacks to paid models are billed"* quando se usa `models`. Com um único `model` não há fallback entre modelos. A conferência depois da resposta cumpre a SC-002 mesmo se o roteamento do provedor mudar.

**Alternatives considered**: `provider.allow_fallbacks=false`. Não é necessário, porque o `:free` tem um único provedor, e acrescentaria um parâmetro sem ganho.

---

## R4. Validar a chave sem gastar cota

**Decision**: antes de qualquer geração, chamar `GET {OPENROUTER_BASE_URL}/key`, que traz os dados da chave e não é uma inferência. Com HTTP 401 a chave é inválida. Se der certo, registrar `is_free_tier`, `limit`, `usage` e os limites de requisição que a API informar, **sem** registrar o campo `label` nem nenhum valor da chave. Depois, `GET /models/{model}/endpoints` confirma disponibilidade, gratuidade (`pricing` igual a 0) e modalidades.

**Rationale**: separa "chave inválida" de "modelo indisponível" (FR-021) sem consumir as requisições de geração, que são limitadas na cota gratuita. Essas chamadas de metadados **não** entram no orçamento de 5 requisições de geração (SC-006). Mesmo assim aparecem no relatório como "requisições de metadados".

**Alternatives considered**: descobrir a chave inválida pela própria chamada de texto. Gastaria uma geração e misturaria a causa do erro.

---

## R5. Limites da cota gratuita e retentativas

**Decision**:
- No máximo **5 requisições de geração** por ciclo completo: 1 de texto, 1 da estratégia A, 1 da estratégia B (se necessária) e no máximo 1 retentativa em todo o ciclo, configurável por `OPENROUTER_MAX_RETRIES` com padrão `1`.
- Só repetir em **timeout, falha de conexão, HTTP 5xx ou 429 com `Retry-After` ≤ 30 s**, esperando o tempo indicado (ou 5 s, se não houver).
- **Nunca** repetir em 400, 401, 402, 403, 404, nem em 429 sem `Retry-After` ou com `Retry-After` maior que 30 s.
- Tempo limite por chamada de geração: **180 s**, configurável por `OPENROUTER_TIMEOUT_SECONDS`.

**Rationale**: a documentação do `:free` diz que modelos gratuitos *"may have different rate limits or availability"*, e os números exatos não estão publicados. Os limites reais vêm do `GET /key` e dos cabeçalhos da resposta, e vão para o relatório. A política acima cumpre a FR-022 e a SC-006.

**Mapeamento de erros (FR-021)**:

| Situação | Código interno | Mensagem |
|---|---|---|
| `OPENROUTER_API_KEY` vazia | `KEY_MISSING` | Chave do OpenRouter não configurada em backend/.env |
| 401 em `/key` ou na geração | `KEY_INVALID` | Chave do OpenRouter inválida ou revogada |
| Modelo ausente do catálogo, endpoint com `status` diferente de 0, 404 | `MODEL_UNAVAILABLE` | Modelo indisponível no OpenRouter |
| `pricing` maior que 0, `response.model` diferente do pedido ou `cost` maior que 0 | `MODEL_NOT_FREE` | O modelo não é mais gratuito ou a resposta veio de outro modelo |
| Modelo sem `video` nem `image` nas modalidades | `MODEL_NO_VISUAL_INPUT` | O modelo não aceita entrada visual |
| 402 | `CREDITS_REQUIRED` | O OpenRouter exigiu créditos; a POC não usa modelo pago |
| 429 | `RATE_LIMITED` | Limite de requisições da cota gratuita atingido |
| `httpx.TimeoutException` | `TIMEOUT` | Tempo limite excedido |
| `httpx.ConnectError` e similares | `CONNECTION_FAILED` | Falha de conexão com o OpenRouter |
| Arquivo ausente | `VIDEO_NOT_FOUND` | Vídeo não encontrado (mostra o caminho esperado) |
| Não é MP4 nem H.264 | `VIDEO_FORMAT` | Formato incompatível |
| Tamanho acima do limite | `VIDEO_TOO_LARGE` | Vídeo maior que o limite configurado |
| Duração acima do limite | `VIDEO_TOO_LONG` | Vídeo mais longo que o limite configurado |
| Falha do FFmpeg ao extrair frames | `FRAMES_FAILED` | Falha na extração de frames |
| `choices[0].message.content` vazio | `EMPTY_RESPONSE` | Resposta vazia do modelo |
| JSON ilegível | `INVALID_JSON` | A resposta não contém JSON válido |
| Falha nas regras de tempo | `TIMESTAMPS_INCONSISTENT` | Timestamps inconsistentes (lista as regras que falharam) |
| 400 com o vídeo | `VIDEO_REJECTED` | O provedor recusou o vídeo; segue para a estratégia B |

---

## R6. Ordem das estratégias A e B

**Decision**: tentar a estratégia A (vídeo direto) quando o catálogo listar `video`. Passar para a estratégia B (frames) **somente** se a estratégia A terminar em `VIDEO_REJECTED`, `VIDEO_TOO_LARGE`, `VIDEO_TOO_LONG` ou se o modelo não listar `video` (mas listar `image`). Se a estratégia A responder (mesmo com JSON inválido), **não** rodar a estratégia B automaticamente. Para forçar uma estratégia na reexecução, usar `OPENROUTER_STRATEGY=auto|video|frames`, com padrão `auto`.

**Rationale**: a FR-009 manda priorizar a estratégia A. Rodar as duas em toda execução gastaria cota sem necessidade. Um JSON inválido é resultado da avaliação, não motivo para tentar de novo. Poder forçar a estratégia B permite comparar as duas em outra execução, se você decidir.

---

## R7. Extração e seleção de frames (estratégia B)

**Decision**: usar o FFmpeg local, já usado pelo backend e instalado (versão 9.0.2), por chamadas `subprocess` com lista de argumentos. **Não** alterar `app/integrations/ai/media_processor.py`.

1. **Metadados**: reutilizar `media_processor.probe(path, ffprobe, max_duration)`. Ele já valida MP4/H.264 e devolve duração e resolução. A presença de áudio e o tamanho vêm de uma chamada `ffprobe` própria e de `stat`.
2. **Candidatos**: instantes `t = 1, 3, 5, …` (centro de cada janela de 2 s). Se passarem de `OPENROUTER_MAX_FRAMES` (padrão 20), são redistribuídos de forma uniforme em 20 pontos. Para o vídeo de 41,6 s, isso dá 21 candidatos redistribuídos em 20.
3. **Imagem enviada**: JPEG com no máximo 768 px no lado maior e `-q:v 3`, o mesmo padrão do `extract_frames` atual.
4. **Descarte de frames quase iguais**: para cada candidato, o FFmpeg também gera uma miniatura de 32×32 em tons de cinza (`-f rawvideo -pix_fmt gray`). O candidato é descartado quando a diferença média absoluta dele para o **último frame mantido** fica abaixo de `OPENROUTER_FRAME_DIFF_THRESHOLD` (padrão **4,0** numa escala de 0 a 255). O primeiro frame é sempre mantido.
5. **Envio**: cada frame vai como `image_url` (data URL `image/jpeg`), precedido de uma parte de texto `Frame N — t=MM:SS`, em ordem cronológica, numa única requisição.

**Rationale**: não exige dependência nova (sem Pillow nem OpenCV) e cumpre a FR-010 e a Clarificação 3. O `extract_frames` atual não serve como está, porque usa no máximo `duration/20` frames (6 para este vídeo) e não descarta repetições. Alterá-lo mudaria o fluxo do Ollama, o que a FR-024 proíbe.

**Alternatives considered**: o filtro `mpdecimate` do FFmpeg, que tem limiares pouco intuitivos e dificulta associar cada frame ao seu timestamp. Detecção de cena (`select='gt(scene,0.3)'`), que dá um número imprevisível de frames (é a opção D, rejeitada na Clarificação 3).

---

## R8. Pedir e extrair o JSON

**Decision**:
- Enviar `response_format: {"type": "json_object"}`, que o endpoint aceita, `temperature: 0.2` e `max_tokens: 4096`.
- Mandar o prompt de narração como mensagem `user`, com o texto vindo do arquivo `tests/openrouter/prompts/narration.md` (FR-013). Em seguida, uma instrução fixa e curta com o **formato exato** do JSON e a duração real do vídeo em segundos, para que o modelo tenha o limite dos timestamps.
- Extração determinística, tentada uma única vez: (1) `json.loads` do conteúdo inteiro; (2) se falhar, retirar um bloco ```` ```json … ``` ```` ; (3) se falhar, pegar do primeiro `{` ao último `}`. Se as três falharem, o erro é `INVALID_JSON`.
- Se a resposta trouxer `reasoning`, ele é salvo na resposta bruta mas **não** entra na narração.

**Rationale**: `json_object` aumenta a chance de vir um JSON válido sem obrigar um formato que o provedor talvez não aceite. A extração em três passos cobre os formatos comuns de resposta sem "consertar" o conteúdo (FR-018).

**Alternatives considered**: `response_format: json_schema` com `strict`, que não tem garantia de suporte no provedor Google AI Studio para o Gemma. Pode ser testado numa próxima execução.

---

## R9. Validação automática da narração (FR-015)

**Decision**: todas as regras ficam em funções puras, testadas por unit tests **sem rede**:

| Regra | Critério | Tipo |
|---|---|---|
| `json_valid` | A extração (R8) teve sucesso | bloqueante |
| `required_fields` | `duration_seconds` (número), `language` (texto), `segments` (lista); cada segmento com `start`, `end` e `text` | bloqueante |
| `has_segments` | `len(segments) ≥ 1` | bloqueante |
| `timestamp_format` | `MM:SS`, `HH:MM:SS` ou número em segundos | bloqueante |
| `start_before_end` | `start < end` em cada segmento | bloqueante |
| `chronological` | `start[i] ≥ start[i-1]` | bloqueante |
| `no_overlap` | `start[i] ≥ end[i-1]` (encostar é permitido; lacunas geram aviso) | bloqueante |
| `within_duration` | `start ≥ 0` e `end ≤ duração real + 1 s` | bloqueante |
| `declared_duration` | `duration_seconds` difere da duração real em no máximo 2 s | aviso |
| `text_non_empty` | o texto aparado tem pelo menos 3 palavras | bloqueante |
| `language_pt_br` | `language` em {`pt-BR`, `pt_BR`, `pt`} **e** a proporção de palavras comuns em português no texto (`de`, `que`, `o`, `a`, `e`, `do`, `da`, `para`, `com`, `uma`, `em`, `é`…) é maior que a de palavras comuns em inglês | bloqueante |
| `speech_rate` | palavras ÷ duração do segmento ≤ 3,5 (falha); < 1,0 gera aviso de texto curto (referência de 2 a 3 palavras/s) | bloqueante acima de 3,5 |
| `coverage` | soma dos segmentos ≥ 70% da duração real | aviso |

O resultado é `passed`, `failed` (há pelo menos uma bloqueante reprovada) ou `not_run` (sem resposta). Os avisos aparecem no relatório e não reprovam.

---

## R10. Onde a POC fica e como roda

**Decision**:
- **Pasta**: `backend/tests/openrouter/`, como sugerido na spec, dentro de `testpaths = tests`.
- **Marcador pytest novo**: `openrouter`, registrado em `backend/pytest.ini`. O `addopts` passa a `-m "not ai_local and not openrouter"`. É a única mudança fora da pasta da POC, junto com o `.gitignore` e o `.env`. Segue o padrão já usado para `ai_local` (FR-023).
- Os unit tests das regras de validação e da seleção de frames (sem rede e sem chave) ficam **sem marcador**. Rodam na suíte padrão, protegem a lógica e não tocam no banco.
- **Configuração**: uma classe `PocSettings(BaseSettings)` **própria da POC**, que lê `backend/.env` com `extra="ignore"`. A classe `app.core.config.Settings` **não é alterada** (FR-024).
- **HTTP**: `httpx`, que já está em `requirements.txt`. **Nenhuma dependência nova.**
- **Banco**: o `tests/conftest.py` só abre conexão nos fixtures que usam `db_engine`. Os testes da POC não usam esses fixtures, então não tocam o banco (Clarificação 1).

**Rationale**: atende a estrutura sugerida pelo proprietário, reaproveita `httpx`, FFmpeg e `probe`, e deixa o caminho aberto para promover o cliente a `app/integrations/ai/openrouter.py` numa feature futura.

---

## R11. Segurança da chave (FR-002)

**Decision**:
- A chave só aparece no cabeçalho `Authorization` montado dentro do cliente. Os logs do `httpx` não são ativados.
- Os erros mostram só o status e a mensagem da API, nunca os cabeçalhos da requisição.
- Antes de gravar cada arquivo de resultado, uma função confere que a chave não está no conteúdo. Se estiver, o arquivo não é gravado e a execução termina com erro.
- O `PocSettings` guarda a chave como `SecretStr`, para que ela não apareça em `repr` nem em exceções.
- `backend/.env` já está no `.gitignore`. Também entram `backend/tests/openrouter/results/` e `backend/tests/openrouter/assets/` (FR-026).

---

## R12. Relatório e avaliação humana

**Decision**:
- `relatorio.md` é gerado pelo teste multimodal ao final, com todas as métricas da User Story 3. O que não estiver disponível aparece como "indisponível".
- A avaliação humana (Clarificação 4) é preenchida em `results/avaliacao_humana.json`. O teste cria esse arquivo como modelo, com notas `null`, se ele não existir.
- O comando `python -m tests.openrouter.report` regera o relatório **sem chamar a API**. Ele incorpora as notas, calcula a média, decide a aprovação (média ≥ 4 e nota 5 em ausência de invenções) e muda a seção "Recomendação final" de "pendente de avaliação humana" para a conclusão, com os critérios usados.

**Rationale**: separa a medição automática do julgamento humano e evita refazer a chamada à API só para atualizar o relatório.
