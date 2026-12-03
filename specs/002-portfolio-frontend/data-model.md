# Data Model: Frontend Nocturne V1

**Feature**: `002-portfolio-frontend` | **Date**: 2026-11-28 | **Plan**: [plan.md](./plan.md)

O frontend **não tem banco**. Este documento define os tipos que espelham o contrato REST
([backend contracts/rest-api.md](../001-portfolio-backend/contracts/rest-api.md)), os estados de
interface, as regras derivadas e as máquinas de estado que vivem no cliente. Em divergência, vale o
contrato do backend.

## 1. Tipos espelhados do contrato

Descritos em forma de tabela; a tipagem real fica em `frontend/app/api/types.ts`.

### 1.1 Enumerações

| Tipo | Valores | Origem |
|------|---------|--------|
| `ProjectIcon` | `layers`, `network`, `bar`, `database`, `cloud`, `code`, `parking`, `book`, `rocket`, `film` | contrato §2.3 |
| `PublicationStatus` | `draft`, `published` | §2.2 |
| `UploadStatus` | `empty`, `uploading`, `ready`, `failed` | §2.2 |
| `NarrationStatus` | `pending`, `processing`, `completed`, `failed` | §2.2 |
| `AudioStatus` | `none`, `processing`, `completed`, `failed`, `outdated` | data-model §3.3 do backend |
| `JobError` | `TIMEOUT`, `INTERRUPTED`, `AI_UNAVAILABLE`, `INVALID_OUTPUT`, `VIDEO_UNREADABLE`, `TTS_FAILED` | §6 |
| `ApiErrorCode` | os 24 códigos do §6 | §6 |

Um valor desconhecido de enum (backend mais novo) é tratado como o estado neutro mais seguro:
ícone → `layers`; estado → nenhum badge de processamento; erro → mensagem genérica.

### 1.2 `ProjectPublic`

| Campo | Tipo | Observação |
|-------|------|------------|
| `id` | UUID | Usado na URL `/projetos/{id}` |
| `icon` | `ProjectIcon` | |
| `title` | texto | |
| `description` | texto | |
| `technologies` | lista de texto | |
| `technical_spec` | Markdown ou `null` | |
| `duration_seconds` | inteiro ou `null` | Formatado `mm:ss` em Geist Mono |
| `video_url`, `thumbnail_url` | URL relativa ou `null` | Prefixadas com a URL base da API |
| `narration` | `{ text, audio_url }` ou `null` | `audio_url` `null` se não houver áudio pronto |
| `published_at` | data ISO | |

### 1.3 `ProjectPrivate`

`ProjectPublic` mais: `status`, `upload_status`, `ai_context`, `video` (`{ url, size_bytes,
original_filename }` ou `null`), `narration_status`, `narration_error`, `narration_generated_at`,
`audio_status`, `audio_error`, `created_at`, `updated_at`. Em rascunho, as URLs de mídia são
assinadas e expiram em 120 min.

### 1.4 Outros

| Tipo | Campos |
|------|--------|
| `LoginRequest` | `username`, `password` |
| `TokenResponse` | `access_token`, `token_type`, `expires_in` |
| `Me` | `id`, `username`, `expires_at` |
| `JobAccepted` | `project_id`, `job` (`narration` ou `audio`), `status`, `status_url` |
| `NarrationState` | `project_id`, `narration_status`, `narration_error`, `narration_started_at`, `narration_generated_at`, `prompt_version`, `text`, `audio_status`, `audio_error`, `audio_url` |
| `PublishResponse` | `ProjectPrivate` + `warnings?` (ex.: `NARRATION_HAS_OPEN_POINTS`) — GAP-05 |
| `ApiError` | `status` HTTP, `code`, `message` (pt-BR), `details?` (`field`, `issue`), `requestId?`, `retryAfterSeconds?` |

## 2. Regra única de badges

Implementada **uma vez** em `app/lib/badges.ts` e usada por cards, cabeçalho e painéis
(Constituição VI, contrato §2.5).

