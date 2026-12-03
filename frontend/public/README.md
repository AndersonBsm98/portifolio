# Ativos públicos

Arquivos servidos na raiz do site. Os ativos visuais foram **extraídos do protótipo**
`frontendRef/nocturne-prototipo-v2.html` (somente leitura, nunca alterado) pelo script
`scripts/extract-assets.mjs` (`node scripts/extract-assets.mjs`), que usa só Node e o Chromium do
`@playwright/test`.

| Arquivo | Origem | Dimensões |
|---------|--------|-----------|
| `hero.svg` | Constante `MOUNT` do protótipo (ilustração do hero), avaliada como no protótipo e com `xmlns`, `width` e `height` acrescentados | 700 × 480 (`viewBox 0 0 700 480`) |
| `avatar.webp` | `window.__AV` do protótipo (JPEG em base64), convertido para WebP (qualidade 0,86) | **352 × 352** (`width="352" height="352"`) |
| `og.png` | Composição 1200 × 630: `hero.svg` com o recorte diagonal do `.hero__img`, monograma "AM", nome, cargo e barra de acento, com as cores do `:root` do protótipo | 1200 × 630 |
| `favicon.svg` | Monograma "AM" no estilo `.logo__am` (Lexend 600 itálico, `--ink` sobre `--bg-sidebar`, barra `--accent`) | 64 × 64 |
| `robots.txt`, `sitemap.xml` | Gerados por `scripts/build-sitemap.mjs` (aqui com `http://localhost:5173`; no build, `dist/` recebe a versão com `VITE_PUBLIC_SITE_URL`) | — |

Observações:

- A foto do avatar é a do protótipo e o texto do `og.png` usa o nome e o cargo do protótipo. Se o
  proprietário trocar a foto ou o cargo, substitua os arquivos e rode o script de novo (ou edite
  o script para ler o novo arquivo).
- Nenhum ativo é embutido em base64 no código (Princípio V).
- `curriculo.pdf` (FR-009) e `mock-media/` (T032) ainda não existem: o currículo é conteúdo do
  proprietário e a mídia de exemplo é criada na fase 2.
