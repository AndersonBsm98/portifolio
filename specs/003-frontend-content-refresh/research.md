# Research: Refinamento de conteúdo e do player do portfólio

**Feature**: `003-frontend-content-refresh` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md)

Levantamento feito no código atual de `frontend/` (feature 002 implementada) e no gerador de capas do backend
(somente leitura). Nenhum item ficou como NEEDS CLARIFICATION.

## R1. De onde vem a proporção do vídeo

**Decision**: usar as dimensões naturais da **capa** (`naturalWidth`/`naturalHeight` quando a imagem carrega).
Sem capa, usar `videoWidth`/`videoHeight` do evento `loadedmetadata` do `<video>`. Até ter um dos dois, vale
16:9.

**Rationale**: o backend gera a capa com `scale=1280:-2`
(`backend/app/integrations/ai/media_processor.py:119`), que mantém a proporção do vídeo (±1 px pelo
arredondamento para número par). A capa já é baixada antes do play, então o formato é conhecido sem baixar
vídeo e sem nova chamada. A API não expõe largura e altura (`frontend/app/api/types.ts`), e a spec proíbe
mudar backend e contrato (FR-010, FR-030).

**Alternatives considered**:
- Novo campo `width`/`height` na API: mais preciso, mas viola FR-030.
- Carregar só os metadados do vídeo (`preload="metadata"`) antes do play: baixa bytes do vídeo para cada
  visitante e muda o comportamento de `preload="none"` exigido pelo Princípio V e pela 002 (FR-016 de lá).

## R2. Como o frame se adapta à proporção

**Decision**: o `.frame` do `VideoPlayer` recebe a proporção como custom property (`--frame-ratio`, número
`largura / altura`) e um modificador `frame--fit`. Regras:

- `aspect-ratio: var(--frame-ratio)`;
- `width: min(100%, calc(var(--frame-max-h) * var(--frame-ratio)))`, com
  `--frame-max-h: calc(100svh - <margem do layout>)`, definido uma vez no `VideoPlayer.css`;
- `margin-inline: auto` para centralizar;
- capa com `object-fit: contain` (com o frame na proporção certa, não sobra faixa; antes de a proporção
  chegar, nada é cortado);
- o `<video>` continua com `object-fit: contain`.

O valor é limitado a 0,25–4 (de 9:36 a 36:9) para não gerar um frame degenerado com dados ruins.

**Rationale**: um único componente, sem cópia paralela (Princípio II), só CSS e um estado no componente.
`min(100%, altura máxima × proporção)` resolve vertical, quadrado e horizontal com a mesma regra: horizontal
fica limitado pela largura, vertical pela altura da janela. `svh` evita o salto da barra do navegador móvel.

**Alternatives considered**:
- Classes fixas por formato (`--vertical`, `--square`): não cobrem 4:3, 21:9 etc., e ainda distorcem ou
  sobram faixas.
- Biblioteca de player: dependência nova sem necessidade (FR-031).

## R3. Deslocamento de layout (CLS) na troca de formato

**Decision**: a capa passa de `loading="lazy"` para carregamento imediato na página de projeto (ela já está
na primeira dobra) e a proporção é aplicada no `onLoad`. A troca acontece no máximo uma vez, antes do play.
Durante a reprodução, a proporção não muda mais (FR-011). Para projetos sem capa, a proporção vinda do vídeo
só é aplicada depois do play, por ação do visitante. O CLS da página de projeto com vídeo vertical é medido no
quickstart (meta ≤ 0,1, Princípio V e SC-004).

**Rationale**: o deslocamento só atinge o que está abaixo do player (painel "Detalhes do projeto" e
especificação técnica). Com a capa carregando cedo, a troca acontece perto da primeira pintura.
Deslocamentos que acontecem até 500 ms após interação do usuário não contam para o CLS.

**Alternatives considered**: esconder o frame até a capa carregar. Isso apenas troca o salto por um espaço
vazio e piora o LCP.

