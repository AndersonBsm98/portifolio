# Research: Backend do Portfólio Nocturne (V1)

**Feature**: `001-portfolio-backend` | **Date**: 2026-11-27 | **Plan**: [plan.md](./plan.md)

Este documento resolve as incertezas técnicas do plano. Cada item segue o formato
**Decisão / Justificativa / Alternativas consideradas**. Os itens marcados como **SPIKE** dependem de
medição na máquina de desenvolvimento antes de serem considerados definitivos. O procedimento está
em [quickstart.md](./quickstart.md#5-spike-de-ia-local).

## 0. Levantamento do ambiente (2026-11-27)

| Item | Situação encontrada |
|------|---------------------|
| Repositório | `backend/`, `frontend/` e `video/` existem e estão vazios. Não há git nem `.gitignore` |
| Scripts SQL / migrações | **Nenhum encontrado**. A estrutura real do Supabase não foi verificada (sem credenciais e sem autorização para tocar no banco) |
| Python | 3.13.6 |
| FFmpeg / ffprobe | 9.0.2 (build *full* da gyan.dev, inclui `libwebp` e `libmp3lame`) |
| Ollama | 0.40.18 instalado, **nenhum modelo baixado** |
| Piper TTS | Não instalado |
| GPU | AMD Radeon RX 6600 (8 GB VRAM; o Windows reporta 4 GB por limite de 32 bits do WMI) |
| CPU / RAM | Intel Xeon E5-2640 v3, 8 núcleos / 16 GB |
| Docker | Presente (`D:\Docker`), útil só para o banco de testes |

## 1. Dependências Python: necessidade real

| Biblioteca | Decisão | Justificativa |
|------------|---------|---------------|
| FastAPI | **Manter** | Framework definido. Gera o OpenAPI e o Swagger automaticamente |
| Uvicorn | **Manter** | Servidor ASGI. Roda com **1 worker** (ver §6) |
| Pydantic | **Manter** (vem com o FastAPI) | Schemas de entrada e saída |
| Pydantic Settings | **Manter** | Lê o `.env` com tipos e validação. Evita parsing manual |
| SQLAlchemy 2.x | **Manter** (Core e ORM em modo síncrono) | Mapeia as 2 tabelas existentes sem recriá-las. Faz o *UPDATE … RETURNING* atômico usado no controle de jobs |
| Psycopg 3 (`psycopg[binary]`) | **Manter** | Driver PostgreSQL com suporte a Python 3.13 e SSL |
| Alembic | **Manter, com baseline** (ver §3) | As tabelas já foram criadas à mão. A V1 só adiciona colunas, e migrações versionadas evitam DDL solto |
| PyJWT | **Manter** | HS256 com validação de `exp`, `sub` e `iat` |
| argon2-cffi | **Manter** | Argon2id com `PasswordHasher` e `check_needs_rehash` |
| python-multipart | **Manter** | Obrigatório para `UploadFile` (upload de vídeo) e para o parsing de formulários no FastAPI |
| HTTPX | **Manter** | Cliente HTTP do Ollama e base do `TestClient` |
| Pytest | **Manter** (só em desenvolvimento) | Testes |
| `ffmpeg-python`, `moviepy` | **Rejeitar** | Chamar `ffmpeg` e `ffprobe` via `subprocess` com lista de argumentos é suficiente e não tem dependência extra |
| Pillow | **Rejeitar** | O próprio FFmpeg gera a capa WebP e redimensiona os frames |
| `slowapi` / rate limit externo | **Rejeitar** | Um contador em memória atende 1 processo e 1 proprietário |
| Biblioteca de Markdown/sanitização no backend | **Rejeitar na V1** | O backend devolve Markdown sem HTML bruto (§9). Quem renderiza é o frontend, com HTML desabilitado |
| `piper-tts` | **Condicional** | Só entra se o spike de TTS aprovar (§8). É chamado como processo separado |

## 2. Conexão com o Supabase PostgreSQL

- **Decisão**: conectar com um **role dedicado** `nocturne_api` (LOGIN, senha forte) pelo **Session
  Pooler** do Supabase (Supavisor, porta 5432, IPv4), com `sslmode=require`. O pool do SQLAlchemy fica
  pequeno (`pool_size=5`, `max_overflow=2`, `pool_pre_ping=True`).
- **Justificativa**: a conexão direta `db.<ref>.supabase.co` é só IPv6 nos planos sem o add-on de
  IPv4, e redes domésticas costumam não ter IPv6. O Session Pooler preserva os recursos de sessão
  necessários ao Alembic. Um role próprio evita usar `postgres` ou `service_role` na aplicação.
- **RLS**: RLS **habilitado** nas duas tabelas, **sem nenhuma policy** para `anon` e
  `authenticated` (acesso negado pela Data API/PostgREST) e com uma policy `FOR ALL TO nocturne_api
  USING (true) WITH CHECK (true)`. O schema `private` **não** deve estar na lista de *Exposed schemas*
  da Data API. Os comandos de referência estão em [data-model.md](./data-model.md#4-segurança-no-banco).
- **Alternativas consideradas**: Transaction Pooler na porta 6543 (rejeitado: quebra prepared statements
  do psycopg e o Alembic); conexão como `postgres` (rejeitado: privilégio excessivo); `BYPASSRLS` no
  role (rejeitado: a policy explícita deixa a intenção mais clara e não depende de privilégio especial).

## 3. Estratégia de migrações (Alembic sem recriar tabelas)

- **Decisão**:
  1. Antes de qualquer migração, rodar a **verificação somente leitura** do schema real (consulta ao
     `information_schema` descrita no quickstart) e comparar com o [data-model.md](./data-model.md).
  2. Revisão `0001_baseline`: **vazia** (`upgrade()`/`downgrade()` com `pass`). Ela só documenta as
     tabelas criadas à mão e é aplicada com `alembic stamp 0001_baseline`, sem executar DDL.
  3. Revisão `0002_job_control`: só `ADD COLUMN IF NOT EXISTS` e `CHECK` das colunas aprovadas.
     Aprovada pelo proprietário (P-03 e ajuste C1/U1: 11 colunas, incluindo `icon` e `upload_status`).
     Ainda não aplicada. Aplicar depois da verificação somente leitura do item 1.
  4. A tabela de versão fica em `private.alembic_version` (`version_table_schema="private"`).
  5. O autogenerate fica restrito aos schemas `public`/`private` e às tabelas `projects`/`users`
     (`include_name`/`include_object`), para nunca enxergar os schemas internos do Supabase (`auth`,
     `storage`, `realtime`).
  6. `downgrade()` das revisões futuras **nunca** faz `DROP TABLE`.
- **Justificativa**: atende à exigência de não recriar nem excluir tabelas e mantém o histórico das
  evoluções.
- **Alternativas consideradas**: scripts SQL avulsos versionados (mais simples, mas sem controle de
  qual já rodou); sem migrações na V1 (rejeitado porque a V1 já precisa adicionar colunas).

## 4. Autenticação

- **Hash**: `argon2-cffi` `PasswordHasher` com os parâmetros padrão da biblioteca (Argon2id, perfil
  RFC 9106 *low memory*: t=3, m=64 MiB, p=4). Depois de cada login bem-sucedido, a aplicação chama
  `check_needs_rehash` e atualiza o hash se for preciso.
- **JWT**: HS256, chave com **no mínimo 32 bytes aleatórios** (`JWT_SECRET_KEY`; a aplicação não
  sobe sem ela). Claims: `sub` (UUID do usuário), `iat`, `exp` (+120 min), `typ="access"`. Em cada
  requisição protegida o backend valida assinatura, `exp`, `typ` e se o usuário existe e está com
  `is_active = true` (1 consulta por requisição privada, custo irrelevante no volume da V1). Não há
  refresh token.
- **Proteção contra força bruta**: contador em memória por **username** (5 falhas em 15 min →
  bloqueio de 15 min) e por **IP** (20 falhas em 15 min). O bloqueio responde 429 com `Retry-After`. A
  resposta e o tempo são iguais para usuário inexistente, inativo ou senha errada: um hash *dummy* é
  verificado quando o usuário não existe.
  - **Limitação aceita**: o contador zera quando o processo reinicia. Para 1 proprietário em ambiente
    local isso é proporcional. A evolução natural é persistir o contador em colunas de `private.users`.
- **Logout**: com JWT sem estado, o logout é **no cliente** (descartar o token). A revogação antecipada
  não existe na V1. Mitigações: validade curta (120 min) e `is_active` checado a cada requisição.
  Trocar `JWT_SECRET_KEY` invalida todos os tokens.
- **Armazenamento do token no frontend** (recomendação, a validar em P-05): guardar **em memória**,
  com cópia em `sessionStorage` para sobreviver a um recarregamento da aba. **Nunca** em
  `localStorage`. Isso vem junto com CSP restritiva e com a renderização de Markdown sem HTML.
  - Alternativa mais segura: cookie `HttpOnly; Secure; SameSite=Strict`. Ela contraria a decisão
    aprovada de usar *Bearer* e exige proteção CSRF, por isso fica só registrada como evolução.
- **Criação do proprietário**: `scripts/create_user.py` interativo. Pede o username, lê a senha com
  `getpass` (duas vezes, mínimo de 12 caracteres), grava com Argon2id e **não** aceita senha por
  argumento de linha de comando (para ela não ficar no histórico do shell).

## 5. Mídia privada no `<video>`: URLs assinadas

- **Problema**: os elementos `<video>`, `<audio>` e `<img>` **não conseguem enviar** o cabeçalho
  `Authorization: Bearer`. Sem uma solução própria, o proprietário não veria o vídeo dos próprios
  rascunhos.
- **Decisão**: toda resposta da API traz `video_url`, `audio_url` e `thumbnail_url` **relativas**
  apontando para `GET /media/projects/{id}/{kind}`:
  - **Projeto publicado**: a URL é pública e estável (com `?v=<updated_at>` para *cache busting*).
  - **Projeto em rascunho**: a URL leva `exp` e `sig` (HMAC-SHA256 com `MEDIA_SIGNING_KEY` sobre
    `id|kind|exp`), com validade de 120 min. Ela só é emitida em respostas autenticadas.
  - O endpoint de mídia confere a assinatura com comparação em tempo constante e, sem assinatura
    válida, responde **404** (não 403, para não revelar que o rascunho existe).
- **Justificativa**: é o padrão usado por storages em nuvem. Funciona igual quando o storage local
  for trocado por S3/R2 (presigned URLs).
- **Alternativas consideradas**: baixar a mídia via `fetch` com Bearer e criar um `blob:` (rejeitado:
  carrega o vídeo inteiro na memória e quebra o *seek*); token JWT na query string (rejeitado: vaza um
  token de escrita em logs e histórico); cookie (ver §4).
- **Relação com o briefing**: o endpoint `/media/...` **não estava na lista da seção 8**. Foi
  adicionado por necessidade técnica e **aprovado** pelo proprietário (P-04, 2026-11-27).

## 6. Processamento assíncrono sem Redis/Celery

- **Decisão**: um **executor em processo** (`ThreadPoolExecutor(max_workers=1)`) criado no `lifespan`
  do FastAPI. O **banco é a fonte de verdade** do estado.
  1. O POST de geração faz um *claim* atômico:
     `UPDATE projects SET narration_status='processing', narration_started_at=now(), narration_error=NULL
     WHERE id=:id AND narration_status <> 'processing' AND audio_status <> 'processing'
     AND upload_status <> 'uploading' RETURNING id`.
     As validações que **não alteram estado** (projeto publicado, vídeo pronto, texto existente sem
     `overwrite`, limite diário) vêm **antes** do claim. Se nenhuma linha for afetada, a resposta é
     **409** (pedido duplicado). Com linha afetada e o Ollama acessível, a tarefa vai para o executor e
     a resposta é **202 Accepted** com `Location` apontando para o status. Se o Ollama não responder, o
     claim é revertido.
  2. O worker processa e grava `completed` ou `failed` (+ `narration_error`).
  3. **Recuperação no boot**: toda linha com `narration_status='processing'` ou
     `audio_status='processing'` vira `failed` com `error='INTERRUPTED'`, porque nenhum job sobrevive
     a um reinício. Toda linha com `upload_status='uploading'` vira `ready` (se houver vídeo válido)
     ou `failed`. O proprietário pode reprocessar ou reenviar.
  4. **Watchdog e timeout**: `AI_JOB_TIMEOUT_SECONDS=1200` (20 min) é o **limite máximo**. Na
     consulta de status, um job com `*_started_at` mais antigo que o limite vira `failed` com
     `TIMEOUT`. A thread não é interrompida à força (Python não cancela threads com segurança); em vez
     disso, a gravação final é **condicional** (`WHERE narration_status='processing' AND
     narration_started_at=:started_at`), e um resultado que chegue depois do timeout é descartado. As
     chamadas HTTP ao Ollama também têm timeout próprio, menor que o do job.
     - **Meta x limite**: a meta de desempenho é ≤ 15 min para um vídeo de 10 min (spike, §8.1). O
       limite de 20 min dá folga para a execução em CPU.
  5. `max_workers=1` serializa o uso da GPU/CPU. Pedidos de projetos diferentes entram na fila.
  6. **Limite diário**: no máximo `AI_DAILY_LIMIT` gerações (texto + áudio) a cada 24 h. A contagem
     vem do log em memória e zera no reinício, o que é aceitável localmente.
- **Restrição operacional**: Uvicorn **com 1 worker** e sem `--reload` em testes manuais longos (o
  reload reinicia o processo e interrompe jobs). Isso fica documentado no README.
- **Áudio precisa de controle independente?** **Sim.** `narration_status` descreve o texto. Usar o
  mesmo campo para o áudio deixaria ambíguo um estado como "texto aprovado e áudio falhou". A
  decisão aprovada é a coluna `audio_status` (`none`, `processing`, `completed`, `failed`, `outdated`), sem
  criar nova tabela (ver data-model).
- **Alternativas consideradas**: `BackgroundTasks` do FastAPI (sem limite de concorrência e sem
  recuperação, embora daria para recuperar pelo banco; o executor dedicado deixa a serialização
  explícita); tabela `jobs` (rejeitada: com 1 job por tipo por projeto, colunas bastam); Celery/RQ +
  Redis (proibido e desproporcional).

## 7. Pipeline de vídeo (FFmpeg, módulo `media_processor.py`)

Todas as chamadas a FFmpeg/ffprobe ficam em `integrations/ai/media_processor.py` (nome conceitual
anterior: `video_processor.py`): informações do vídeo, validação, faststart, capa, frames para a IA,
conversão de áudio WAV → MP3 e arquivos intermediários.

- **Estado**: o envio começa com o claim `upload_status → uploading` e termina em `ready` ou, sem
  vídeo anterior válido, em `failed`. Um envio que falhou pode ser repetido.
- **Limites do corpo**: o corpo multipart é aceito até `MAX_VIDEO_SIZE_MB` + **1 MiB**
  (`MULTIPART_MARGIN_BYTES`). Se o `Content-Length` existir e passar disso, a resposta é 413 antes da
  leitura. Como o cabeçalho **não é confiável**, a leitura conta os bytes do corpo e os do arquivo
  separadamente e interrompe com 413 ao passar de qualquer limite, removendo o `.part`.
- **Validação de upload**: o arquivo é recebido por streaming em blocos de 1 MiB para
  `temp/{uuid}.part`. Em seguida:
  - checagem de assinatura do arquivo (`ftyp` nos primeiros bytes);
  - `ffprobe -v error -show_format -show_streams -of json` exigindo container da família `mp4`,
    pelo menos 1 stream de vídeo **H.264** (`codec_name = h264`, P-14) decodificável e duração ≤
    `MAX_VIDEO_DURATION_SECONDS`.
  - O `Content-Type` e a extensão enviados pelo cliente **não** são confiáveis e só servem como
    pré-checagem.
- **Capa**: `ffmpeg -ss <10% da duração> -frames:v 1 -vf scale=1280:-2 -c:v libwebp -quality 80`.
- **Frames para a IA**: amostragem uniforme de `N = clamp(duração/20 s, 6, AI_MAX_FRAMES=16)` frames,
  redimensionados para no máximo 768 px no lado maior, em JPEG, guardados em `temp/{job_id}/`.
  A detecção de cena (`select='gt(scene,0.3)'`) fica como melhoria se o spike mostrar frames
  repetitivos.
- **Movimentação atômica**: `os.replace(temp → projects/{id}/video.mp4)` funciona porque `temp/` e
  `projects/` estão no mesmo volume (`STORAGE_ROOT`). Só depois disso o banco é atualizado.
- **Faststart**: se o `moov atom` estiver no fim do arquivo, a aplicação roda
  `ffmpeg -c copy -movflags +faststart` (remux sem recodificar, alguns segundos). Isso permite que a
  reprodução comece antes do download completo (Constituição V).
- **Alternativa considerada**: transcodificar tudo para H.264 padronizado (rejeitado na V1: lento em
  CPU). Com a P-14, outros codecs, como HEVC, são recusados com mensagem clara. A transcodificação
  fica como evolução.

## 8. IA local: modelo multimodal e TTS (SPIKE)

### 8.1 Execução do modelo

- **Decisão**: Ollama via API HTTP local (`AI_BASE_URL=http://localhost:11434`), chamado com HTTPX
  em `/api/chat`, mandando as imagens em base64, `stream=false`, `temperature≈0.3` e `num_ctx` de
  8192 a 16384.
- **Risco de hardware (alto)**: a RX 6600 (gfx1032) **não faz parte da lista oficial de GPUs ROCm**
  no Windows. O Ollama pode cair para **CPU** (Xeon de 2014, AVX2), o que deixa o processamento
  muito mais lento. O spike precisa medir:
  - se o backend Vulkan do Ollama reconhece a placa;
  - quanto do modelo fica na GPU (`ollama ps`);
  - quantos tokens por segundo saem e quanto tempo leva por imagem.
- **Modelos candidatos** (nenhum baixado ainda; confirmar as tags com `ollama pull`):

  | Candidato | Tamanho aproximado (Q4) | Prós | Contras |
  |-----------|-------------------------|------|---------|
  | `qwen2.5vl:7b` | ~6 GB | Boa leitura de texto em tela (OCR), bom português | Imagens grandes consomem muito contexto |
  | `qwen3-vl` (variante 4B/8B) | ~3–6 GB | Geração mais recente e melhor raciocínio | Confirmar disponibilidade e tag no Ollama |
  | `gemma3:4b` | ~3,3 GB | Leve, multilíngue, cabe com folga em 8 GB | Interpretação visual mais fraca |
  | `gemma3:12b` | ~8 GB | Qualidade maior | Não cabe inteiro na VRAM, divide com a CPU |

- **Estratégia de prompt em 2 etapas** (recomendada; o spike confirma):
  1. **Descrição de frames**: lotes de 2 a 4 frames → descrições factuais curtas, com o tempo
     aproximado de cada uma ("o que aparece na tela"). Nada de interpretação.
  2. **Síntese**: chamada **só com texto** recebendo título, descrição, tecnologias, `ai_context` e
     as descrições → Markdown final.
  - **Motivo**: cabe em 8 GB de VRAM e na janela de contexto e reduz alucinação, porque a síntese só
    trabalha com fatos já extraídos. **Não** presume que o modelo leia o arquivo de vídeo inteiro.
- **Critérios do spike** (com 3 vídeos reais do portfólio):
  - pelo menos 80% das afirmações corretas na revisão do proprietário;
  - nenhuma tecnologia inventada;
  - português natural;
  - tempo total ≤ 15 min para um vídeo de 10 min (**meta**; o timeout máximo do job é 20 min, §6);
  - pico de RAM ≤ 12 GB.

### 8.2 Prompt e regras anti-alucinação

- O prompt de sistema é **fixo, versionado em `prompts.py`** (`PROMPT_VERSION`) e não pode ser editado
  pela interface (Constituição VII). O `ai_context` é **dado do usuário**, inserido em bloco
  delimitado, e não substitui as regras do sistema.
- O Markdown de saída tem seções fixas: **Visão geral · Problema · Como funciona · Tecnologias ·
  Decisões de engenharia · Destaques · Pontos a confirmar**.
- Regras do prompt:
  - citar só tecnologias da lista informada ou visíveis nos frames;
  - nunca inventar métricas;
  - tudo que for inferido e não confirmado vai para **"Pontos a confirmar"**, que o proprietário
    revisa e apaga antes de publicar.
- **Tamanho**: o prompt pede um texto de cerca de `AI_TARGET_OUTPUT_CHARS` (padrão 8000,
  configurável). Essa é só a **meta** de geração. O **limite único aceito** pelo sistema é
  `NARRATION_TEXT_MAX_CHARS = 12000`, que vale para a saída da IA, para a edição pelo `PATCH` e para a
  persistência. O frontend pode mostrar um resumo expansível sem cortar o conteúdo.
- Validação pós-geração:
  - texto não vazio, com até 12.000 caracteres;
  - tags HTML removidas ou escapadas;
  - caso contrário, o job termina em `failed` com `INVALID_OUTPUT`.

### 8.3 TTS

- **Decisão (candidata)**: **Piper** (projeto mantido em `OHF-Voice/piper1-gpl`, pacote `piper-tts`)
  com voz `pt_BR-faber-medium`; alternativas `pt_BR-cadu-medium` e `pt_BR-jeff-medium`. Roda em CPU
  e é rápido (bem mais rápido que tempo real).
- **Pipeline**:
  - Markdown → texto corrido (remove a sintaxe Markdown e a seção "Pontos a confirmar");
  - texto dividido por parágrafo;
  - Piper gera WAV em `temp/`;
  - `ffmpeg -c:a libmp3lame -b:a 128k -ac 1` converte para MP3 (função em `media_processor.py`);
  - `os.replace` move para `narration.mp3`.
- **Licença**: o `piper1-gpl` é GPL-3.0. Chamado como **processo separado** (CLI), não contamina o
  código do backend. Isso fica registrado para uma eventual distribuição.
- **Alternativa a avaliar no spike**: **Kokoro-82M** (Apache-2.0, tem vozes pt-BR, qualidade
  geralmente superior e mais pesado). Rejeitados: XTTS-v2 (licença não comercial) e TTS em nuvem
  (fora do escopo da V1).

## 9. Markdown seguro

- **Decisão**:
  - O backend guarda e devolve **Markdown sem HTML bruto**. Na edição (`PATCH`), o texto com tags
    HTML é rejeitado com 422, e na saída da IA as tags são removidas.
  - Links só com esquema `https:` ou `http:`. Links `javascript:`, `data:` e similares são rejeitados.
  - O frontend renderiza com **HTML desabilitado** no parser Markdown e aplica sanitização na saída.
    Essa é uma decisão do frontend, registrada aqui como contrato.
- **Justificativa**: defesa em duas camadas sem dependência extra no backend.

## 10. Range requests (reprodução parcial)

- **Decisão**: servir a mídia com `FileResponse` do Starlette, que atende `Range: bytes=` com
  **206 Partial Content** nas versões recentes (a partir da 0.4x). **Verificação obrigatória na
  implementação**: um teste confirma `206`, `Content-Range` e `Accept-Ranges: bytes`. Se a versão
  instalada não suportar, entra um handler próprio de ~40 linhas que aceita um único intervalo de bytes.
- Cabeçalhos:
  - `Cache-Control: public, max-age=3600` para mídia publicada;
  - `private, no-store` para rascunho;
  - `Content-Type` fixo por tipo (`video/mp4`, `audio/mpeg`, `image/webp`).

## 11. Banco de testes

- **Decisão**: testes de integração em um **PostgreSQL local descartável** (Docker `postgres:17`) ou
  num **projeto Supabase separado** de teste, sempre via `TEST_DATABASE_URL`. A suíte **se recusa a
  rodar** se `TEST_DATABASE_URL` for igual a `DATABASE_URL`. O schema de teste é criado a partir dos
  DDLs de referência do data-model. O storage usa `tmp_path` do pytest. A IA e o TTS usam *fakes* que
  implementam as interfaces `base.py`.
- **Justificativa**: atende "os testes não deverão modificar os dados reais".
- **Pendência**: P-07, a escolha entre Docker e um projeto Supabase de teste.

## 12. CORS e cabeçalhos

- `CORS_ORIGINS` vem do ambiente (lista explícita, sem `*`), com `allow_credentials=false` (o Bearer
  não precisa disso) e métodos `GET, POST, PATCH, DELETE`. Os cabeçalhos `Authorization` e
  `Content-Type` são expostos, junto com `Content-Range`, `Accept-Ranges` e `Location`.
- Cabeçalhos de segurança: `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`.
- HTTPS fica previsto para a implantação pública, via proxy reverso. Na V1 local o tráfego é HTTP em
  `localhost`.

## 8.4 Resultado do spike de IA local (2026-11-28)

**Escopo pedido pelo proprietário**: Ollama como fornecedor inicial; Qwen3-VL 4B Q4_K_M (principal) e
Gemma 3 4B Q4_K_M (alternativo); avaliar Vulkan; mesmos vídeos, frames e contexto; um modelo por vez;
timeout de 1200 s. Script reproduzível: `backend/scripts/spike_ai.py`. Artefatos (frames, textos,
`results.json`): `D:\ollama-spike\results`.

**Ambiente**

| Item | Valor |
|------|-------|
| GPU | AMD Radeon RX 6600, 8 GB (7,2 GiB livres) |
| CPU | Xeon E5-2640, 8 núcleos (o proprietário informou v2; o Windows/WMI reporta **v3** — confirmar) |
| RAM | 16 GB (uso de base já alto: 11–15 GB com Docker Desktop e o restante do sistema) |
| Ollama | 0.40.18, instância dedicada na porta 11435, modelos em `D:\ollama-spike\models` |
| Aceleração | **ROCm recusado** ("AMD driver is too old"). **Vulkan reconheceu a RX 6600** e carregou 100% das camadas na GPU (Qwen 37/37, Gemma 35/35) |
| Config | `OLLAMA_VULKAN=1`, `OLLAMA_MAX_LOADED_MODELS=1`, `num_ctx=8192`, meta de 6000 caracteres |

**Vídeos de teste**: 3 vídeos **sintéticos** gerados com FFmpeg (telas com o projeto Midas Park:
arquitetura, DAG do Airflow, modelo dimensional, dashboard com gráfico, alertas, qualidade, Python),
com gabarito conhecido: 30 s (6 frames), 3 min (9 frames) e 10 min (16 frames).

**Resultados** (tempo total = descrição dos frames + síntese; RAM = pico do sistema)

| Modelo | Vídeo | Descrição | Síntese | **Total** | VRAM do modelo | RAM pico | Seções | Tecnologias inventadas |
|--------|-------|-----------|---------|-----------|----------------|----------|--------|------------------------|
| qwen3-vl:4b-instruct | 30 s | 76,1 s | 22,5 s | **98,6 s** | 4,06 GB | 13,0 GB | 7/7 | 0 |
| qwen3-vl:4b-instruct | 3 min | 88,3 s | 17,7 s | **106,0 s** | 4,06 GB | 15,0 GB | 7/7 | 0 |
| qwen3-vl:4b-instruct | 10 min | 154,2 s | 33,7 s | **187,9 s** | 4,06 GB | 15,4 GB | 7/7 | 0 |
| gemma3:4b | 30 s | 110,1 s | 16,0 s | **126,1 s** | 2,86 GB | 12,4 GB | 7/7 | 0 |
| gemma3:4b | 3 min | 123,3 s | 17,1 s | **140,4 s** | 2,86 GB | 12,8 GB | 7/7 | 0 |
| gemma3:4b | 10 min | 216,5 s | 16,3 s | **232,8 s** | 2,86 GB | 14,6 GB | 7/7 | 0 |

Todos ficaram muito abaixo da meta de 15 min e do timeout de 1200 s.

**Qualidade (revisão manual contra o gabarito)**

- **Qwen3-VL 4B instruct**: leitura de tela fiel (manteve `fato_ocupacao (setor_id, hora_id,
  vagas_ocupadas)`, "Metabase", "18h", `@hourly`, tasks do DAG). Síntese correta e em pt-BR natural.
  Defeitos: frases genéricas não sustentadas pelo vídeo ("escalável, confiável"), pequenas inferências
  ("Python para transformação e validação") e "Pontos a confirmar" vazio quando deveria listar essas
  inferências.
- **Gemma 3 4B**: leitura de tela menos fiel (omitiu "Metabase" e "18h"; afirmou "letras maiúsculas"
  sem que existissem). Síntese com **erros factuais**: "tarefas diárias" (o vídeo mostra execução
  horária), problema inventado ("coleta manual"), e "Pontos a confirmar" dizendo que a frequência do
  DAG e o limite de 90% não estavam no vídeo (estavam), seguido de "Nenhum ponto pendente"
  (contradição).
- **qwen3-vl:4b (tag padrão)**: é a variante de **raciocínio** (`renderer qwen3-vl-thinking`). Ignora
  `think=false`, gasta milhares de tokens no campo `thinking` e devolveu **conteúdo vazio** na síntese
  (297 s). Inadequada para o pipeline.

**Decisão (baseada no spike)**

- **Modelo principal: `qwen3-vl:4b-instruct` (Q4_K_M)** — mais rápido (−20 a −24%), mais fiel e sem
  erros factuais no gabarito. Usa ~4,1 GB de VRAM, com folga na RX 6600.
- **Alternativo: `gemma3:4b` (Q4_K_M)** — menor uso de VRAM (2,9 GB), mas com erros factuais; só como
  plano B se o Qwen ficar indisponível.
- Configuração: `AI_PROVIDER=local`, `AI_MODEL=qwen3-vl:4b-instruct`, `AI_BASE_URL` do Ollama com
  Vulkan. Fornecedor e modelo continuam trocáveis por variável de ambiente.
- O `OllamaPresenter` passou a enviar `think: false` e a explicar respostas vazias (`done_reason`).

**Limitações e próximos passos**

- Os vídeos são **sintéticos** (texto grande e alto contraste). Telas reais (IDEs, consoles, gráficos
  pequenos) são mais difíceis: **validar com 3 vídeos reais do portfólio** antes de publicar.
- O uso de RAM do sistema chegou a 15–16 GB de 16 GB, mas a maior parte é carga de base (Docker
  Desktop etc.); o acréscimo do modelo foi de 1–3 GB. Fechar o Docker Desktop fora dos testes reduz o
  risco de swap.
- A tendência a "Pontos a confirmar" vazio é do prompt: reforçar a regra 4 se a validação com vídeos
  reais mostrar inferências não sinalizadas.
- O disco C: está praticamente cheio (0,4 GB livres): manter os modelos do Ollama no D:
  (`OLLAMA_MODELS`).

