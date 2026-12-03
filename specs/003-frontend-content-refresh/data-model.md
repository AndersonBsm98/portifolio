# Data Model: Refinamento de conteúdo e do player do portfólio

**Feature**: `003-frontend-content-refresh` | **Date**: 2026-11-30

Todo o conteúdo fica nos arquivos estáticos de `frontend/app/content/*.json`, tipados em
`frontend/app/content/types.ts` e validados por `frontend/scripts/check-content.mjs`. Nada vai para o banco.
O esquema completo continua em [002 contracts/content-schema.md](../002-portfolio-frontend/contracts/content-schema.md);
as mudanças estão em [contracts/content-schema-delta.md](./contracts/content-schema-delta.md).

O modelo de projeto da API não muda. A proporção do vídeo é um valor calculado no navegador, não persistido.

## Perfil (`profile.json`)

| Campo | Valor novo | Observação |
|-------|------------|------------|
| `role` | `Engenheiro de Dados • Engenheiro de Software` | Espaço inseparável (U+00A0) antes do `•` (research R6) |
| `heroLead` | `Uno engenharia de dados e engenharia de software para arquitetar soluções escaláveis, construir pipelines eficientes e transformar desafios de negócio em tecnologia, com foco em qualidade e boas práticas.` | Texto exato do proprietário |
| demais campos | sem mudança | `sidebarRole`, `city`, `age`, foto e currículo ficam como estão |

## Site (`site.json`)

| Campo | Valor novo |
|-------|------------|
| `description` | `Anderson Martins, Engenheiro de Dados e Engenheiro de Software. Arquitetura de soluções escaláveis, pipelines eficientes e tecnologia com foco em qualidade e boas práticas.` |
| `certificationsLead` | removido |
| `title`, `projectsLead` | sem mudança |

`index.html`: `meta description` igual a `site.description`; `og:description` =
`Engenheiro de Dados e Engenheiro de Software. Projetos com vídeo e apresentação técnica narrada por IA.`

## Competência (`competencies.json`) — 6 itens, nesta ordem

| # | `label` | `icon` |
|---|---------|--------|
| 1 | Engenharia e modelagem de dados | `layers` |
| 2 | Bancos de dados | `database` |
| 3 | Cloud Computing — Azure | `cloud` |
| 4 | Arquitetura de software | `network` |
| 5 | Qualidade e testes de software | `check` |
| 6 | Escalabilidade de soluções | `bar` |

## Item da trajetória (`experience.json`)

Campos: `kind` (**novo**, `work` | `education`), `period`, `title`, `organization`, `location?` (**novo**),
`summary`, `current`.

Regras:
- `kind` obrigatório; a página agrupa por `kind` (research R8), `work` primeiro.
- Dentro de cada grupo, a ordem do arquivo é a ordem de exibição (mais recente primeiro).
- No máximo um item com `current: true` no arquivo inteiro.

| kind | period | title | organization | location | summary | current |
|------|--------|-------|--------------|----------|---------|---------|
| work | `set. 2025 — atual` | Engenheiro de Dados | INFO4 | — | `Atuação atual como Engenheiro de Dados.` | true |
| education | `set. 2026 — cursando` | Engenharia de Software | UNOPAR | — | `Graduação em andamento.` | false |
| education | `jan. 2025 — ago. 2025 · 8 meses` | Formação em tecnologia | Serratec — Parque Tecnológico da Região Serrana | Petrópolis, RJ | `Início da trajetória profissional na área de tecnologia.` | false |
| education | `Em andamento` | Inglês | Curso de idioma | — | `Nível básico a intermediário. Maior facilidade em leitura e escrita; conversação em desenvolvimento.` | false |

Os resumos usam só fatos fornecidos pelo proprietário; nenhuma atividade, tecnologia ou resultado foi
acrescentado. `location` aparece junto ao período, em `mono`.

## Grupo de habilidades (`skills.json`) — 7 grupos, nesta ordem

| `name` | `items` |
|--------|---------|
| Linguagens de programação | Python, SQL, Java |
| Orquestração e transformação de dados | Databricks, Apache Airflow |
| Business Intelligence e visualização de dados | Power BI, Tableau |
| Cloud Computing | Microsoft Azure, Amazon Web Services (AWS) |
| Processamento de dados | Apache Spark |
| Bancos de dados | PostgreSQL, SQLite |
| Engenharia de software | Arquitetura de software, Boas práticas de desenvolvimento, Testes de software, Escalabilidade |

## Certificação (`certifications.json`) — mais recente primeiro

Campos: `name`, `issuer`, `issued` (**substitui** `year`), `type` (**novo**), `credentialUrl?` (`https`).

| name | issuer | issued | type | credentialUrl |
|------|--------|--------|------|---------------|
| Databricks Certified Data Engineer Associate | Databricks | `jul. 2026` | Certificação profissional | `https://credentials.databricks.com/5b1c98ce-e321-4414-b2db-c22f6af1eabf#acc.1EndJ8vm` |
| Databricks SQL Analytics Knowledge Badge | Databricks | `mai. 2026` | Knowledge Badge | `https://credentials.databricks.com/e5ddae87-1a2d-4a36-a10a-c85350a8b51a#acc.H2GwjmXb` |

Sem data de validade nem identificador além do que está na URL.

## Links profissionais

**`social.json`** (barra lateral):

| kind | url | label |
|------|-----|-------|
| linkedin | `https://www.linkedin.com/in/andersonbsmartins/` | LinkedIn |
| github | `https://github.com/AndersonBsm98` | GitHub |

A entrada `site` (`example.com`) é removida.

**`contact.json`** `channels`:

| kind | label | url |
|------|-------|-----|
| linkedin | LinkedIn | `https://www.linkedin.com/in/andersonbsmartins/` |
| github | GitHub | `https://github.com/AndersonBsm98` |
| email | E-mail | `mailto:andersonmxrtins@gmail.com` |

**`about.json`** `links` (`summary` sem mudança):

| icon | label | meta | url |
|------|-------|------|-----|
| linkedin | Trajetória profissional | `linkedin.com/in/andersonbsmartins` | `https://www.linkedin.com/in/andersonbsmartins/` |
| book | Formação · UNOPAR | `Engenharia de Software · cursando` | `/experiencia` (interno, research R10) |
| github | Repositórios | `github.com/AndersonBsm98` | `https://github.com/AndersonBsm98` |

## Proporção do vídeo (estado do `VideoPlayer`, não persistido)

| Estado | Origem | Valor de `--frame-ratio` |
|--------|--------|--------------------------|
| desconhecida | inicial | `16 / 9` |
| da capa | `img.onLoad` → `naturalWidth / naturalHeight` | proporção medida |
| do vídeo | `video.onLoadedMetadata` → `videoWidth / videoHeight` (só sem capa) | proporção medida |

Transições: `desconhecida → da capa` (antes do play) ou `desconhecida → do vídeo` (após o play, sem capa).
Uma vez medida, não muda mais. Valores fora de 0,25–4, zero ou não numéricos caem em 16:9.
