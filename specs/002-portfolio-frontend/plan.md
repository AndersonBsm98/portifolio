# Implementation Plan: Frontend do Portfólio Nocturne (V1)

**Branch**: `002-portfolio-frontend` | **Date**: 2026-11-28 | **Spec**: [spec.md](./spec.md) | **Constituição**: v2.1.0

**Input**: spec `specs/002-portfolio-frontend/spec.md` + briefing técnico "NOCTURNE — Arquitetura
Frontend V1" (seções 1–22), fornecido pelo proprietário em 2026-11-28.

**Note**: Status **decisões PF-01 a PF-06 aprovadas pelo proprietário em 2026-11-28** (registro no
[§12](#12-decisões)). Nada foi implementado. O protótipo, o backend, o contrato e a
constituição não foram alterados.

## Summary

O frontend é uma **aplicação de página única (SPA) em React + TypeScript sobre Vite**, com **React
Router v7 em modo biblioteca**:

- **Renderização**: só no navegador, como o protótipo (PF-02, decisão do proprietário). O build gera
  arquivos estáticos e não há renderização em Node. URLs limpas por página e por projeto. A prévia
  de link por projeto fica fora da V1, como a Constituição v2.1.0 permite (renderização no servidor
  opcional até a feature de infraestrutura de produção).
- **Identidade visual**: o CSS do protótipo é portado quase literalmente (tokens em custom
  properties, classes e breakpoints do protótipo, um arquivo CSS por componente), com ícones
  próprios do protótipo e animações em CSS. Tailwind, Motion e Lucide foram avaliados e **não
  adotados** (research §3–5).
- **Estúdio integrado**: sem painel separado. Com sessão, as mesmas rotas mostram o diálogo "Novo
  projeto", a edição em "Detalhes do projeto", o envio de vídeo com progresso real (XHR), o
  direcionamento técnico (`ai_context`), "Narrar projeto com IA" com polling de 3 s, o editor de
  Markdown da apresentação e da especificação técnica, o áudio opcional e publicar, despublicar e
  excluir.
- **Integração**: um cliente HTTP central sobre `fetch` (URL base por ambiente, Bearer, envelope de
  erro, 401 centralizado), com um **adaptador mock** trocável por variável de ambiente para o
  desenvolvimento paralelo.
- **Segurança**: token em memória + `sessionStorage` (P-05), CSP restritiva, Markdown sem HTML,
  ícones por mapa fechado, sem scripts de terceiros.
- **Testes**: Vitest + Testing Library; Playwright para E2E (mock e backend real), axe, comparação
  visual com o protótipo e medição do início do vídeo.

## Technical Context

**Language/Version**: TypeScript 5.x (modo `strict`), Node.js 24 LTS (v24.21.0 instalado).

**Primary Dependencies** (avaliação em [research §1](./research.md#1-avaliação-da-stack-proposta-no-briefing)):
- runtime: `react`, `react-dom`, `react-router` v7 (modo biblioteca, só roteamento no cliente),
  `react-markdown`, `remark-gfm`;
- desenvolvimento: `typescript`, `vite`, `vitest`, `@testing-library/react`, `jsdom`,
  `@playwright/test`, `@axe-core/playwright`, `lighthouse` (CLI, só para medição).

Não adotados: Tailwind CSS (PF-01 aprovada), Motion, Lucide React, Axios, gerenciador de estado
global, biblioteca de player, MSW.

**Storage**: nenhum no frontend. Sessão em memória + `sessionStorage`. Conteúdo estático em
arquivos JSON versionados. Tudo de projetos vem da API.

**Testing**: Vitest (unidade e componentes), Playwright (E2E mock e real, a11y, visual, medição de
vídeo), testes de contrato contra o backend local.

**Target Platform**: navegadores atuais (Chrome, Edge, Firefox, Safari, incluindo iOS e Android),
de 320 px a 1440 px+. Entrega por arquivos estáticos (qualquer servidor de arquivos com *SPA
fallback*). Node.js 24 só para desenvolvimento, build e testes.

**Project Type**: aplicação web (`frontend/` consumindo `backend/` por REST).

**Performance Goals**: LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms em mobile 4G; Lighthouse Performance e
Accessibility ≥ 90; vídeo começa a tocar em < 3 s após o play (p95). São **metas a medir**
(quickstart §6).

**Constraints**: fidelidade ao protótipo (Princípio I), zero valores literais fora dos tokens,
WCAG 2.2 AA, pt-BR, sem segredos no cliente, contrato REST imutável, sem infraestrutura de
produção, sem painel administrativo, sem sincronização áudio/vídeo.

**Scale/Scope**: 8 rotas + 404, ~25 componentes, até 50 projetos, 1 proprietário, até 1.000 visitas
por dia.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio / regra | Como o plano atende | Status |
|-------------------|---------------------|--------|
| **I. Fidelidade ao design** | CSS e classes do protótipo portados; telas e estados novos derivados dos componentes existentes; desvios DV-01–DV-14 registrados na spec; portão visual automatizado (quickstart §5); protótipo intocado e usado só como referência das capturas | ✅ |
| I. Dados simulados fora de produção | Mock só com `VITE_API_MODE=mock`, eliminado do build de produção; mídia de exemplo só em `public/mock-media/` no modo mock; lista de bloqueio de textos de exemplo no build (content-schema) | ✅ |
| **II. Tokens e componentes únicos** | `tokens.css` com todos os tokens do protótipo; `check:tokens` falha o build com literais; Lexend e Geist Mono só; escala tipográfica do protótipo como classes; dourado só em IA; um componente por padrão (§4), variantes novas no mesmo componente (ex.: `Button` variante `danger`) | ✅ |
| **III. Inovação controlada e movimento** | Animações do protótipo em CSS (150–200 ms, entradas ≤ 500 ms), loops só em spinner e onda; `prefers-reduced-motion` desliga tudo; ilustração e grades `aria-hidden`; nenhuma ideia visual nova além das derivadas | ✅ |
| **IV. Acessibilidade e responsividade** | Landmarks, `aria-current`, `aria-label`, diálogos com foco preso e `Escape`, `aria-live` em toasts e progresso, `:focus-visible` com `--focus`; breakpoints 1200/1024/860 e 320 px testados; `lang="pt-BR"`; axe + roteiro de teclado | ✅ |
| **V. Performance** | Bundle inicial pequeno, divisão por rota e CSS do layout no documento (LCP), dimensões declaradas (CLS), fontes com `preconnect` + `swap`, avatar e hero como arquivos (sem base64), `preload="none"` + capa, streaming com Range do backend; medição Lighthouse e de início do vídeo | ✅ |
| V. Estados assíncronos | Spinner, progresso, skeleton, onda dourada e erros acionáveis mapeados (data-model §4–5, api-consumption §3) | ✅ |
| **VI. Conteúdo separado do código** | Projetos da API; demais conteúdos em JSON validados (content-schema); badges derivados por regra única (data-model §2) igual ao contrato §2.5; visitante só com badges de dados públicos | ✅ |
| VI. Narração em Markdown, revisável, áudio opcional, sem sincronia | Painel "Narração IA" com Markdown seguro, editor com pré-visualização, regerar com confirmação, áudio opcional; sem trechos temporais | ✅ |
| **VII. Estúdio seguro** | Sem cadastro; controles só com sessão confirmada por `/auth/me`; autorização sempre do backend; sem segredos no cliente; upload multipart com progresso, validação prévia e "tentar de novo"; prompt do sistema somente leitura e `ai_context` como dado; tag dourada "Narração IA" em toda apresentação | ✅ |
| VII. Tag "Narração IA" | O briefing §11 pedia "NARRADO POR IA". O proprietário decidiu **manter "Narração IA"** (PF-03) | ✅ |
| VII. Contato com antispam | Sem formulário na V1 (DV-08) | ✅ N/A |
| Restrições: tokens como custom properties e URL própria | CSS com custom properties; React Router com URL limpa por página e por projeto (UUID) | ✅ |
| Restrições: **indexação e prévia de links** (v2.1.0) | Título e descrição por rota no cliente; `index.html` com título, descrição e Open Graph do site; `sitemap.xml` estático. Renderização no servidor não adotada (PF-02), o que a v2.1.0 torna opcional até a feature de infraestrutura de produção, quando será reavaliada | ✅ |
| Restrições: dependências justificadas, sem UI de tema próprio | Cada dependência justificada no research §1–14; nenhuma biblioteca de UI ou player com tema | ✅ |
| Restrições: ícones traço 1.75 | Mapa de caminhos do protótipo num único `Icon` | ✅ |
| Portões de qualidade 1–5 | Comandos e critérios no quickstart §5–6 | ✅ |

**Resultado (pré-pesquisa)**: aprovado. **Reavaliação pós-design (Phase 1, revisada após as
decisões de 2026-11-28)**: aprovado, sem exceções, após a emenda da constituição para a **v2.1.0**
(2026-11-28, finding C1 do `/speckit-analyze`), que tornou opcional a renderização no servidor até a
feature de infraestrutura de produção. Os artefatos não introduziram componente
duplicado, valor literal, dependência sem justificativa nem alteração de contrato.

## Project Structure

### Documentation (this feature)

```text
specs/002-portfolio-frontend/
├── spec.md
├── plan.md                    # este arquivo
├── research.md                # Phase 0: decisões e lacunas do contrato
├── data-model.md              # Phase 1: tipos, badges, ações, máquinas de estado
├── quickstart.md              # Phase 1: execução local e validação
├── contracts/
│   ├── routes.md              # rotas, metadados, superfícies do proprietário, variáveis de ambiente
│   ├── api-consumption.md     # funções do cliente → endpoints, erros → mensagens
│   └── content-schema.md      # esquema dos arquivos de conteúdo
├── checklists/requirements.md
└── tasks.md                   # Phase 2 (/speckit-tasks — NÃO criado agora)
```

### Source Code (repository root)

```text
frontend/
├── app/
│   ├── main.tsx                    # ponto de entrada: providers + roteador
│   ├── App.tsx                     # layout (sidebar + main) e tabela de rotas (contracts/routes.md)
│   ├── routes/
│   │   ├── inicio.tsx              # /
│   │   ├── projetos.tsx            # /projetos
│   │   ├── projeto.tsx             # /projetos/:id
│   │   ├── experiencia.tsx  habilidades.tsx  certificacoes.tsx  sobre.tsx  contato.tsx
│   │   └── not-found.tsx           # * (404)
│   ├── styles/
│   │   ├── tokens.css              # :root do protótipo (única fonte de valores)
│   │   └── base.css                # reset, escala tipográfica, utilitários, keyframes, reduced-motion
│   ├── components/
│   │   ├── ui/                     # Button, Badge, Chip, Panel, Field, Dialog, Toast, PageHeader,
│   │   │                           # Icon, Skeleton, Progress, SectionLink (cada um com seu .css)
│   │   └── layout/                 # Sidebar, MobileBar, Corner, UserPill
│   ├── features/
│   │   ├── auth/                   # SessionProvider, LoginDialog, useSession
│   │   ├── projects/               # ProjectCard, ProjectGrid, Filters, NewProjectDialog,
│   │   │                           # ProjectDetailsPanel, ProjectActions, TechnicalSpecPanel
│   │   ├── upload/                 # VideoUploader, useUpload
│   │   ├── narration/              # NarrationPanel, NarrationEditor, AudioPlayer, usePolling
│   │   ├── media/                  # VideoPlayer, mediaCoordinator
│   │   └── markdown/               # Markdown (render seguro), MarkdownEditor (editar/pré-visualizar)
│   ├── api/
│   │   ├── types.ts                # tipos do contrato (data-model §1)
│   │   ├── http.ts                 # fetch central, ApiError, 401
│   │   ├── upload.ts               # XHR com progresso e abort
│   │   ├── auth.ts  projects.ts  narration.ts  media.ts
│   │   ├── index.ts                # escolhe http ou mock por VITE_API_MODE
│   │   └── mock/                   # adaptador mock + dados iniciais
│   ├── lib/                        # badges.ts, actions.ts, validation.ts, format.ts, errors.ts
│   └── content/                    # *.json (contracts/content-schema.md)
├── index.html                      # título, descrição e Open Graph do site, CSP, fontes
├── public/                         # hero.svg, avatar.webp, og.png, curriculo.pdf, robots.txt,
│                                   # sitemap.xml, favicon, mock-media/
├── scripts/check-tokens.mjs        # portão de tokens (sem dependência)
├── tests/
│   ├── unit/                       # Vitest
│   ├── e2e/                        # Playwright (mock e real)
│   ├── a11y/  visual/  contract/  perf/
├── .env.example
├── package.json  tsconfig.json  vite.config.ts  playwright.config.ts
└── README.md
```

**Structure Decision**: aplicação web com `frontend/` separado do `backend/` já existente. A
organização segue as responsabilidades pedidas no briefing §18: `components/ui` (padrões visuais
únicos), `components/layout` (navegação), `features/*` (um diretório por área funcional, com os
componentes e hooks daquela área), `api/` (toda a comunicação HTTP, isolada dos componentes) e
`lib/` (regras puras e testáveis). `frontendRef/` não é tocado.

## 1. Arquitetura técnica

```text
 Navegador (SPA servida como arquivos estáticos)
 ┌─────────────────────────────────────────────┐
 │ React · React Router (History API)           │
 │  SessionProvider · ToastProvider             │
 │  rotas → features → components/ui            │
 │  api/index ── http.ts (fetch) ── upload.ts   │
 │        └─── mock/ (só VITE_API_MODE=mock)    │
 └───────────────┬──────────────────────────────┘
                 │ REST (Bearer só no modo proprietário)
                 ▼
     Backend FastAPI (http://localhost:8000)
     /media/... (Range, URLs assinadas) ──► <video>/<audio>/<img>
```

- Toda a interface é montada no navegador a partir dos dados da API e dos arquivos de conteúdo,
  como no protótipo.
- Sem sessão, as páginas usam as leituras públicas. Com sessão confirmada, as mesmas páginas usam as
  leituras com Bearer (visão privada) e mostram os controles.

## 2. Componentes únicos (Princípio II)

| Componente | Origem no protótipo | Variantes |
|------------|---------------------|-----------|
| `Button` | `.btn` | `primary`, `outline`, `ghost`, `sm`, `block`, `loading` (spinner), **`danger`** (nova, para Excluir: texto `--danger`, fundo transparente), **`spark`** (nova, para "Narrar projeto com IA": ícone de raio dourado sobre o botão primário) |
| `Badge` | `.badge` | `neutral`, `success`, `warning`, `danger`, `spark` |
| `Chip` | `.chip` | estático, `btn` (filtro, `is-on`), **removível** (nova, no editor de tecnologias) |
| `Panel` | `.panel` | padrão, `upload`, `upload--empty` (com estado de arraste ativo e de erro) |
| `Field` | `.field`, `.input`, `.hint` | input, textarea, contador, `is-err`, somente leitura (`promptbox`) |
| `Dialog` | `.veil`, `.dialog` | login, novo projeto, confirmação (com botão `danger` quando destrutivo) |
| `Toast` | `.toast` | sucesso, **erro** (ícone `alert` com `--danger`), aviso |
| `PageHeader` | `.phead` | com badges e com barra de ações (proprietário) |
| `ProjectCard` | `.pcard`, `.pcard--new` | público, proprietário (2 badges), novo |
| `Icon` | mapa `I` | todos os ícones do protótipo |
| `Skeleton`, `Progress`, `Wave` | `.sk`, `.progress`, `.wave` | — |

## 3. Navegação

- Rotas e metadados em [contracts/routes.md](./contracts/routes.md). Links internos com o
  componente de link do roteador (navegação sem recarregar), mantendo as classes `.nav__item`.
- Sidebar fixa acima de 860 px; abaixo, barra móvel + sidebar sobreposta (`.side.is-open`), com
  foco preso no menu aberto, `Escape` e fechamento ao navegar.
- Ao trocar de rota: rolagem ao topo, foco no `<main>` (anunciando o título da página) e `reveal`.
- Navegação bloqueada com confirmação quando há alterações não salvas ou envio em andamento
  (bloqueador do roteador + `beforeunload`).

## 4. Fluxo de autenticação

1. "Entrar" → `LoginDialog` (Usuário, Senha; DV-01) → `auth.login`.
2. Sucesso → guarda `token` e `expiresAt` (memória + `sessionStorage`) → estado `owner` → toast
   "Bem-vindo de volta, Anderson" → a página atual relê os dados na visão privada.
3. Abrir/recarregar a aba com token → estado `checking` (nenhum controle de estúdio) →
   `auth.me()` → `owner` ou limpar.
4. Temporizador: aviso em `expiresAt − 5 min` (toast de aviso persistente com "Entrar de novo"); em
   `expiresAt`, limpa a sessão e volta à visão pública sem sair da página.
5. 401 em ação privada → evento central → limpa sessão → abre login mantendo o estado da página
   (formulários continuam preenchidos) → após entrar, o usuário repete a ação.
6. "Sair" → limpa memória e `sessionStorage` → toast "Sessão encerrada" → visão pública (rascunho
   aberto vira "Não encontrado").

Estratégia de armazenamento e mitigação de XSS: [research §10](./research.md#10-sessão-e-armazenamento-do-token).

## 5. Fluxo de gerenciamento de projetos

Sequência do briefing §15, mapeada para a interface:

| Passo | Interface |
|-------|-----------|
| 1–2 | Login; aba Projetos (rascunhos primeiro, depois publicados) |
| 3–6 | "Novo projeto" (canto superior ou card tracejado) → `NewProjectDialog` (título obrigatório, descrição, ícone, tecnologias) → `POST /projects` → UUID → navega para `/projetos/{id}` |
| 7 | `VideoUploader` (§6) |
| 8 | Campo "Direcionamento técnico para a IA" logo abaixo do envio, em "Detalhes do projeto" (briefing §9), com dica explicando que orienta a IA e não aparece para visitantes |
| 9 | "Narrar projeto com IA" (§7) |
| 10 | Editor da apresentação (§7) |
| 11 | "Gerar áudio" (opcional) |
| 12 | Painel "Especificação técnica" (§8) |
| 13–14 | Barra de ações do cabeçalho: "Salvar alterações", "Publicar" (pendências do backend em lista com links), aviso de "Pontos a confirmar" |
| 15 | Toast + volta a Projetos atualizado |

Rascunhos existentes são recuperados em Projetos (`GET /projects/drafts`), cada card abrindo o
rascunho no ponto em que parou (o estado da página deriva dos estados persistidos).

**Layout da página do projeto (proprietário)**, mantendo a grade `.proj` do protótipo
(1,15fr / 1fr; uma coluna abaixo de 1200 px):

```text
← Projetos
PROJETO
Título do projeto  [Rascunho] [Vídeo pronto]
Descrição…
[Salvar alterações] [Publicar]                                   [Excluir]
───────────────────────────────────────────────────────────────────────────
│ Coluna 1                              │ Coluna 2                         │
│ VideoUploader / VideoPlayer           │ Narração IA (tag dourada)        │
│ Detalhes do projeto                   │  estado pending/processing/      │
│  ícone · título · descrição           │  completed/failed + áudio        │
│  tecnologias (chips)                  │                                  │
│  Direcionamento técnico para a IA     │                                  │
───────────────────────────────────────────────────────────────────────────
Especificação técnica (painel de largura total, editar/pré-visualizar)
```

O visitante vê o mesmo layout sem a barra de ações, sem campos editáveis e sem o direcionamento
técnico (DV-10).

## 6. Arquitetura da área de upload

- Estados de interface e máquina em [data-model §4](./data-model.md#4-máquina-de-envio-de-vídeo-cliente).
- `empty`/`failed`: `.upload--empty` com arrastar e soltar (realce de borda com `--accent` ao
  arrastar), "Escolher arquivo" e o texto dos limites do ambiente (DV-02). Em `failed`, o motivo em
  `hint err`.
- Seleção → validação local (tipo, tamanho, duração por metadados) → pré-visualização local do
  arquivo dentro da moldura `.frame` → envio por `upload.video` com `FormData` e progresso real.
- Envio: nome, tamanho (Geist Mono), porcentagem, `Progress` com `role="progressbar"` e
  `aria-valuenow`, badge "Enviando", "Cancelar envio" (confirmação, `xhr.abort()`).
- 100% dos bytes → "Validando vídeo…" com spinner, sem porcentagem, até a resposta.
- `ready`: `VideoPlayer` + nome, tamanho e duração + "Narrar projeto com IA" + "Trocar vídeo"
  (avisos de manutenção da apresentação e de troca imediata em publicado).
- Envio associado ao UUID do projeto; o frontend nunca lê ou escreve a pasta de storage.

## 7. Experiência de geração por IA

- Painel `NarrationPanel` com a tag dourada **"Narração IA"** (ícone de raio) em todos os estados.
- `pending`: texto "A IA assiste ao vídeo e escreve uma apresentação técnica do projeto.", quadro
  "Prompt do sistema · v{prompt_version} · Definido pela equipe" (somente leitura, FR-043) e
  "Narrar projeto com IA".
- Ao acionar: salva `ai_context` pendente → `narration.start` → `processing` → onda dourada,
  mensagem em `aria-live="polite"` ("Analisando o vídeo e escrevendo a apresentação…"), skeletons e
  tempo decorrido em Geist Mono; sem porcentagem. Botão desabilitado (sem pedidos duplicados).
- Polling de 3 s só na página do projeto; o proprietário pode navegar livremente — ao voltar, o
  estado é relido e o polling recomeça; a lista mostra o badge "Gerando".
- `completed`: `Markdown` com resumo (primeira seção) + "Ler apresentação completa"/"Recolher",
  expansão inline sem limite artificial de altura; rodapé `.nfoot` com "Editar", "Regerar" e o
  bloco de áudio. Data da geração em Geist Mono.
- `failed`: motivo (api-consumption §3.1), "Tentar de novo" e o texto anterior, se houver.
- Regerar: diálogo de confirmação; publicado → explicação + "Despublicar".
- Edição: `MarkdownEditor` (textarea em `.input`, contador de 12.000, abas "Editar" e
  "Pré-visualizar" com a mesma renderização pública, aviso de que "Pontos a confirmar" fica oculta
  para visitantes, aviso de áudio desatualizado antes de salvar).

## 8. Especificação técnica

Painel "Especificação técnica" de largura total na página do projeto. Visitante: Markdown
renderizado (tabelas, listas, blocos de código em Geist Mono com rolagem horizontal interna, sem
quebrar 320 px); oculto se vazio. Proprietário: "Adicionar especificação" / "Editar especificação"
abre o mesmo `MarkdownEditor` (até 50.000 caracteres), salvo por `PATCH technical_spec`. Sem editor
rico (briefing §14).

## 9. Reprodução de vídeo e áudio

[research §13](./research.md#13-vídeo-e-áudio): `<video preload="none">` com capa e moldura do
protótipo, controles nativos após o play; `AudioPlayer` próprio no painel "Narração IA" (tocar,
pausar, progresso navegável, tempo, volume, teclado); uma mídia por vez; renovação de URL assinada
expirada. Nenhuma IA roda durante o acesso do visitante: só arquivos já gerados.

## 10. Integração com a API e mocks

- Mapeamento completo em [contracts/api-consumption.md](./contracts/api-consumption.md).
- `api/index.ts` escolhe `http` ou `mock` por `VITE_API_MODE`; mesmas assinaturas, mesmos tipos,
  mesmos códigos de erro. Trocar o modo não altera nenhum componente.
- Mock cobre publicados, rascunhos, login (ok, erro, bloqueio, expiração), upload (progresso,
  cancelamento, cada recusa), narração e áudio (processamento, sucesso, cada falha) e mídia de
  exemplo ([research §11](./research.md#11-mocks-para-desenvolvimento-paralelo)).
- Incompatibilidades do contrato: GAP-01 a GAP-06 em [research §15](./research.md#15-lacunas-do-contrato-encontradas).

## 11. Responsividade, performance e riscos

**Responsividade**: breakpoints do protótipo (≤1200: grade de 2 colunas e projeto em 1 coluna;
≤1024: competências 2×2 e Sobre em 1 coluna; ≤860: barra móvel, sidebar sobreposta, botões do hero
em bloco, canto superior fixo). Editores, diálogos e barra de ações também quebram em 320 px; e
a barra de ações empilha os botões, sem rolagem horizontal.

**Performance**: bundle inicial enxuto (layout e Início); CSS do layout no documento; skeletons com
dimensões finais; JavaScript dividido por rota;
o editor de Markdown e os componentes do estúdio só são carregados com sessão (`lazy`); imagens com
dimensões; mídia sob demanda.

**Riscos**:

| Risco | Prob. | Impacto | Mitigação |
|-------|-------|---------|-----------|
| Sem prévia de link por projeto e indexação dependente de JavaScript (PF-02) | Alta | Médio | Open Graph do site no `index.html`, títulos por rota, `sitemap.xml`; reavaliar na feature de infraestrutura de produção (Constituição v2.1.0) |
| LCP maior por renderizar só no cliente | Média | Médio | Bundle inicial pequeno, fontes com `swap`, hero em SVG estático; medir no portão de performance |
| Hospedagem sem *SPA fallback* quebra URLs diretas | Média | Alto | Requisito documentado (research §2); testado no `vite preview` |
| Pequenas diferenças visuais ao portar o CSS | Média | Alto | Portar classes literalmente; comparação visual automatizada nas 3 larguras |
| N leituras autenticadas para badges dos publicados (GAP-02) | Baixa (≤ 50) | Baixo | Paralelismo limitado a 4; badge "Publicado" enquanto carrega; emenda futura se crescer |
| Limites de upload divergirem do backend (GAP-03) | Média | Baixo | Mesmos nomes de variáveis; o backend sempre revalida e a mensagem dele prevalece |
| XSS lendo o token do `sessionStorage` | Baixa | Alto | CSP, sem HTML no Markdown, sem scripts de terceiros; cookie HttpOnly como evolução (PF-05) |
| Navegador não lê a duração do MP4 localmente | Média | Baixo | Arquivo segue para o backend, que valida |
| Geração de IA lenta em CPU (até 20 min) | Alta | Médio | Polling leve, tempo decorrido visível, navegação livre, timeout tratado |
| Mock divergir do backend real | Média | Médio | Tipos únicos, testes de contrato e E2E contra o backend real |

## 12. Decisões

| # | Decisão | Proposta do plano | Alternativa |
|---|---------|-------------------|-------------|
| PF-01 | Tailwind CSS (proposto no briefing) | ✅ **Aprovado em 2026-11-28: não adotar**. CSS do protótipo portado + `check:tokens` (research §3) | Tailwind v4 com `@theme` ligado aos tokens, paleta padrão desligada e lint contra valores arbitrários |
| PF-02 | Renderização das páginas públicas | ✅ **Decidido em 2026-11-28: SPA como o protótipo, sem renderização em Node** (research §2). Conforme a Constituição v2.1.0 | SSR com React Router em modo framework (exige Node) |
| PF-03 | Rótulo "NARRADO POR IA" (briefing §11) | ✅ **Aprovado em 2026-11-28: manter "Narração IA"** (Constituição VII) | Emenda via `/speckit-constitution` |
| PF-04 | Motion e Lucide React | ✅ **Aprovado em 2026-11-28: não adotar** (research §4–5) | Adotar com justificativa numa feature futura |
| PF-05 | Token em `sessionStorage` | ✅ **Aprovado em 2026-11-28: manter** (P-05) | Cookie HttpOnly (exige mudança no backend) |
| PF-06 | Lacunas do contrato GAP-01–GAP-06 | ✅ **Aprovado em 2026-11-28: contornos sem mudar o contrato** (research §15) | Emendas ao contrato do backend, se aprovadas |

## Complexity Tracking

Não há violações da constituição a justificar. A exceção registrada antes da emenda (renderização
indexável) foi encerrada pela Constituição v2.1.0 em 2026-11-28.
