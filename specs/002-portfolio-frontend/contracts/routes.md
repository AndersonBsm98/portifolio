# Contrato de Rotas e Telas: Frontend Nocturne V1

**Feature**: `002-portfolio-frontend` | **Date**: 2026-11-28

O frontend é uma SPA renderizada só no navegador (PF-02). Ele expõe **URLs públicas** (próprias e
compartilháveis) e as **variáveis de ambiente**
abaixo. Não há rota administrativa: o modo proprietário é o mesmo conjunto de rotas, com controles
extras quando há sessão.

## 1. Rotas

| Rota | Página do protótipo | Renderização | Dados | Título da página |
|------|---------------------|--------------|-------|------------------|
| `/` | Início | Cliente | `GET /projects` (3 primeiros) + conteúdo | "Anderson Martins — Portfólio" |
| `/projetos` | Projetos | Cliente | `GET /projects` (+ `GET /projects/drafts` e detalhes no cliente, se proprietário) | "Projetos — Anderson Martins" |
| `/projetos/:id` | Detalhe do projeto | Cliente | `GET /projects/{id}` (público sem sessão; privado com sessão) | "{título} — Anderson Martins" |
| `/experiencia` | Experiência | Cliente | conteúdo | "Experiência — Anderson Martins" |
| `/habilidades` | Habilidades | Cliente | conteúdo | "Habilidades — Anderson Martins" |
| `/certificacoes` | Certificações | Cliente | conteúdo | "Certificações — Anderson Martins" |
| `/sobre` | Sobre | Cliente | conteúdo | "Sobre — Anderson Martins" |
| `/contato` | Contato (só canais, DV-08) | Cliente | conteúdo | "Contato — Anderson Martins" |
| `*` | "Não encontrado" | Cliente | — | "Não encontrado — Anderson Martins" |

- `/projetos/:id` com UUID inválido, projeto inexistente ou rascunho (sem sessão) → página "Não
  encontrado" (o servidor de arquivos responde com o `index.html`; a página marca `noindex`). Com
  sessão de proprietário, a página usa a leitura privada, que também encontra os rascunhos.
- Rotas antigas com hash do protótipo (`#/projetos/…`) não são suportadas.
- `aria-current="page"` no item ativo da sidebar; `/projetos/:id` ativa "Projetos".
- Ao navegar: rolagem ao topo, foco no `<main>` e entrada `reveal`.

## 2. Metadados

- `index.html` (estático): `<title>` e `description` do site, Open Graph do site (`og:title`,
  `og:description`, `og:image` = `public/og.png`, `og:type=website`), `twitter:card`, fontes e CSP.
  É o que robôs sem JavaScript veem em **qualquer** URL.
- Por rota, no cliente: `document.title` (tabela acima) e `meta description`. `/projetos/:id` usa o
  título e a descrição do projeto.
- Rascunhos e "Não encontrado": `meta robots=noindex` inserido no cliente.
- `public/robots.txt` e `public/sitemap.xml` estáticos com as rotas fixas (projetos não entram no
  sitemap na V1).
- Sem prévia de link por projeto na V1 (opcional pela Constituição v2.1.0; reavaliar na feature de
  infraestrutura de produção).
- A hospedagem MUST ter *SPA fallback* (qualquer rota → `index.html`).

## 3. Superfícies do modo proprietário (sem rota própria)

| Onde | O que aparece com sessão |
|------|--------------------------|
| Canto superior (todas as páginas) | "Novo projeto" + pílula do usuário (no lugar de "Entrar") |
| Sidebar | Bloco do proprietário (foto, "Anderson M.", "admin" em Geist Mono, botão "Sair") |
| `/projetos` | Rascunhos + publicados, até 2 badges por card, card tracejado "Novo projeto" |
| `/projetos/:id` | Barra de ações do projeto (Salvar, Publicar/Despublicar, Excluir), painel de envio, "Detalhes do projeto" editável, painel "Narração IA" com ações |
| Diálogos | "Entrar no estúdio", "Novo projeto", confirmações (regerar, despublicar, excluir, cancelar envio, descartar alterações) |

## 4. Variáveis de ambiente

| Variável | Onde vale | Padrão (dev) | Uso |
|----------|-----------|--------------|-----|
| `VITE_API_BASE_URL` | cliente | `http://localhost:8000` | URL base da API no navegador |
| `VITE_PUBLIC_SITE_URL` | build | `http://localhost:5173` | URL absoluta do `og:image` e do sitemap |
| `VITE_API_MODE` | cliente | `http` | `http` ou `mock` (research §11) |
| `VITE_MAX_VIDEO_SIZE_MB` | cliente | `500` | Pré-validação (mesmo padrão do backend) |
| `VITE_MAX_VIDEO_DURATION_SECONDS` | cliente | `600` | Pré-validação |
| `VITE_NARRATION_TEXT_MAX_CHARS` | cliente | `12000` | Contador do editor |
| `VITE_POLL_INTERVAL_MS` | cliente | `3000` | Polling de narração/áudio (contrato §3, rota 8) |
| `VITE_SESSION_WARNING_SECONDS` | cliente | `300` | Aviso de expiração |
| `VITE_MOCK_SESSION_SECONDS` | cliente (só mock) | `7200` | Encurtar a sessão para testar expiração |

Nenhuma variável contém segredo. O `.env.example` lista todas, sem valores sensíveis.

**Atenção**: o backend aceita CORS de `http://localhost:5173` (`CORS_ORIGINS`). O dev server do
frontend MUST usar essa porta, ou a variável do backend precisa incluir a nova origem (alteração de
configuração do backend, não de código nem de contrato).
