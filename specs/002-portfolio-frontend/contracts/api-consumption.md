# Consumo da API REST: Frontend Nocturne V1

**Feature**: `002-portfolio-frontend` | **Date**: 2026-11-28

Este documento **não cria** contrato novo. Ele mapeia o contrato do backend
([../../001-portfolio-backend/contracts/rest-api.md](../../001-portfolio-backend/contracts/rest-api.md))
para as funções do cliente e para o comportamento da interface. Em divergência, vale o contrato do
backend; a divergência é registrada como lacuna (research §15).

## 1. Funções do cliente → endpoints

| Função (`app/api/*`) | Endpoint | Auth | Quem chama |
|----------------------|----------|------|------------|
| `auth.login(username, password)` | `POST /auth/login` | — | Diálogo de login |
| `auth.me()` | `GET /auth/me` | Bearer | `SessionProvider` ao abrir a aba |
| `projects.listPublished()` | `GET /projects` | — | Início e Projetos |
| `projects.listDrafts()` | `GET /projects/drafts` | Bearer | `/projetos` no modo proprietário |
| `projects.get(id)` | `GET /projects/{id}` | opcional | Detalhe (público sem sessão, privado com sessão) |
| `projects.create(input)` | `POST /projects` | Bearer | Diálogo "Novo projeto" |
| `projects.update(id, patch)` | `PATCH /projects/{id}` | Bearer | "Salvar alterações", editor da apresentação |
| `projects.publish(id)` | `POST /projects/{id}/publish` | Bearer | "Publicar" |
| `projects.unpublish(id)` | `POST /projects/{id}/unpublish` | Bearer | "Despublicar" |
| `projects.remove(id)` | `DELETE /projects/{id}` | Bearer | "Excluir" |
| `upload.video(id, file, onProgress, signal)` | `POST /projects/{id}/video` (multipart, campo `file`) | Bearer | Painel de envio (XHR) |
| `narration.start(id, overwrite)` | `POST /projects/{id}/narration` | Bearer | "Narrar projeto com IA" / "Regerar" |
| `narration.state(id)` | `GET /projects/{id}/narration` | Bearer | Polling (3 s) |
| `narration.startAudio(id)` | `POST /projects/{id}/narration/audio` | Bearer | "Gerar áudio" |
| `media.url(relative)` | `GET /media/projects/{id}/{kind}` | assinatura na URL | `<video>`, `<audio>`, `<img>` |

`GET /health` não é usado pela interface (só pelo quickstart).

## 2. Regras transversais

- **401** em chamada privada → sessão descartada, login aberto, edição preservada (FR-026). A ação
  não é repetida automaticamente: o proprietário a repete depois de entrar.
- `GET /projects/{id}` com Bearer **inválido** responde 401 (não cai para a visão pública): o
  cliente limpa a sessão e refaz a chamada **sem** token.
- **409** de concorrência (`JOB_IN_PROGRESS`, `UPLOAD_IN_PROGRESS`, `NARRATION_IN_PROGRESS`,
  `AUDIO_IN_PROGRESS`) → mensagem + releitura do projeto (FR-052).
- **429** → usa `Retry-After` para dizer quando tentar de novo.
- **5xx** → mensagem genérica + `X-Request-ID` em Geist Mono.
- Requisições de leitura são canceladas ao sair da página (`AbortController`).
- Botões de ação ficam desabilitados durante a requisição (sem envio duplo).

## 3. Códigos de erro → mensagem e ação

A `message` do backend (pt-BR) é exibida quando existir. A tabela define a **ação** e, quando
indicado, um texto mais específico.