### 2.1 Proprietário (`ProjectPrivate`) → até 2 badges

1. Publicação (sempre): `draft` → **Rascunho** (neutro); `published` → **Publicado** (sucesso).
2. Processamento (o primeiro que se aplicar):

| Ordem | Condição | Badge | Variante visual | Ícone |
|-------|----------|-------|-----------------|-------|
| 1 | `upload_status = uploading` | Processando | `warning` | `clock` |
| 2 | `narration_status = processing` | Gerando | `warning` | `clock` |
| 3 | `upload_status = failed` | Falha no upload | `danger` | `alert` |
| 4 | `narration_status = failed` | Falha na narração | `danger` | `alert` |
| 5 | `narration_status = completed` | Narração pronta | `spark` | `zap` |
| 6 | `upload_status = ready` | Vídeo pronto | `success` | `check` |
| — | demais | (nenhum) | | |

As variantes e ícones reaproveitam os do protótipo ("Processando" e "Gerando" em `warning` com
relógio, "Narração pronta" em `spark` com raio). "Rascunho" usa o badge neutro e "Publicado" o de
sucesso com `check`, como no protótipo. As cores de status (`success`, `warning`, `danger`) ficam só
em status, e o dourado só no badge de IA concluída (Princípio II).

### 2.2 Visitante (`ProjectPublic`) → 1 badge

`narration ≠ null` → **Narração pronta** (`spark`); caso contrário → **Publicado** (`success`).

### 2.3 Tabela de testes

Os testes unitários cobrem as 4 × 4 combinações de `upload_status` × `narration_status` para cada
`status`, mais a visão de visitante.

## 3. Disponibilidade das ações (proprietário)

Derivada do `ProjectPrivate` em `app/lib/actions.ts`. Cada ação devolve `{ disponível, motivo }`;
o motivo aparece como `hint` acessível (FR-036).

| Ação | Disponível quando | Motivo exibido quando indisponível |
|------|-------------------|------------------------------------|
| Salvar dados | sempre, exceto `narration_text` durante `narration_status = processing` | "A apresentação está sendo gerada." |
| Enviar / trocar vídeo | `upload_status ≠ uploading` e nada em `processing` | "Espere o processamento atual terminar." |
| Narrar projeto com IA | `upload_status = ready`, `status = draft`, nada em processamento | "Envie o vídeo primeiro." / "Despublique para gerar de novo." / "Já existe um processamento em andamento." |
| Editar apresentação | `narration_status ≠ processing` | "A apresentação está sendo gerada." |
| Gerar áudio | texto não vazio, `audio_status ≠ processing`, `narration_status ≠ processing` | "Escreva ou gere a apresentação primeiro." |
| Publicar | `status = draft`, nada em processamento | "Espere o processamento terminar." (pendências de conteúdo vêm do backend) |
| Despublicar | `status = published` | — |
| Excluir | nada em `uploading`/`processing` | "Espere o processamento terminar." |

A pré-checagem de publicação no cliente só **orienta** (lista provável de pendências); a lista que
vale é a do `422 PUBLISH_VALIDATION_FAILED`.

## 4. Máquina de envio de vídeo (cliente)

Estado local da aba que envia (`useUpload`). Os estados persistidos continuam no backend.

```text
idle ──escolher/soltar──► validating ──ok──► uploading(%) ──100% bytes──► finalizing ──200──► done
  ▲                          │                  │    │                         │
  │                       inválido           abortar  erro rede/4xx/5xx       4xx/5xx
  │                          ▼                  ▼    ▼                         ▼
  └────────────────────── rejected        cancelled  failed ◄──────────────────┘
                     (motivo local)      (volta ao estado anterior)   (motivo do backend, "Tentar de novo")
```

