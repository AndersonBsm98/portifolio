# Contrato de UI: frame do vídeo adaptado à proporção

**Feature**: `003-frontend-content-refresh` | **Date**: 2026-11-30
**Componente**: `frontend/app/features/media/VideoPlayer.tsx` (+ `VideoPlayer.css`)

## Props

Sem mudança: `title`, `videoUrl`, `thumbnailUrl?`, `durationSeconds?`, `fileName?`, `onMediaExpired?`. Quem
usa o componente (`routes/projeto.tsx`, `features/upload/VideoUploader.tsx`) não muda a chamada.

## Função pura `frameRatio(width, height)`

Entrada: dimensões em pixels (números). Saída: `largura / altura`.

| Entrada | Saída |
|---------|-------|
| 1280 × 720 | 1,777… |
| 720 × 1280 | 0,5625 |
| 1080 × 1080 | 1 |
| razão < 0,25 ou > 4 | limitada a 0,25 ou 4 |
| 0, negativo, `NaN`, `Infinity` | 16 / 9 |

## Comportamento

| Situação | Resultado esperado |
|----------|--------------------|
| Antes de conhecer a proporção | Frame 16:9, como hoje |
| Capa carregada | Frame passa à proporção da capa, uma vez, antes do play |
| Sem capa, após o play | Frame passa à proporção do vídeo ao ler os metadados |
| Durante a reprodução | Tamanho não muda |
| Vídeo vertical, desktop | Altura do frame ≤ altura visível da janela menos a margem do layout; frame centralizado |
| Vídeo horizontal | Frame ocupa a largura da coluna, como hoje |
| Qualquer formato, 320 px | Sem rolagem horizontal |
| Capa e vídeo | Nunca esticados nem cortados (`object-fit: contain`) |

## Marcação

- `.frame.frame--fit` com `style="--frame-ratio: <número>"` e `data-ratio="<número com 3 casas>"`, usado nos
  testes.
- A capa (`.frame__cover`) carrega imediatamente (sem `loading="lazy"`), com `decoding="async"`.
- Nada muda em acessibilidade: o botão de play, os rótulos, as pílulas de duração e nome do arquivo e o
  `<video controls>` continuam iguais.

## Fora deste contrato

O frame de progresso do envio (`VideoUploader`) e o skeleton da página de projeto continuam 16:9 fixo.
