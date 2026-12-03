# Implementation Plan: Refinamento de conteúdo e do player do portfólio

**Branch**: `003-frontend-content-refresh` | **Date**: 2026-11-30 | **Spec**: [spec.md](./spec.md) | **Constituição**: v2.1.0

**Input**: Feature specification from `specs/003-frontend-content-refresh/spec.md`

## Summary

Feature só de frontend, sobre o SPA da 002 (React 19 + TypeScript + Vite + React Router 7). Duas frentes:

1. **Conteúdo**: substituir os textos de exemplo pelas informações reais do proprietário nos arquivos de
   conteúdo estático que já existem (`frontend/app/content/*.json`). Há três mudanças pequenas de esquema:
   - `kind` e `location` na trajetória;
   - `issued` e `type` nas certificações;
   - link interno na página Sobre.

   O portão `check-content.mjs` passa a barrar os textos antigos.
2. **Player**: o `.frame` do `VideoPlayer` passa a usar a proporção real do vídeo, lida da capa (gerada pelo
   backend com a proporção preservada) ou, sem capa, dos metadados do vídeo. A regra é
   `aspect-ratio` + `width: min(100%, altura máxima × proporção)` + centralização. Backend e API não mudam.

Ajustes visuais mínimos, registrados como desvios: largura do texto do hero (descrição em ≤ 3 linhas), grade
de competências em 3 colunas, Experiência em dois blocos (profissional e formação).

## Technical Context

**Language/Version**: TypeScript 5.9 (`strict`), Node.js 24 (desenvolvimento, build e testes).

**Primary Dependencies**: as da 002, sem nenhuma nova: `react` 19, `react-dom`, `react-router` 7,
`react-markdown`, `remark-gfm`.

**Storage**: nenhum. Conteúdo em JSON versionado em `frontend/app/content/`; projetos vêm da API sem
mudança.

**Testing**: Vitest + Testing Library (unidade), Playwright (E2E mock em chromium/firefox/webkit, axe),
Lighthouse CLI (CLS).

**Target Platform**: navegadores atuais, de 320 px a 1440 px+, entregues como arquivos estáticos.

**Project Type**: aplicação web (SPA em `frontend/`); o `backend/` não é tocado.

**Performance Goals**: Princípio V. Na página de projeto com vídeo vertical, CLS ≤ 0,1 e LCP ≤ 2,5 s; o
vídeo continua com `preload="none"`.

**Constraints**:
- Sem mudança em backend, banco, contrato da API ou autenticação.
- Sem dependência nova.
- Só tokens e componentes existentes.
- Nenhum dado inventado: links, datas e textos vêm da spec.

**Scale/Scope**:
- 9 arquivos de conteúdo (7 alterados).
- Rotas afetadas: Início, Experiência, Certificações, Sobre, Contato e Projeto.
- Componentes afetados: `VideoPlayer` e `LinkRow`.
- Portão afetado: `check-content`.
- 1 e2e novo e 2 ajustados.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| Princípio | Como é atendido | Status |
|-----------|-----------------|--------|
| I. Fidelidade ao design | Sem componente novo. Quatro desvios intencionais registrados na spec e no research: largura do texto do hero (R5), 3 colunas de competências (R7), blocos na Experiência (R8) e frame com a proporção do vídeo (R2). Todos derivados de padrões já existentes. | ✅ com desvios registrados |
| II. Tokens e componentes únicos | Frame continua um só componente (modificador `frame--fit` + custom property). Experiência reutiliza `.tl` e `section-title`. Escala tipográfica intacta. Cores, raios e sombras só por token (`check:tokens`). | ✅ |
| III. Inovação controlada | Nenhuma animação nova. A troca de proporção é instantânea, sem transição. | ✅ |
| IV. Acessibilidade e responsividade | Sem rolagem horizontal em 320 px. Link interno sem "(abre em nova aba)". Landmarks e rótulos do player iguais. Axe nas páginas alteradas. | ✅ |
| V. Performance | `preload="none"` mantido. Capa carregada de imediato só na página de projeto (primeira dobra). CLS medido com contingência (R3). | ✅ condicionado à medição |
| VI. Conteúdo separado do código | Todo o conteúdo novo em JSON validado no build. Nenhum texto no componente. Badges de status inalterados. | ✅ |
| VII. Estúdio seguro | Upload, autenticação, narração e estúdio sem mudança de regra. O estúdio só herda o novo frame. | ✅ |
| Restrições de stack | Nenhuma dependência nova. Ícones só do mapa existente (`book`, `network`, `check` etc.). | ✅ |
| Portões de qualidade | Quickstart cobre os portões visual, de tokens, de acessibilidade, de performance e funcional. | ✅ |

**Re-check pós-design**: o design (data-model, contratos e quickstart) não introduz componente, dependência,
token ou rota nova. Gate aprovado.

## Project Structure

### Documentation (this feature)

```text
specs/003-frontend-content-refresh/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── content-schema-delta.md
│   └── video-frame.md
├── checklists/requirements.md
└── tasks.md             # /speckit-tasks
```