**Contingência**: se a medição passar de 0,1, o frame reserva uma altura fixa (a mesma de um 16:9 na coluna)
e o vídeo vertical é centralizado dentro dela, com o fundo do frame. Essa variante é registrada como desvio
na spec antes de ser usada.

## R4. Onde o ajuste vale

**Decision**: o ajuste fica no `VideoPlayer` e vale para todo lugar onde ele aparece: página pública do
projeto e o player do estúdio (`VideoUploader`, estado "vídeo pronto"). O frame de progresso do envio
(`VideoUploader`, linha 85) e o skeleton da página de projeto (`projeto.tsx`, linha 38) ficam 16:9.

**Rationale**: o componente é único (Princípio II). O dono vê no estúdio o mesmo formato que o visitante
verá. No envio e no skeleton ainda não existe vídeo para medir.

## R5. Descrição da Home em até três linhas

**Decision**: aumentar a largura máxima só do `.lead` dentro do hero (`.hero__text`) e do próprio
`.hero__text`, para a descrição caber em 3 linhas a 1440 px. Hoje `.lead` tem `max-width: 580px` com
fonte de 20 px. Os 216 caracteres do novo texto dariam cerca de 4 linhas. O valor exato é medido na
implementação (altura do parágrafo ÷ altura de linha ≤ 3 a 1440 px), sem mudar fonte nem tamanho. A
regra vale só acima de 1200 px; abaixo, o texto quebra livremente (sem truncar).

**Rationale**: mudar a escala tipográfica é proibido (Princípio II). A largura é o único ajuste que mantém
fonte e ritmo. A ilustração do hero é decorativa (`aria-hidden`) e fica atrás do texto; a medição confirma
que não sobrepõe o texto.

**Desvio registrado**: largura do texto do hero maior que a do protótipo, aprovado pela própria spec (FR-002,
"até três linhas").

**Alternatives considered**: encurtar o texto (o texto é do proprietário e não pode mudar) e reduzir a fonte
(proibido).

## R6. Título profissional maior

**Decision**: manter o `.hero-role` como está, com o texto "Engenheiro de Dados • Engenheiro de Software".
Em 36 px ele quebra em duas linhas a 1440 px. O espaço antes do `•` é inseparável (U+00A0), para que o
separador fique no fim da primeira linha e a segunda comece em "Engenheiro de Software".

**Rationale**: não muda a escala tipográfica. A quebra fica previsível em todas as larguras.

## R7. Seis competências na grade

**Decision**: `.comp` passa de 4 para 3 colunas no desktop (2 linhas de 3). Os pontos de quebra existentes
continuam: 2 colunas a ≤ 1024 px e 1 coluna no menor breakpoint. Ícones, todos já existentes no mapa:

| Competência | Ícone |
|-------------|-------|
| Engenharia e modelagem de dados | `layers` |
| Bancos de dados | `database` |
| Cloud Computing — Azure | `cloud` |
| Arquitetura de software | `network` |
| Qualidade e testes de software | `check` |
| Escalabilidade de soluções | `bar` |

**Rationale**: com 4 colunas, 6 itens ficariam 4 + 2, desalinhado. 3 colunas mantêm o mesmo componente e o
mesmo divisor entre itens.

**Desvio registrado**: 3 colunas em vez de 4, decorrente do número de competências pedido.

## R8. Experiência e formação na linha do tempo

**Decision**: dois blocos na página de Experiência, cada um com um título de seção (`section-title`) e a
mesma linha do tempo `.tl`:

1. **Experiência profissional**: INFO4.
2. **Formação**: UNOPAR, Serratec, Inglês.

O item ganha `kind` (`work` | `education`) e `location?`. Dentro de cada bloco, ordem cronológica reversa;
"Inglês", sem data de início informada, fica por último. Só a INFO4 tem `current: true` (destaque violeta
existente).

**Rationale**: cumpre FR-018 (distinguir) e FR-019 (ordem) sem componente novo. Misturar tudo numa única linha
do tempo colocaria a UNOPAR (set. 2026) acima do emprego atual, e o destaque "atual" ficaria ambíguo com dois
itens em andamento.

