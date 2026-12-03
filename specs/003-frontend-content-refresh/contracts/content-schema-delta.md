# Contrato: mudanças no esquema de conteúdo

**Feature**: `003-frontend-content-refresh` | **Date**: 2026-11-30
**Base**: [002 contracts/content-schema.md](../../002-portfolio-frontend/contracts/content-schema.md)

Só o que muda. O resto do esquema continua valendo. Os tipos em `frontend/app/content/types.ts` e o portão
`frontend/scripts/check-content.mjs` MUST refletir este contrato; um campo obrigatório ausente falha o build.

## `experience.json`

| Campo | Antes | Depois |
|-------|-------|--------|
| `kind` | — | **obrigatório**, `"work"` ou `"education"` |
| `location` | — | opcional, texto |
| `period`, `title`, `organization`, `summary`, `current` | obrigatórios | sem mudança |

Regra nova: no máximo um item com `current: true`.

## `certifications.json`

| Campo | Antes | Depois |
|-------|-------|--------|
| `year` | obrigatório | **removido** |
| `issued` | — | **obrigatório**, texto curto de mês e ano (ex.: `jul. 2026`) |
| `type` | — | **obrigatório**, texto (ex.: `Certificação profissional`, `Knowledge Badge`) |
| `name`, `issuer`, `credentialUrl?` | — | sem mudança (`credentialUrl` só `https`) |

## `about.json`

| Campo | Antes | Depois |
|-------|-------|--------|
| `links[].url` | só `https` | `https` **ou** caminho interno de rota pública: `/`, `/projetos`, `/experiencia`, `/habilidades`, `/certificacoes`, `/sobre`, `/contato` |

Comportamento: caminho interno abre na mesma aba pelo roteador, sem ícone de link externo nem o aviso
"(abre em nova aba)". URL `https` continua abrindo em nova aba com `rel="noopener noreferrer"`.

## `site.json`

`certificationsLead` continua opcional. Nesta feature ele é removido do arquivo, e a página de Certificações
fica sem texto de apoio.

## Lista de bloqueio (textos de exemplo)

Entram: `Bacharelado em Sistemas`, `Sistemas de Informação`, `Grafana`, `Great Expectations`.
Continuam: `Empresa atual`, `Empresa anterior`, `Faculdade`, `Exemplos — substitua pelas suas.`,
`linkedin.com/in/…`, `github.com/…`, `example.com`.

Fora de produção geram aviso; com `NODE_ENV=production` falham o build.
