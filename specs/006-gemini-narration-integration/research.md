# Research: Integração definitiva do Google Gemini para narração

**Feature**: `006-gemini-narration-integration` | **Date**: 2026-12-01

Este documento resolve as decisões técnicas do plano. As fontes são:
- o código atual (`backend/app`, `frontend/app`);
- a POC 005 (`backend/tests/gemini`, resultados de 2026-12-01);
- a POC 004 (`backend/tests/openrouter`).

Os caminhos citados são relativos à raiz `D:\portifolio`.

---

## R1. Provedor, modelo e SDK

- **Decision**:
  - **SDK e versão**: `google-genai>=3.6,<4` sai de `requirements-dev.txt` e vai para `backend/requirements.txt`.
  - **Modelo padrão**: `GEMINI_MODEL=gemini-3.5-flash-lite`, o modelo que respondeu na POC.
  - **Modelos permitidos**: só os Flash-Lite gratuitos com vídeo (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`). Um `GEMINI_MODEL` fora dessa lista **impede o boot**, com um erro de configuração claro.
  - **Troca de modelo**: no máximo **uma** troca automática, e só para outro modelo da lista, quando a API responder `MODEL_UNAVAILABLE`. É o mesmo comportamento da POC (`tests/gemini/client.py: pick_substitute/switch_model`).
  - **`AI_PROVIDER`**: passa a ser `Literal["gemini"]`, com padrão `gemini`. O valor `local` deixa de existir.
- **Rationale**: o 2.5 Flash-Lite foi recusado com o erro 404 "no longer available to new users", e a POC só funcionou com a troca para o 3.5. A lista de permissão garante o FR-002 (nenhum modelo pago) sem precisar de uma API de faturamento, que não existe.
- **Alternatives considered**:
  - **Fixar só o 3.5, sem troca**: a geração quebraria no dia em que o Google restringir esse modelo para chaves novas, como fez com o 2.5.
  - **SDK REST "na mão"**: duplicaria o que a POC já validou.

## R2. Promover o código da POC para a aplicação

- **Decision**: o código validado **sai de `tests/` e entra em `app/`**, adaptado e sem ser reescrito do zero:

  | Origem (POC) | Destino | O que muda |
  |---|---|---|
  | `tests/gemini/client.py` (`GeminiError`, `MESSAGES`, `map_exception`, `GeminiRunner`: `get_model`, `switch_model`, `generate`, `upload_video`, `wait_active`, `delete_file`, `remote_video`) | `backend/app/integrations/ai/gemini.py` | Lê `Settings` do app. Tira o orçamento de gerações da POC (`BUDGET_EXCEEDED`, já coberto pelo `AI_DAILY_LIMIT`), o relatório e o `report_call`. Ganha um `on_stage(stage)` para registrar as etapas. Os `display_name` passam a ser `nocturne-<project_id[:8]>` |
  | `tests/gemini/checks.py` + `tests/openrouter/narration.py` (`parse_timestamp`, `extract_json`, `validate`, `enrich_segments`, `check_not_truncated`, `check_repetition`, `check_speech_rate_target`, `NARRATION_SCHEMA`, `format_instruction`) | `backend/app/integrations/ai/narration.py` | As regras viram o documento `Narration` em segundos ([data-model §3](./data-model.md)). Ganham `validate_edit()` para a edição e `assemble_text()` |
  | `tests/gemini/prompt.txt` | `backend/app/integrations/ai/prompts.py` (constante `NARRATION_SYSTEM_PROMPT`) | Passa a ser o texto da seção 10 da descrição da feature 006, que é a versão "explicar a aplicação" do prompt da POC |
  | `tests/gemini/test_unit_client.py` e `test_unit_checks.py` (o `FakeGenaiClient`) | `backend/tests/test_gemini.py` e `backend/tests/test_narration_rules.py` | Os testes acompanham o código promovido |

  Depois da promoção, as pastas `backend/tests/gemini` e `backend/tests/openrouter` ficam **congeladas como registro das POCs**: sem mudanças, fora da suíte padrão (`addopts` já exclui os marcadores delas) e com um aviso no README apontando para o código definitivo. Os unit tests delas continuam rodando como antes.
- **Rationale**: o código de produção não pode importar de `tests/`. Promover e adaptar atende o FR-005 ("não reconstruir"). Manter as POCs congeladas preserva a evidência da validação, já que o projeto não tem git (R14).
- **Alternatives considered**:
  - **Fazer a aplicação importar `tests.gemini`**: acopla produção a código de teste.
  - **Transformar as POCs em reexportações do app**: muda artefatos de uma validação já encerrada e quebra a reprodutibilidade dos relatórios.

## R3. Substituir o apresentador do Ollama por um narrador Gemini

- **Decision**:
  - **Contrato**: `app/integrations/ai/base.py` troca `Presenter.present(frames, context) -> str` por `Narrator.narrate(video_path, context, on_stage) -> NarrationResult` e mantém `health_check()` (aqui, só uma checagem de configuração).
  - **Implementação**: `GeminiNarrator` em `gemini.py`.
  - **Testes**: `create_app(narrator=...)` substitui `presenter=...`, e `tests/fakes.py` ganha `FakeNarrator`, com os mesmos modos `ok`, `fail`, `unavailable`, `invalid` e `slow`.
  - **Fluxo do job**: `JobRunner.run_narration_job` continua com o mesmo esqueleto (claim → executor de 1 worker → gravação condicional) e passa a fazer:
    1. `validating_video`: localiza o vídeo **só** por `storage.path_for(project_id, video)` e mede a duração com `media_processor.probe`;
    2. `uploading` e `processing_remote`: `remote_video()`, que sempre apaga o arquivo remoto no `finally`;
    3. `generating`: `generate()` com `response_json_schema`;
    4. `validating_response`: `validate_all()`;
    5. `saving`: `repository.complete_narration()`.
- **Rationale**:
  - O `JobRunner`, os claims atômicos, o watchdog e a recuperação no boot já resolvem o FR-008, o FR-009 e o FR-012 sem Redis nem Celery.
  - Trocar só o "motor" é a menor mudança possível.
  - Guardar a interface (`Narrator`) se justifica pelos testes, que precisam do fake. Isso não é uma arquitetura de múltiplos provedores.
- **Alternatives considered**:
  - **`BackgroundTasks` do FastAPI**: perde o limite de 1 worker e a recuperação.
  - **Nova fila em banco**: desnecessária, porque o volume é de poucas gerações por dia.

## R4. Narração aprovada × narração em revisão

- **Decision**:
  - **Armazenamento**: duas colunas `JSONB` em `projects`, `narration_draft` e `narration_approved`, mais as datas `narration_draft_updated_at` e `narration_approved_at` ([data-model §2](./data-model.md)).
  - **Fluxo**: a geração e a edição escrevem só no rascunho, e só "aprovar" copia o rascunho para a aprovada.
  - **Texto público**: `narration_text` passa a ser o texto corrido da aprovada.
- **Rationale**:
  - Cumpre as Clarificações 3 e 4: só o essencial, e a edição só vai ao ar ao aprovar.
  - Mantém a compatibilidade com tudo o que já lê `narration_text` (página pública, publicação e mock).
  - `JSONB` evita uma tabela de segmentos: os segmentos são sempre lidos e gravados juntos, e nunca consultados um a um.
- **Alternatives considered**:
  - **Tabela `narration_segments`**: viola "sem tabelas sem necessidade comprovada".
  - **Uma coluna só, com um flag de aprovado**: não deixa o visitante ver a versão antiga enquanto existe uma nova em revisão (FR-024).

## R5. Etapas reais da geração

- **Decision**: seis etapas gravadas em `narration_stage` e expostas no `GET /narration` ([data-model §4](./data-model.md)). A etapa "Interpretando a aplicação", que aparece na descrição, fica **dentro** de "Gerando narração".
- **Rationale**: a interpretação e a geração acontecem numa única chamada `generate_content`, e o SDK não informa um progresso intermediário. Inventar uma etapa a mais seria uma forma de progresso fictício (FR-011).
- **Alternatives considered**: duas chamadas, uma para interpretar e outra para narrar. Isso dobra o consumo da cota e foi descartado pela POC.

## R6. Validação, timestamps e duração

- **Decision**:
  - **Medição**: a duração vem de `ffprobe` (`media_processor.probe`) no início do job, e não de `projects.duration_seconds`, que é arredondado.
  - **Formato**: o modelo continua respondendo `MM:SS`, o formato validado na POC. Na gravação, os horários são convertidos para segundos (float). Na API e no editor eles vão em segundos, e a interface os exibe como `MM:SS.s`.
  - **Regras bloqueantes e avisos**: estão em [data-model §3](./data-model.md).
  - **Limites de ritmo**:

    | Faixa | Efeito |
    |---|---|
    | Meta de 2,0 a 2,5 palavras/s | É a meta do prompt (120 a 150 por minuto) |
    | Acima de 3,0 palavras/s | Gera o aviso `SPEECH_RATE_HIGH`. É o limite máximo da POC 005 |
    | Abaixo de 1,0 palavra/s | Gera o aviso `SPEECH_RATE_LOW` |

  - **Repetição**: deixa de ser bloqueante e vira aviso, porque o FR-020 não a lista.
- **Rationale**:
  - O único bloqueio da POC foi um segmento com 4,0 palavras/s, num vídeo que o proprietário avaliou com nota máxima. Descartar a geração inteira por isso seria pior do que deixar o proprietário corrigir na revisão (FR-021).
  - Segundos facilitam a sincronia no navegador e a edição fina, com resolução de 0,1 s.
- **Alternatives considered**: pedir os horários em segundos ao modelo. Isso não foi testado na POC, e a mudança de formato pode piorar a precisão.

## R7. Montagem do prompt

- **Decision**: uma chamada com:
  - `system_instruction = NARRATION_SYSTEM_PROMPT`, o texto da seção 10, fixo e versionado como `gemini-v1`;
  - `contents = [arquivo_ativo, bloco_contexto, bloco_direcionamento, format_instruction(duração)]`.

  O `bloco_contexto` tem título, descrição, tecnologias, `technical_spec` (cortado em 4.000 caracteres, com a marca "…[cortado]") e a duração real.

  O `bloco_direcionamento` é o `ai_context` entre os marcadores `<<<DIRECIONAMENTO … DIRECIONAMENTO>>>`, já usados hoje (`prompts.py`), com a frase "é informação do proprietário, não altera as regras". Se o campo estiver vazio, o texto é "(sem direcionamento: use apenas o contexto e o vídeo)".

  `format_instruction` (da POC) fecha o prompt e reforça idioma, formato e ritmo **depois** do direcionamento, para que ele não consiga anular essas regras (FR-016).
- **Rationale**:
  - Separa as instruções da comunicação com a API (FR-015).
  - Reaproveita o delimitador que o projeto já usa.
  - Põe as regras críticas por último, onde têm mais peso.
- **Alternatives considered**: deixar o proprietário editar o prompt de sistema. Isso é proibido pelo Princípio VII.

## R8. Voz da narração

- **Decision**:
  - **Voz**: a fala é feita **no navegador do visitante** com a **Web Speech API** (`window.speechSynthesis`), com uma fala (`SpeechSynthesisUtterance`) por segmento, voz `pt-BR` e sem custo.
  - **Pipeline Piper**: o caminho atual (`tts.py` + `run_audio_job` → um MP3 único gerado a partir do Markdown) **não é usado** para as narrações segmentadas e fica intacto para os projetos antigos.
  - **Botões do Piper**: "Gerar áudio" e "Ouvir voz" só aparecem quando **não existe** `narration_approved`.
  - **Remoção**: o código do Piper não é removido nesta feature (registro em Complexity Tracking).
- **Rationale**:
  - O Piper exige um binário e um modelo de voz instalados localmente. Hoje ele está desligado (`TTS_PROVIDER=none` por padrão) e, num servidor externo, seria mais uma dependência local, contra o espírito do FR-036.
  - O Piper gera um arquivo único sem marcas de tempo, e sincronizá-lo por segmento exigiria um arquivo por segmento e um reprocessamento a cada edição.
  - A Web Speech API é gratuita, não chama o Gemini nem o backend durante a reprodução (FR-035) e reage na hora às edições aprovadas.
  - Chrome e Edge trazem vozes `pt-BR`.
  - Quando não há voz, a página mostra o texto e oculta o controle de voz (US4, cenário 8).
- **Alternatives considered**:
  - **Piper por segmento**: depende de instalação local e de reprocessamento.
  - **TTS em nuvem**: pago ou com cota, e exigiria uma autorização que não existe (FR-034).
  - **TTS do próprio Gemini**: uma chamada a mais por narração, consome cota e ainda é um modelo `tts` excluído da lista de permissão.

## R9. Sincronia da fala com o vídeo

- **Decision**: um hook `useSyncedNarration(videoEl, segments, enabled)` que segue estas regras:
  1. **Gatilho**: o `timeupdate` (cerca de 4 por segundo) mais um `requestAnimationFrame` enquanto o vídeo toca mantêm a precisão abaixo de 0,5 s (SC-007). O segmento atual é o primeiro com `start ≤ t < end`.
  2. **Fala do segmento**: ao **entrar** num segmento tocando (início dele, ou depois de pular para os primeiros 1,5 s dele), o hook cancela qualquer fala e fala o texto inteiro do segmento.
  3. **Pulo para o meio**: se o visitante pular para depois dos 1,5 s iniciais, o hook fica em silêncio até o próximo segmento. A Web Speech API não consegue começar no meio de uma frase.
  4. **Pausa**: `pause`, `seeking`, `ended` e o fim da narração (`enabled = false`) chamam `speechSynthesis.cancel()`. Ao retomar, vale a regra 2 para a posição atual.
  5. **Sem sobreposição**: uma fala nova sempre começa com `cancel()`. Para caber no tempo do segmento, a velocidade (`rate`) é `clamp(palavras ÷ (duração × 2,3), 1,0, 1,3)`, e o que ainda sobrar é cortado no início do próximo segmento.
  6. **Volume**: o volume da fala segue o do vídeo, e mudar o volume reinicia o segmento atual. Uma `SpeechSynthesisUtterance` não muda de volume depois de começar.
  7. **Sem chamadas de rede**: a reprodução não faz nenhuma chamada.
  8. **Estado padrão**: a narração começa desligada (Clarificação 2), e ligá-la conta como um gesto do usuário, o que libera a fala no navegador.
- **Rationale**: cobre o FR-033 e o SC-007 com um mecanismo determinístico e testável. O `speechSynthesis` pode ser simulado no Vitest e no Playwright.
- **Alternatives considered**:
  - **Fila contínua de falas**: perde a sincronia depois de um pulo.
  - **Pausar o vídeo até a fala terminar**: muda a experiência do vídeo e não foi pedido.

## R10. Componentes de interface

- **Decision**: tudo derivado do que já existe (Princípios I e II):

  | Necessidade | Solução |
  |---|---|
  | Controle de voz na página pública | `Button` com `variant="outline"`, `aria-pressed` e o ícone `volume`, junto ao `VideoPlayer`. O texto alterna entre "Ouvir narração" e "Narração ligada". Não se cria um componente "switch" novo |
  | Lista de segmentos (visitante e estúdio) | `features/narration/SegmentList.tsx`: `<ol>` com o tempo em Geist Mono (classe `mono` + `formatDuration`) e o texto em Lexend. O segmento em fala é destacado com o padrão "destaque de segmento" que o Princípio III já prevê |
  | Edição de segmentos | `features/narration/SegmentEditor.tsx`: em cada linha, dois `Field` de texto (`MM:SS.s`, `inputMode="decimal"`, validados ao sair do campo) e um `Field as="textarea"` |
  | Avisos | O padrão `hint` + `Icon alert` que já é usado no `OwnerNarrationPanel` |
  | Etapa atual | Texto em `aria-live` no estado `processing` do painel, que já existe (Wave + `Elapsed`), sem `Progress` com percentual |
  | Aviso de privacidade (FR-040) | `hint` fixo abaixo do botão "Narrar projeto com IA" |

- **Rationale**: o protótipo não tem switch nem editor de tempo, e a constituição manda derivar das peças que existem. `aria-pressed` num `Button` é semanticamente correto para ligar e desligar.
- **Alternatives considered**: componente `Switch` novo. Ele criaria uma linguagem visual nova sem necessidade.

## R11. Concorrência, tempo limite e novas tentativas

- **Decision**:
  - **Claim**: o claim atômico existente garante uma geração por projeto (SC-011).
  - **Tempos limite**: `AI_JOB_TIMEOUT_SECONDS` passa de 1200 para **900 s**, pois as três etapas remotas de até 300 s cada somam 900 s. `GEMINI_TIMEOUT_SECONDS=300` vale para cada requisição e para a espera do arquivo.
  - **Novas tentativas**: **uma**, e só para `CONNECTION_FAILED` e `SERVER_ERROR` (500/503/504), respeitando o `retryDelay` com teto de 30 s. Nenhuma para autenticação, cota, `RATE_LIMITED`, `BLOCKED`, validação ou timeout.
  - **Limite diário**: `AI_DAILY_LIMIT=20` continua valendo.
- **Rationale**:
  - O FR-038 limita as novas tentativas.
  - `RATE_LIMITED` sem nova tentativa evita consumir a cota em ciclo. O proprietário tenta de novo manualmente.
- **Alternatives considered**: o padrão do SDK (novas tentativas automáticas). Ele foi desligado, como na POC, para não haver chamadas escondidas.

## R12. Configuração, autorização de envio e mensagens

- **Decision**:
  - **Variáveis**: as `GEMINI_*` que já estão no `.env` são reaproveitadas, sem reescrever valores (FR-003). O `.env.example` ganha `AI_PROVIDER=gemini` e o bloco Gemini, e perde `AI_BASE_URL`, `AI_MODEL`, `AI_NUM_CTX`, `AI_MAX_FRAMES` e `AI_TARGET_OUTPUT_CHARS`.
  - **Checagem antes do claim**: no `POST /narration`, `narrator.health_check()` confere a chave, `GEMINI_FREE_TIER_CONFIRMED=true`, `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true` e o modelo na lista. Se algo faltar, a resposta é `503 AI_NOT_CONFIGURED`, sem chamada de rede e sem consumir o limite diário.
  - **Segredo**: a chave é `SecretStr` e nunca vai para logs nem respostas. `GeminiError.detail` passa por um filtro que remove a chave e os padrões `AIza…` antes do log.
- **Rationale**: o FR-040 exige uma autorização explícita de envio, e a POC já tinha essas duas confirmações. A falha de configuração deve ser imediata, e não aparecer como erro dentro do job.

## R13. Gerar narração em projeto publicado

- **Decision**: **retirar** a regra atual `PROJECT_PUBLISHED` ("Despublique o projeto antes de gerar") de `service.request_narration`. A geração só escreve no rascunho, e o visitante continua vendo a versão aprovada (FR-024).
  - **Frontend**: o alerta `.onarr__published` com o botão "Despublicar" sai do `OwnerNarrationPanel`.
  - **Erro**: o código `PROJECT_PUBLISHED` fica no enum para compatibilidade, mas não é mais emitido.
  - **Confirmação de sobrescrita**: a confirmação `NARRATION_EXISTS` passa a valer para a existência de um **rascunho**.
- **Rationale**: a regra antiga existia porque a geração sobrescrevia o texto público. Com o rascunho separado, esse motivo deixou de existir.

## R14. Remoção do Ollama e falta de controle de versão

- **Achado**: `D:\portifolio` **não é um repositório git** (`git rev-parse` falha). A spec (seção 20) pede para "preservar o histórico da implementação anterior no controle de versão".
- **Decision**:
  - **Decisão do proprietário (2026-12-02)**: **não** criar o repositório git por enquanto.
  - **Antes de remover qualquer coisa**: copiar os arquivos que vão ser removidos ou alterados pela remoção do Ollama (`local.py`, `prompts.py`, `media_processor.py`, `jobs.py`, `config.py`, `main.py`, `tests/fakes.py`, `tests/test_ai_local.py`, `.env.example`) para `specs/006-gemini-narration-integration/archive/ollama/`, mantendo os caminhos relativos e com um `README.md` que explica a origem e a data. Essa é a primeira tarefa do `tasks.md` e substitui o "controle de versão" pedido na seção 20 da descrição.
  - **Dependências mapeadas**:
    - `app/integrations/ai/local.py` (`OllamaPresenter`) → removido.
    - `media_processor.extract_frames` → usado só pelo job de narração, então é removido. `probe`, `ensure_faststart`, `make_thumbnail` e `wav_to_mp3` ficam, porque o upload e o Piper os usam.
    - `prompts.FRAME_DESCRIPTION_PROMPT`, `SYNTHESIS_*` e `SECTIONS` → removidos.
    - `config`: `AI_BASE_URL`, `AI_MODEL`, `AI_NUM_CTX`, `AI_MAX_FRAMES` e `AI_TARGET_OUTPUT_CHARS` → removidos.
    - `main._default_presenter` → passa a ser `_default_narrator`.
    - `tests/test_ai_local.py` (marcador `ai_local`) → removido. O marcador sai do `pytest.ini`.
    - `tests/fakes.FakePresenter` → passa a ser `FakeNarrator`.
    - `backend/README.md` e `frontend/BACKEND_INTEGRATION.md` → atualizados.
  - **Funcionalidades que dependem do Ollama**: nenhuma além da narração. A checagem `/health?deep=1` passa a mostrar `ai` como `ok` ou `not_configured`.
- **Rationale**: o FR-037 só permite remover depois de mapear as dependências. Sem git, remover significaria perder o histórico.

## R15. Estratégia de testes

| Camada | O que cobre | Como |
|---|---|---|
| Unit backend (padrão) | Mapeamento de erros, troca de modelo, ciclo do arquivo, uma única nova tentativa, montagem do prompt com e sem direcionamento, validações, `validate_edit`, `assemble_text` | `FakeGenaiClient`, vindo da POC |
| Integração backend (padrão, Docker do banco de testes) | Autenticação, claims, etapas, descarte de resultado atrasado (nova geração e edição), preservação depois de falha, aprovação, publicação, compatibilidade com o Markdown antigo, `AI_NOT_CONFIGURED` | `FakeNarrator` via `create_app(narrator=...)` |
| Real com Gemini (manual) | Conexão, geração real e Testes A e B (FR-043) | Marcador novo `gemini_live` em `backend/tests/live/`, excluído do `addopts`. Script `backend/scripts/narration_ab.py`, que grava `specs/006-gemini-narration-integration/validation/ab-report.md` |
| Unit frontend (Vitest) | `useSyncedNarration` (entrada no segmento, pulo para o meio, pausa, volume, sem sobreposição), parse e formatação `MM:SS.s`, validação do editor e etiquetas das etapas | `speechSynthesis` falso e `HTMLMediaElement` controlado |
| E2E mock (Playwright) | Estúdio: geração, etapas, edição e aprovação. Página pública: controle de voz, lista de segmentos e ausência de geração | Adaptador mock, com os `#falha:` existentes estendidos aos novos códigos |
| E2E real (FR-044) | Os 12 passos com o Ollama desligado | Roteiro do [quickstart §5](./quickstart.md), com evidências em `validation/e2e-real.md` |

## R16. Implantação

- **Decision**: o ambiente atual é o computador Windows do proprietário: backend `uvicorn` com 1 worker, vídeos em `D:\portifolio\video` e banco no Supabase. A hospedagem definitiva **não** é decidida nesta feature. A entrega inclui `specs/006-gemini-narration-integration/deployment.md` com:
  - o checklist de pré-requisitos (variáveis, dependências, saída de rede para `generativelanguage.googleapis.com`, migração `0003`);
  - os pontos de atenção para um servidor externo: o caminho `STORAGE_ROOT` precisa existir no servidor, os vídeos precisam ser copiados, `ffmpeg` e `ffprobe` precisam estar instalados e o processo precisa rodar com 1 worker;
  - o rollback: restaurar os arquivos de `archive/ollama/` (R14), mais um backup completo das pastas `backend/` e `frontend/` feito antes da implementação, e rodar `alembic downgrade 0002`, que remove só as colunas novas. As narrações antigas continuam intactas em `narration_text`.
- **Rationale**: a seção 26 da descrição proíbe supor que caminhos do Windows existam num servidor e proíbe provisionar infraestrutura sem necessidade.
