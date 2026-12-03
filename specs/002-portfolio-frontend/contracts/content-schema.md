# Esquema dos Arquivos de Conteúdo: Frontend Nocturne V1

**Feature**: `002-portfolio-frontend` | **Date**: 2026-11-28

> Atualizado pela feature 003 — ver `specs/003-frontend-content-refresh/contracts/content-schema-delta.md`.

Conteúdo estático (backend D-07, Constituição VI) em `frontend/app/content/*.json`, validado no
build contra estes esquemas. Um campo obrigatório ausente **falha o build**. Textos de exemplo do
protótipo ("Empresa atual", "Exemplos — substitua pelas suas.", "linkedin.com/in/…") são
detectados por uma lista de bloqueio e também falham o build de produção (DV-13).

| Arquivo | Estrutura | Campos |
|---------|-----------|--------|
| `profile.json` | objeto | `name` ("Anderson Martins"), `fullName`, `shortName` ("Anderson M."), `firstName` ("Anderson"), `role` ("Engenheiro de Dados"), `sidebarRole` ("Data Engineer"), `heroLead`, `age?`, `city?`, `photo` (caminho em `public/`, `width`, `height`, `alt`), `cv?` (caminho do PDF em `public/`, nome do arquivo ao baixar) |
| `competencies.json` | lista (4 no protótipo) | `icon` (nome do mapa de ícones), `label` |
| `experience.json` | lista, mais recente primeiro | `period` ("2024 — atual"), `title`, `organization`, `summary`, `current` (booleano) |
| `skills.json` | lista de grupos | `name`, `items` (lista de texto) |
| `certifications.json` | lista | `name`, `issuer`, `year`, `credentialUrl?` (`https`) |
| `about.json` | objeto | `summary`, `links` (lista: `icon`, `label`, `meta`, `url`) |
| `contact.json` | objeto | `title`, `lead`, `channels` (lista: `kind` ∈ `linkedin`, `github`, `email`, `label`, `url` — `mailto:` aceito só aqui) |
| `social.json` | lista | `kind` ∈ `linkedin`, `github`, `site`, `url`, `label` (para `aria-label`) |
| `site.json` | objeto | `title`, `description`, `projectsLead` ("Cada projeto tem um vídeo com narração sugerida por IA.") |

Regras:
- URLs externas só `https` (e `mailto:` em `contact.channels`).
- Ícones citados MUST existir no mapa de ícones do protótipo.
- Imagens com `width`/`height` declarados (Princípio V).
- Nenhum HTML nos textos.
