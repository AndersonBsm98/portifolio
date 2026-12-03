# Contrato de interface: estúdio e reprodução da narração (feature 006)

Este documento define o **comportamento** esperado. O visual é sempre derivado do protótipo e dos componentes que já existem (Princípios I e II; research R10). Os arquivos citados são relativos a `frontend/app`.

## 1. Tipos (`api/types.ts`, escritos à mão)

- **Novos tipos**: `Segment`, `NarrationWarning` e `NarrationDoc`, conforme o [contrato da API](./narration-api.md).
- **`NarrationState`**: ganha `narration_error_message`, `narration_stage`, `model`, `metrics`, `draft`, `draft_updated_at`, `approved` e `approved_at`.
- **`Narration`** (público): ganha `segments: Segment[] | null` e `format: "segments" | "markdown"`.
- **`ApiErrorCode`**: ganha `AI_NOT_CONFIGURED`, `NARRATION_SEGMENT_COUNT`, `NARRATION_DRAFT_REQUIRED` e `NARRATION_SEGMENTED`.
- **`JobError`**: ganha os códigos do contrato da API (§7).
- **`NarrationApi`**: ganha `saveDraft(id, segments)` e `approve(id)`.
- **Adaptador mock**: espelha tudo isso. O gatilho `#falha:<código>` passa a aceitar os novos códigos.

## 2. Estúdio: `features/narration/OwnerNarrationPanel.tsx`

| Estado | O que aparece |
|---|---|
| Sem narração | Botão "Narrar projeto com IA" (variante `spark`) e o aviso de privacidade (`hint`): *"No plano gratuito do Gemini, o vídeo e o texto enviados podem ser usados pelo Google para melhorar os produtos dele."* O link "escrever à mão" continua só para a narração antiga |
| `processing` | Wave + `Elapsed` (já existem) e a **etapa** em `aria-live="polite"`: "Validando vídeo", "Enviando vídeo ao Gemini", "Processando conteúdo", "Gerando narração", "Validando resposta" ou "Salvando resultado". Sem percentual. O botão de gerar fica desabilitado, e o resto do estúdio continua usável |
| `failed` | `narration_error_message` + "Tentar de novo". O rascunho ou a aprovada anterior continuam visíveis abaixo |
| Com rascunho | `SegmentList` do rascunho, com a etiqueta **"Em revisão"** (`Badge` warning) quando ele difere da aprovada, os avisos por segmento (`hint` + ícone `alert`, por exemplo "Trecho 1: 4,0 palavras/s, rápido demais para a fala") e os botões **Editar**, **Aprovar e publicar narração** (desabilitado durante `processing`) e **Gerar de novo** |
| Editando | `SegmentEditor`: por linha, início e fim (`MM:SS.s`) e o texto. Validação ao sair do campo e ao salvar, com o erro no próprio campo. Botões "Salvar" e "Descartar" (o `ConfirmDialog` de descarte já existe). Sem adicionar ou excluir linhas |
| Aprovada = rascunho | `SegmentList` + a etiqueta "Aprovada em dd/mm hh:mm" |
| Narração antiga (Markdown) | Exatamente como hoje (`Markdown` + `MarkdownEditor` + Piper) |

Outras regras do painel:
- **Sem rascunho**: "Gerar de novo" não pede confirmação. Com rascunho, o `ConfirmDialog` "Substituir a narração em revisão?" se mantém (`NARRATION_EXISTS`).
- **Projeto publicado**: o alerta "Despublique o projeto…" é removido (research R13).
- **Direcionamento**: o campo e o `saveAiContextFirst` não mudam (FR-017).
- **Badge do projeto**: o `lib/badges.ts` não muda. `completed` → "Narração pronta" (Princípio VI).

## 3. Página pública: `routes/projeto.tsx` e `features/narration/NarrationPanel.tsx`

- **`format = "segments"`**:
  - o `NarrationPanel` mostra o texto corrido em parágrafos simples, **não** em Markdown, para que `*` e `_` do texto não virem formatação;
  - a `SegmentList` fica recolhível ("Ver trechos com horário");
  - a etiqueta "Narração IA" continua.
- **Controle de voz**:
  - `Button` `outline` com `aria-pressed` e o ícone `volume`, junto ao vídeo, **desligado por padrão** (Clarificação 2);
  - o rótulo é "Ouvir narração" (desligado) ou "Narração ligada" (ligado);
  - fica oculto se `window.speechSynthesis` não existir ou se não houver nenhuma voz `pt*` depois do `voiceschanged` (com espera máxima de 2 s);
  - nesse caso, o texto continua visível.
- **Componentes**: o `VideoPlayer` passa a expor o elemento `<video>` (ref ou callback) para o `useSyncedNarration`, e os controles nativos não mudam.
- **Destaque**: ligada a narração, o segmento atual fica destacado na `SegmentList` (padrão "destaque de segmento"). Com `prefers-reduced-motion`, o destaque não tem transição.
- **Áudio original**: o áudio do vídeo **não** é silenciado nem alterado.
- **`mediaCoordinator`**: ao dar play num outro vídeo ou áudio da página, a fala é cancelada.
- **Narração antiga (`format = "markdown"`)**: comportamento atual (resumo, "Ler apresentação completa" e "Ouvir voz" se houver `audio_url`).

## 4. `features/narration/useSyncedNarration.ts`

**Entrada**: `(video: HTMLVideoElement | null, segments: Segment[], enabled: boolean)`.

**Saída**: `{ currentIndex: number | null, speaking: boolean, supported: boolean }`.

| Evento | Comportamento |
|---|---|
| `enabled` false → true | Nenhuma fala até o vídeo tocar. Se já estiver tocando, aplica a regra de "entrada" ao segmento atual |
| Vídeo entra no segmento *i* (`start ≤ t < end`) tocando, com `t - start ≤ 1,5 s` | `cancel()` e depois `speak(utterance[i])`, com `lang` `pt-BR`, `voice` = primeira voz `pt-BR` (ou `pt*`), `rate = clamp(palavras ÷ (duração × 2,3), 1,0, 1,3)` e `volume = video.muted ? 0 : video.volume` |
| Pulo para o meio do segmento (`t - start > 1,5 s`) | Silêncio até o próximo segmento |
| `pause`, `seeking`, `ended`, `enabled` → false, desmontagem | `cancel()` |
| `play` depois de pausa | Reavalia a posição (regra de "entrada") |
| `volumechange` | Se estiver falando, `cancel()` e fala de novo o segmento atual com o volume novo, **só** se `t - start ≤ 1,5 s`. Senão, o volume vale a partir do próximo segmento |
| Início do segmento *i+1* com a fala *i* ainda ativa | `cancel()` antes da fala *i+1*. Nunca há duas falas ao mesmo tempo |
| Qualquer momento | Nenhuma chamada de rede |

## 5. Verificações de aceitação da interface

- Teclado: "Ouvir narração" pode ser acionado por `Enter` e por `Space`, e o `aria-pressed` reflete o estado.
- Leitor de tela: a etapa é anunciada por `aria-live`, e os erros de campo usam `aria-describedby`, como no `Field` que já existe.
- Responsividade: o editor funciona em 320 px, empilhando o início, o fim e o texto.
- Visual: comparação com o protótipo nos breakpoints (portão visual). As peças novas (lista e editor de segmentos, controle de voz) precisam de um registro de desvio aprovado na spec, porque não existem no protótipo (Princípio I).
