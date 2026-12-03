<!--
Sync Impact Report
==================
Version change: 2.1.0 → 2.2.0
Bump rationale: MINOR. Material redefinition of the AI-narration format in Principle VI: the narration
becomes a time-segmented script (start → end → text) that is the single source of the displayed text,
with review/approval before visitors see it and an optional synchronized voice synthesized in the
visitor's browser. Not MAJOR: legacy Markdown narrations remain valid and visible until regenerated,
persisted states and the badge table are unchanged, so existing data and features stay compliant.
Origin: decision Q1 = C of specs/006-gemini-narration-integration (FR-041), authorized by the owner
on 2026-12-02.

Modified principles:
  - VI. Conteúdo Separado do Código → narration bullets (format, segmentation, voice, approval)
  - VII. Estúdio Seguro e IA Supervisionada → narration bullet ("apresentação" → "narração";
    approval before publication made explicit)
Added sections: none
Removed sections: none
Unchanged: Principles I–V, Restrições de Arquitetura e Stack, Fluxo de Desenvolvimento e Portões de
Qualidade, Governance

Dependent artifacts to sync (outside this command):
  - specs/006-gemini-narration-integration/plan.md → Constitution Check row VI ⚠ pending (now ✅)
  - specs/001-portfolio-backend, 002-portfolio-frontend: describe the legacy Markdown narration,
    which remains valid; no change required ✅
  - .specify/templates/*: no references to the narration format ✅

Deferred TODOs: none.
-->

# Portfólio Anderson Martins (Nocturne) Constitution

## Core Principles

### I. Fidelidade ao Design Nocturne (INEGOCIÁVEL)

O protótipo `frontendRef/nocturne-prototipo-v2.html` é a **fonte de verdade visual e de
interação** do produto. Toda tela implementada MUST reproduzir o protótipo em layout,
tipografia, cores, espaçamentos, raios, sombras, estados (hover, active, focus, disabled,
loading, empty, error) e microinterações.

- Desvios do protótipo MUST ser intencionais, registrados na spec da feature e aprovados
  antes da implementação. Um "quase igual" é um defeito.
- Telas ou estados que o protótipo não cobre MUST ser derivados dos padrões já existentes nele
  (mesmos tokens, componentes e ritmo), nunca de uma linguagem visual nova.
- O protótipo é referência de design, não código de produção: base64 inline, estado
  simulado (`setTimeout`, upload fictício) e dados de exemplo MUST NOT ir para produção.

**Rationale**: o diferencial do portfólio é um acabamento de design de alto padrão que já
foi validado no rascunho. A consistência só se mantém se o rascunho for tratado como contrato.

### II. Sistema de Design Tokenizado e Componentes Únicos

- Cores, tipografia, raios e sombras MUST vir dos tokens do protótipo (`--bg`, `--surface*`,
  `--ink*`, `--accent*`, `--spark*`, `--success`, `--warning`, `--danger`, `--radius-*`,
  `--shadow-*`, `--font-sans`, `--font-mono`). Valores literais (hex, px de raio, sombras)
  fora da definição de tokens MUST NOT existir no código de componentes.
- Tipografia: **Lexend** para texto e **Geist Mono** para metadados técnicos (tempos,
  tamanhos, datas, prompts). Nenhuma outra família de fontes MUST ser introduzida.
- Semântica de cor fixa: violeta (`--accent`) = ação primária e navegação ativa;
  dourado (`--spark`) = **exclusivo para recursos de IA** (narração, roteiro, geração);
  `--success`/`--warning`/`--danger` = apenas status.
- Cada padrão visual existe como **um único componente** reutilizável (botão, card de projeto,
  chip, badge, panel, field/input, dialog, toast, timeline, page header). Uma variante nova
  MUST ser adicionada ao componente existente, não criada como cópia paralela.
- A escala tipográfica (overline, hero-name, page-title, section-title, card-title, lead,
  body, body-lg, label, mono) MUST ser usada como está; tamanhos avulsos são proibidos.

**Rationale**: tokens e componentes únicos são o que torna o luxo visual sustentável à medida
que o projeto cresce.

### III. Luxo com Propósito: Inovação Controlada

O projeto busca ideias fora da caixa, mas toda ousadia MUST servir ao conteúdo e respeitar
o sistema.

- Ideias novas (efeitos, interações, layouts inéditos) MUST ser propostas na spec com o
  objetivo que atendem e MUST usar apenas tokens e componentes do sistema (ou estendê-los
  conforme o Princípio II).
- Movimento MUST ser sutil e rápido: transições de 150–200 ms para estados, entradas de
  até 500 ms (padrão `fade`/`reveal`), sem animações em loop fora de indicadores de
  processamento (spinner, onda de narração, destaque de segmento).
- `prefers-reduced-motion: reduce` MUST desativar animações e transições.
- Elementos decorativos (ilustração do hero, grids, glows) MUST ser `aria-hidden` e MUST NOT
  competir com o conteúdo principal.
- O tema é escuro ("Nocturne"). Um tema claro, se criado, MUST ser uma redefinição completa
  dos tokens e tratado como feature própria.

**Rationale**: luxo de design vem de contenção e precisão; efeito sem propósito reduz o
caráter profissional.

### IV. Acessibilidade e Responsividade como Requisito

- Conformidade mínima **WCAG 2.2 AA**: contraste de texto ≥ 4.5:1 (≥ 3:1 para texto grande e
  ícones funcionais), navegação completa por teclado, `:focus-visible` com o token `--focus`,
  `Escape` fechando diálogos e menu, foco movido para o primeiro campo ao abrir diálogos.
- Semântica obrigatória: landmarks (`nav`, `main`, `header`), `aria-current` na navegação,
  `aria-label` em botões só com ícone, `role="dialog"` + `aria-modal`, `role="status"`/
  `aria-live` para toasts e progresso.
- Layout MUST funcionar nos breakpoints do protótipo (≤1200, ≤1024, ≤860 px) e em 320 px de
  largura sem rolagem horizontal. Abaixo de 860 px, a sidebar vira menu sobreposto e a barra
  móvel aparece, como no protótipo.
- Idioma da interface: **pt-BR** (`lang="pt-BR"`), com textos revisados e sem placeholders
  de exemplo em produção.

**Rationale**: um portfólio profissional é avaliado por recrutadores em qualquer dispositivo;
falhas de acessibilidade contradizem o nível de qualidade que ele quer demonstrar.

### V. Performance Percebida de Produto Premium

- Metas por página pública (mobile, rede 4G simulada): **LCP ≤ 2.5 s, CLS ≤ 0.1,
  INP ≤ 200 ms**, Lighthouse Performance e Accessibility ≥ 90.
- Fontes MUST carregar com `display=swap` e preconnect; imagens MUST ter dimensões
  declaradas e formatos modernos; o avatar e a ilustração do hero MUST NOT ser embutidos como
  base64 no HTML.
- Vídeos de projeto MUST ser reproduzidos por streaming ou carregamento progressivo, nunca
  baixados inteiros antes de começar, e MUST NOT bloquear a renderização da página.
- Toda operação assíncrona MUST mostrar o estado definido no protótipo (spinner, barra de
  progresso, skeleton, onda de narração) e mensagens de erro acionáveis.

**Rationale**: lentidão destrói a sensação de luxo mais rápido do que qualquer falha visual.

### VI. Conteúdo Separado do Código

- Projetos, experiência, habilidades, certificações, dados pessoais, links sociais e textos
  de páginas MUST vir de uma fonte de dados estruturada (banco ou arquivos de conteúdo), não
  escritos dentro dos componentes.
- O modelo de projeto MUST suportar, no mínimo: id/slug, ícone, título, descrição, stack,
  status de upload (`empty`, `uploading`, `ready`, `failed`), metadados de vídeo (arquivo,
  tamanho, duração) e status da narração por IA (`pending`, `processing`, `completed`,
  `failed`).
- A narração por IA MUST ser um **roteiro técnico segmentado por horários**
  (`início → fim → texto`), gerado a partir do vídeo, do contexto do projeto e do direcionamento
  do proprietário, explicando o propósito e o funcionamento da aplicação, sem narrar cliques.
- Os segmentos são a **fonte única** da narração: o texto corrido exibido MUST ser derivado da
  junção dos segmentos, na ordem, e MUST NOT ser gerado ou editado à parte.
- A narração MUST passar por revisão e **aprovação** do proprietário. O visitante MUST ver apenas
  a versão aprovada; gerações e edições ainda não aprovadas MUST NOT substituir o que está publicado.
- A **voz** é complementar e opcional: quando existir, MUST ser sincronizada com os horários dos
  segmentos, MUST começar desligada e só ser ligada pelo visitante, e MUST NOT acionar serviços de
  IA durante a reprodução.
- Narrações antigas em Markdown (anteriores à 2.2.0) continuam válidas e visíveis até serem
  regeradas.
- Os badges de status MUST ser **derivados** dos estados persistidos, nunca guardados como texto,
  por uma regra única no frontend, com esta correspondência:

  | Estado persistido | Badge |
  |-------------------|-------|
  | `status = draft` | Rascunho |
  | `status = published` | Publicado |
  | `upload_status = uploading` | Processando |
  | `upload_status = ready` | Vídeo pronto |
  | `upload_status = failed` | Falha no upload |
  | `narration_status = processing` | Gerando |
  | `narration_status = completed` | Narração pronta |
  | `narration_status = failed` | Falha na narração |

  A precedência e a coexistência dos badges são definidas no contrato da API da feature vigente.
  Visitantes só veem badges derivados de dados públicos.

**Rationale**: o dono do portfólio precisa atualizar o conteúdo pelo estúdio sem deploy, e
regras de status duplicadas geram telas inconsistentes.

### VII. Estúdio Seguro e IA Supervisionada

- A área de estúdio (criar projeto, enviar vídeo, gerar e editar narração) é **restrita**:
  sem cadastro público; contas só criadas pelo administrador. Visitantes MUST NOT ver ou
  acionar controles de edição.
- Autenticação e autorização MUST ser validadas no servidor; segredos (chaves de IA, banco,
  storage) MUST NOT chegar ao cliente nem ao repositório.
- Uploads de vídeo MUST:
  - ser enviados por `multipart/form-data`, com indicador de progresso no frontend;
  - ser validados no servidor quanto a formato, tamanho, duração e integridade, com limites
    **configuráveis por variáveis de ambiente**. Os limites iniciais são **MP4, até 500 MB e até
    600 segundos**;
  - ter tratamento de falhas, remoção segura de arquivos incompletos e permitir repetir um envio
    que falhou;
  - ficar no storage configurado (inicialmente local, em `D:\portifolio\video`).

  A retomada parcial de uploads interrompidos **não é obrigatória**, e protocolos adicionais de
  transferência MUST NOT ser introduzidos sem emenda.
- O formulário de contato, quando existir, MUST ter validação e proteção contra spam.
- A narração por IA usa um **prompt de sistema definido pela equipe**, que o usuário não edita.
  O proprietário pode informar o direcionamento técnico de cada projeto, tratado como dado e sem
  substituir o prompt de sistema. Toda narração gerada MUST poder ser revisada, editada ou
  regerada, MUST ser aprovada pelo proprietário antes de ficar visível ao visitante, e MUST ser
  identificada visualmente como IA (tag dourada "Narração IA").

**Rationale**: o estúdio é a única superfície de escrita do sistema, e a narração por IA fala
em nome do autor; os dois exigem controle explícito.

## Restrições de Arquitetura e Stack

- **Escopo do produto** (derivado do protótipo): site público com Início, Projetos (lista com
  filtro por tecnologia e página de detalhe), Experiência, Habilidades, Certificações, Sobre e
  Contato; mais o estúdio autenticado para gerenciar projetos, vídeos e narrações.
- **Stack em aberto**: frameworks, hospedagem, banco e provedor de IA são decididos no
  `/speckit-plan` de cada feature, desde que cumpram esta constituição. A escolha MUST
  permitir tokens como CSS custom properties e rotas com URL própria por página e por projeto.
- **Indexação e prévia de links**: as páginas públicas MUST ter título e descrição por rota e o
  documento inicial MUST trazer os metadados do site (título, descrição e imagem de prévia), para
  que qualquer link compartilhado mostre o cartão do portfólio. A renderização no servidor ou a
  pré-renderização (prévia de link por projeto e indexação sem JavaScript) é **opcional** até
  existir a feature de infraestrutura de produção, na qual MUST ser reavaliada.
- Dependências novas MUST ser justificadas no plano (o que resolvem e por que o sistema
  atual não resolve). Bibliotecas de UI com tema próprio (que imponham outra linguagem
  visual) MUST NOT ser adotadas.
- Ícones seguem o padrão do protótipo: traço de 1.75, `currentColor`, viewBox 24, cantos
  arredondados. Um pacote de ícones só é aceito se mantiver esse estilo.

## Fluxo de Desenvolvimento e Portões de Qualidade

Toda feature segue o fluxo Spec Kit (`specify → clarify → plan → tasks → implement`) e só é
considerada pronta quando passa em todos os portões abaixo:

1. **Portão visual**: comparação lado a lado com o protótipo em 1440 px, 1024 px e 375 px,
   cobrindo todos os estados da tela. Divergência não registrada na spec bloqueia o merge.
2. **Portão de tokens**: nenhuma cor, fonte, raio ou sombra literal fora dos tokens; nenhum
   componente duplicado.
3. **Portão de acessibilidade**: verificação automatizada (por exemplo, axe) sem violações
   sérias ou críticas, mais um teste manual de navegação por teclado.
4. **Portão de performance**: metas do Princípio V verificadas nas páginas afetadas.
5. **Portão funcional**: testes automatizados para regras de negócio (status de projeto,
   autorização do estúdio, validação de upload e de formulários) e fluxos críticos de ponta a
   ponta (navegar, abrir projeto, login, upload, gerar narração).

O "Constitution Check" do `plan.md` MUST listar cada princípio com a forma de atendê-lo, ou a
justificativa de exceção aprovada.

## Governance

- Esta constituição prevalece sobre qualquer outra prática, guia ou preferência do projeto.
  Em conflito com uma spec ou plano, a constituição vence até ser emendada.
- **Emendas**: propostas via `/speckit-constitution`, com o motivo, o impacto nas specs e
  planos existentes e o plano de migração. Mudanças no protótipo de referência que alterem
  tokens ou padrões MUST ser acompanhadas de uma emenda ao Princípio I ou II, se necessário.
- **Versionamento semântico**: MAJOR para remoção ou redefinição incompatível de princípios;
  MINOR para princípio ou seção nova ou expansão material; PATCH para clarificações e
  redação.
- **Conformidade**: toda revisão de código e todo `/speckit-analyze` MUST verificar aderência
  aos princípios. Exceções MUST ser registradas na seção "Complexity Tracking" do plano, com
  justificativa e prazo de remoção.

**Version**: 2.2.0 | **Ratified**: 2026-11-27 | **Last Amended**: 2026-12-02