- `validating`: extensão/tipo, tamanho e duração (metadados) contra os limites de ambiente.
- `uploading`: porcentagem real de bytes (`xhr.upload.onprogress`); aviso ao sair da página.
- `finalizing`: bytes enviados, backend validando (ffprobe, capa). Texto "Validando vídeo…", sem %.
- `done`: o `ProjectPrivate` da resposta substitui o estado da página; toast de sucesso.
- `failed` / `cancelled`: recarrega o projeto para refletir `ready` (vídeo anterior) ou `failed`.
- Outra aba ou recarga durante o envio: a página vê `upload_status = uploading` sem máquina local →
  "Envio em andamento em outra sessão", com polling do projeto a cada 3 s até mudar.

## 5. Ciclo de narração e áudio (cliente)

```text
pending ──"Narrar projeto com IA"──► [PATCH ai_context se alterado] ──► POST /narration ──202──► processing
                                                                                                  │ polling 3 s
completed ◄────────────────────────────── GET /narration: completed ◄─────────────────────────────┤
failed    ◄────────────────────────────── GET /narration: failed (TIMEOUT, …) ◄───────────────────┘
completed ──"Regerar" + confirmação──► POST /narration {overwrite:true} ──► processing
```

- Antes de gerar, alterações pendentes do direcionamento técnico (`ai_context`) são salvas
  (briefing §10, passo 2). Se o salvamento falhar, a geração não começa.
- O polling roda enquanto `narration_status` **ou** `audio_status` for `processing`, pausa com a
  aba oculta e é retomado ao voltar. Na tela de lista, não há polling: o estado é relido ao entrar.
- Ao concluir, o projeto completo é relido para atualizar badges e URLs.
- O áudio segue a mesma lógica com `POST /narration/audio`. Editar o texto com áudio `completed`
  leva o backend a `outdated`; o frontend avisa antes de salvar.
- Nenhum percentual é exibido na geração (o backend só informa estados). Mostra-se o tempo
  decorrido desde `narration_started_at`, em Geist Mono, como informação neutra.

## 6. Sessão

| Campo | Origem | Onde vive |
|-------|--------|-----------|
| `token` | `TokenResponse.access_token` | memória + `sessionStorage` |
| `expiresAt` | agora + `expires_in`; reconfirmado por `Me.expires_at` | memória + `sessionStorage` |
| `state` | `checking` → `owner` ou `anonymous` | memória |
| `displayName`, `avatar` | conteúdo de perfil | arquivo de conteúdo |

Transições: abrir aba com token → `checking` → `/auth/me` ok → `owner`; erro → limpar → `anonymous`.
Login ok → `owner`. Logout, expiração (temporizador em `expiresAt`) ou 401 em chamada privada →
limpar → `anonymous` (+ login aberto se foi uma ação do usuário). Aviso aos 5 min do fim.

## 7. Formulários e limites (D-13)

| Campo | Limite no rascunho | Para publicar | Validação no cliente |
|-------|--------------------|---------------|----------------------|
| Título | 3–80, sem espaços nas pontas | — | contador, erro ao sair do campo e ao salvar |
| Descrição | 0–280 | 1–280 | contador |
| Tecnologias | 0–8 itens de 1–40, sem repetição (ignora maiúsculas) | 1–8 | chips; Enter ou vírgula adiciona; duplicado é recusado com aviso |
| Ícone | um dos 10 | — | seletor fechado |
| Direcionamento técnico (`ai_context`) | até 5.000 | — | contador |
| Especificação técnica | Markdown até 50.000 | — | contador + pré-visualização |
| Apresentação (`narration_text`) | Markdown até 12.000 | não vazia | contador + pré-visualização |
| Login | usuário e senha obrigatórios | — | antes do envio |

O PATCH envia só os campos alterados. Valores antigos fora do limite não são cortados: aparecem
inteiros, com o contador em erro.

## 8. Conteúdo estático

Esquema dos arquivos em [contracts/content-schema.md](./contracts/content-schema.md): `Profile`,
`Competency`, `Experience`, `SkillGroup`, `Certification`, `About`, `ContactChannel`, `SocialLink`
e o caminho do currículo.