| Código | Onde aparece | Texto/ação na interface |
|--------|--------------|-------------------------|
| `INVALID_CREDENTIALS` | Login | Erro no campo senha: "Usuário ou senha inválidos." |
| `TOO_MANY_ATTEMPTS` | Login | "Muitas tentativas. Tente de novo em N min." Botão desabilitado até lá |
| `UNAUTHORIZED` | Qualquer ação privada | Login aberto ("Sua sessão terminou. Entre de novo para continuar.") |
| `VALIDATION_ERROR` | Formulários | Erro por campo a partir de `details[].field` |
| `PROJECT_NOT_FOUND` | Detalhe, ações | Página "Não encontrado" ou toast + volta a Projetos |
| `PUBLISH_VALIDATION_FAILED` | Publicar | Lista de pendências (`details`) com link para o campo/painel |
| `ALREADY_PUBLISHED` | Publicar | Releitura do projeto |
| `PROJECT_PUBLISHED` | Regerar | "Despublique o projeto para gerar uma nova apresentação." + ação "Despublicar" |
| `NARRATION_EXISTS` | Narrar | Abre a confirmação de regerar (overwrite) |
| `VIDEO_REQUIRED` | Narrar | "Envie o vídeo primeiro." |
| `NARRATION_TEXT_REQUIRED` | Gerar áudio | "Escreva ou gere a apresentação antes do áudio." |
| `JOB_IN_PROGRESS` / `UPLOAD_IN_PROGRESS` / `NARRATION_IN_PROGRESS` / `AUDIO_IN_PROGRESS` | Envio, geração, edição, exclusão | "Já existe um processamento em andamento." + releitura |
| `VIDEO_TOO_LARGE` | Envio | "O vídeo passa de 500 MB." (valor do ambiente) |
| `VIDEO_TOO_LONG` | Envio | "O vídeo passa de 10 minutos." |
| `UNSUPPORTED_MEDIA` | Envio | "Envie um arquivo MP4." |
| `VIDEO_INVALID` (`issue: codec`) | Envio | "O vídeo precisa estar em H.264. Exporte de novo nesse formato." |
| `VIDEO_INVALID` (outros) | Envio | "Não foi possível ler o vídeo. Verifique se o arquivo está íntegro." |
| `AI_DAILY_LIMIT` | Narrar, áudio | "Limite diário de gerações atingido. Tente de novo amanhã." |
| `AI_UNAVAILABLE` | Narrar | "O serviço de IA está indisponível agora. Tente de novo em instantes." |
| `TTS_UNAVAILABLE` | Áudio | "A geração de voz está indisponível agora." |
| `RANGE_NOT_SATISFIABLE` | Mídia | Recarrega a mídia |
| `INTERNAL_ERROR` | Qualquer | "Erro inesperado. Código de referência: {X-Request-ID}" |

### 3.1 Motivos de falha de job (`narration_error` / `audio_error`)

| Código | Texto |
|--------|-------|
| `TIMEOUT` | "A geração passou do tempo máximo de 20 minutos." |
| `INTERRUPTED` | "A geração foi interrompida porque o servidor reiniciou." |
| `AI_UNAVAILABLE` | "O serviço de IA ficou indisponível durante a geração." |
| `INVALID_OUTPUT` | "A IA devolveu um texto inválido." |
| `VIDEO_UNREADABLE` | "Não foi possível analisar o vídeo." |
| `TTS_FAILED` | "Não foi possível gerar o áudio." |

Todos acompanham "Tentar de novo".

## 4. Sequências principais

**Criar e preparar**: `create` → navegar para `/projetos/{id}` → `upload.video` (progresso) →
`update({ai_context})` se alterado → `narration.start` → polling `narration.state` até `completed`
/`failed` → `get` → revisão (`update({narration_text})`) → `narration.startAudio` (opcional) →
`update({technical_spec})` → `publish` → toast + releitura da lista.

**Proprietário abre `/projetos`**: `listPublished` + `listDrafts` + `get(id)` para
cada publicado em paralelo limitado a 4 (GAP-02). Enquanto os detalhes chegam, os cards
publicados mostram só o badge "Publicado".

## 5. Compatibilidade

- Testes de contrato (quickstart §5) validam as respostas reais contra os tipos do frontend.
- O mock (research §11) implementa as mesmas funções e os mesmos códigos.
- Incompatibilidades encontradas na integração são registradas em `research.md §15` e levadas ao
  proprietário; o frontend não muda o contrato nem o backend.