### Source Code (repository root)

Arquivos tocados por fase (tudo em `frontend/`):

```text
frontend/
├── index.html                                   # F1: meta description e og:description
├── app/
│   ├── content/
│   │   ├── profile.json                         # F1: role, heroLead
│   │   ├── site.json                            # F1: description; F5: remove certificationsLead
│   │   ├── competencies.json                    # F1: 6 competências
│   │   ├── experience.json                      # F3: INFO4, UNOPAR, Serratec, Inglês
│   │   ├── skills.json                          # F4: 7 grupos
│   │   ├── certifications.json                  # F5: 2 certificações Databricks
│   │   ├── social.json                          # F6: LinkedIn, GitHub (sem "site")
│   │   ├── contact.json                         # F6: LinkedIn, GitHub, e-mail
│   │   ├── about.json                           # F6: links reais + Formação · UNOPAR
│   │   └── types.ts                             # F3/F5/F6: kind, location, issued, type
│   ├── routes/
│   │   ├── inicio.css                           # F1: .comp 3 colunas; largura do texto do hero
│   │   ├── experiencia.tsx / .css               # F3: dois blocos, location
│   │   └── certificacoes.tsx                    # F5: issued + type
│   ├── features/
│   │   ├── media/VideoPlayer.tsx / .css         # F2: proporção (frame--fit, frameRatio)
│   │   ├── media/frameRatio.ts                  # F2: função pura
│   │   └── content/LinkRow.tsx                  # F6: link interno
│   └── api/mock/seed.ts + api/media.ts          # F2: mídias vertical e quadrada no mock
├── public/mock-media/
│   └── sample-vertical.{jpg,mp4}, sample-square.{jpg,mp4}   # F2: só para o mock
├── scripts/check-content.mjs                    # F3/F5/F6: esquema novo + lista de bloqueio
└── tests/
    ├── unit/frame-ratio.test.ts                 # F2
    └── e2e/
        ├── us1-navegacao.spec.ts                # F1: novo título
        ├── us2-projeto-publico.spec.ts          # F2: casos de proporção
        └── us7-conteudo.spec.ts                 # F1, F3–F6: conteúdo e links
```

**Structure Decision**: a estrutura da 002 é mantida, sem diretório novo. A única unidade nova de código é
`features/media/frameRatio.ts`, para testar a regra de proporção isoladamente.

## Phases de implementação (para o /speckit-tasks)

Cada fase fecha com os critérios da fase correspondente no [quickstart](./quickstart.md) e pode ser validada
sozinha.

| Fase | Escopo | Critério de aceite |
|------|--------|--------------------|
| 1. Página inicial | profile, competencies, site, index.html, inicio.css, us1 | Quickstart F1; US1 da spec |
| 2. Player | frameRatio, VideoPlayer, mock com mídias vertical/quadrada, us2, unit | Quickstart F2 (com CLS); US2 |
| 3. Experiência | types + check-content (`kind`, `location`), experience.json, experiencia.tsx/.css | Quickstart F3; US3 |
| 4. Habilidades | skills.json | Quickstart F4; US4 |
| 5. Certificações | types + check-content (`issued`, `type`), certifications.json, certificacoes.tsx, site.json | Quickstart F5; US5 |
| 6. Redes profissionais | social, contact, about, LinkRow + check-content (link interno) | Quickstart F6; US6 |
| 7. Validação | us7, lista de bloqueio em produção, axe, visual, build | Quickstart F7; US7 |

Ordem: 1 → 2 → 3 → 4 → 5 → 6 → 7. As fases 3 a 6 tocam arquivos diferentes, exceto `types.ts` e
`check-content.mjs`, e podem ser feitas em qualquer ordem.

## Complexity Tracking

Os desvios visuais do Princípio I estão registrados e justificados no [research](./research.md) (R2, R5,
R7, R8) e ficam cobertos pela spec (FR-002, FR-006 a FR-009, FR-018).

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| Princípio V: CLS **0,109** (meta ≤ 0,1) na página de projeto com vídeo vertical, mobile (Lighthouse, 412×823, 3 medições iguais). O único deslocamento é o painel "Detalhes do projeto", empurrado quando o frame passa de 16:9 para 9:16 ao carregar a capa. | Mostrar o vídeo vertical em pé e inteiro (US2, FR-006) exige que o frame mude de altura depois de conhecer a proporção, sem dado de dimensão na API (FR-010). | Caixa fixa 16:9 (contingência R3): zera o salto, mas mantém o vídeo vertical pequeno, que é o problema que a feature resolve. Limitar a altura no mobile: reduziria o salto, mas o proprietário preferiu aceitar a exceção. **Exceção aprovada pelo proprietário em 2026-11-30.** **Prazo de remoção:** reavaliar na feature de infraestrutura de produção (pré-renderização ou dimensões do vídeo na API eliminam o salto) ou na próxima feature que tocar a página de projeto, o que vier primeiro. |