**Alternatives considered**: rótulo "Formação" em cada item numa única linha (ordem confusa, como acima) e
página nova de formação (fora do escopo).

## R9. Certificações: mês, ano e tipo

**Decision**: em `certifications.json`, o campo `year` passa a se chamar `issued` (texto curto, por exemplo
"jul. 2026") e ganha `type` (texto: "Certificação profissional" ou "Knowledge Badge"). O card exibe
`instituição · tipo` e a data em `mono`, como hoje. `site.certificationsLead` sai do conteúdo; o
`PageHeader` já aceita `lead` ausente.

**Rationale**: o campo `year` não comporta mês. Trocar o nome evita um campo com significado errado. Data em
`mono` segue o Princípio II (metadados técnicos em Geist Mono).

## R10. Link de formação interno na página Sobre

**Decision**: o link "Formação · UNOPAR" aponta para `/experiencia`. Para isso:

- `LinkRow` trata URLs que começam com `/` como navegação interna (link do roteador, mesma aba, sem ícone
  "externo" e sem "(abre em nova aba)");
- `check-content.mjs` aceita, só em `about.links[].url`, caminho interno começando com `/` e que exista nas
  rotas públicas (`/`, `/projetos`, `/experiencia`, `/habilidades`, `/certificacoes`, `/sobre`, `/contato`).

Ícone do link: `book`.

**Rationale**: o proprietário não forneceu URL externa da UNOPAR, e a spec proíbe inventar uma. Abrir uma rota
interna em nova aba seria estranho e quebraria a navegação do SPA.

## R11. Metadados do site

**Decision**: atualizar em `frontend/index.html` a `meta description` e a `og:description`, e em
`site.json` o campo `description`, para o novo título e a nova descrição. O título do site ("Anderson
Martins — Portfólio") fica igual. `og.png` não muda.

**Rationale**: o `usePageMeta` volta para a `meta description` do `index.html` quando a página não define
uma própria (`frontend/app/lib/usePageMeta.ts:39`). Robôs que não executam JavaScript leem o `index.html`.
Hoje os dois dizem só "Engenheiro de Dados".

## R12. Placeholders e portão de conteúdo

**Decision**: o `social.json` perde a entrada `site` (`example.com`). O tipo `SocialKind` mantém `site`, porque
o portão continua aceitando um site real no futuro. A lista de bloqueio do `check-content.mjs` ganha
"Bacharelado em Sistemas", "Sistemas de Informação", "Grafana" e "Great Expectations". O e-mail
`contato@example.com` já é barrado pela entrada `example.com`.

**Rationale**: impede que os textos antigos voltem por engano. O build de produção falha se algum deles
reaparecer.

## R13. Testes

**Decision**:

- `tests/e2e/us1-navegacao.spec.ts:31` confere "Engenheiro de Dados" com `exact: true`: atualizar para o novo
  título.
- `tests/e2e/us2-projeto-publico.spec.ts`: novos casos de proporção (vertical, quadrado, horizontal), antes e
  depois do play, em 1440 e 375 px.
- Novo `tests/e2e/us7-conteudo.spec.ts`: Home, Experiência, Habilidades, Certificações, Sobre, Contato e
  barra lateral com o conteúdo novo e os destinos dos links.
- Novo teste unitário da função de proporção (`frameRatio`: limites 0,25–4, entradas inválidas → 16:9).
- Mock: o seed passa a mapear um projeto publicado para uma capa e um vídeo verticais e outro para quadrados
  (`public/mock-media/sample-vertical.{jpg,mp4}` e `sample-square.{jpg,mp4}`, gerados com FFmpeg a partir do
  `sample.mp4`). Isso muda só o adaptador mock, eliminado do build `http`.

**Rationale**: hoje o único arquivo de mídia do mock é 640×360 (16:9). Sem formatos diferentes, a Fase 2 não
pode ser testada sem o backend.

## R14. Dependências

**Decision**: nenhuma dependência nova (FR-031). Tudo é CSS, um estado no componente e conteúdo JSON.
