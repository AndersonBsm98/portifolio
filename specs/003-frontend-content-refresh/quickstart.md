# Quickstart de validação: Refinamento de conteúdo e do player

**Feature**: `003-frontend-content-refresh` | **Date**: 2026-11-30

Roteiro para provar cada fase da spec isoladamente. Dados esperados em [data-model.md](./data-model.md);
regras do player em [contracts/video-frame.md](./contracts/video-frame.md).

## Pré-requisitos

- Node.js 24 e dependências instaladas (`cd frontend && npm install`).
- Para a Fase 2 com dados reais: backend rodando em `http://127.0.0.1:8000` e pelo menos três projetos
  publicados com vídeos 16:9, 9:16 e 1:1. Sem backend, use o modo mock (projetos do seed com as mídias de
  `public/mock-media/`).

```powershell
cd D:\portifolio\frontend
# modo mock
$env:VITE_API_MODE = "mock"; npx vite --port 8020 --strictPort
# ou com o backend real
$env:VITE_PUBLIC_SITE_URL = "http://localhost:8020"; npx vite --port 8020 --strictPort
```

## Portões automáticos (toda fase)

```powershell
npm run check:tokens          # nenhum valor literal fora dos tokens
npm run check:content         # esquema de conteúdo + avisos de texto de exemplo
$env:NODE_ENV = "production"; npm run check:content; Remove-Item Env:NODE_ENV   # sem nenhum texto de exemplo
npm test                      # unidade (inclui frameRatio)
npm run test:e2e              # E2E mock: us1…us7
npm run test:a11y             # axe sem violações sérias/críticas
```

Esperado: tudo verde. O `check:content` em produção não pode listar nenhum texto de exemplo.

## Fase 1 — Página inicial

Abrir `/` em 1440, 1024, 375 e 320 px.

- [ ] Título "Engenheiro de Dados • Engenheiro de Software"; a 1440 px, o `•` fica no fim da primeira linha.
- [ ] Descrição exata da spec; a 1440 px, ≤ 3 linhas (altura do parágrafo ÷ 30 px ≤ 3). Em telas menores
      quebra sem cortar.
- [ ] Seis competências na ordem e com os ícones do data-model; 3 colunas a 1440 px, 2 a 1024 px, 1 a 375 px.
- [ ] "Projetos em destaque" igual a antes.
- [ ] Código-fonte da página (`index.html`): `meta description` e `og:description` novas.

## Fase 2 — Player

Abrir a página de cada projeto (horizontal, vertical, quadrado) em 1440×900 e 375×667.

- [ ] Antes do play: capa inteira, sem corte; o `data-ratio` do `.frame` corresponde ao vídeo (1,778 / 0,563 /
      1,000).
- [ ] Vertical em 1440×900: frame centralizado e inteiro na tela sem rolar.
- [ ] Play: vídeo toca no mesmo espaço, sem mudar de tamanho; controles, tela cheia e duração funcionam.
- [ ] Narração IA, áudio e especificação técnica iguais a antes.
- [ ] 320 px: sem rolagem horizontal.
- [ ] Estúdio (logado): enviar um vídeo vertical; progresso em 16:9; depois de pronto, o player já mostra o
      formato vertical; narrar com IA continua funcionando.
- [ ] CLS da página do projeto vertical ≤ 0,1:

```powershell
npx lighthouse http://localhost:8020/projetos/<id-vertical> --only-categories=performance --form-factor=mobile --quiet --chrome-flags="--headless" --output=json --output-path=./lh-vertical.json
# conferir audits["cumulative-layout-shift"].numericValue
```

Se passar de 0,1, aplicar a contingência do research R3 e registrar o desvio na spec antes de seguir.

## Fase 3 — Experiência

Abrir `/experiencia`.

- [ ] Bloco "Experiência profissional": INFO4, "set. 2025 — atual", em destaque.
- [ ] Bloco "Formação": UNOPAR (cursando), Serratec (jan.–ago. 2025, 8 meses, Petrópolis, RJ), Inglês.
- [ ] Nenhum "Empresa atual", "Empresa anterior", "Faculdade" ou "Sistemas de Informação".

## Fase 4 — Habilidades

Abrir `/habilidades`.

- [ ] Sete grupos com os itens exatos do data-model, na ordem.
- [ ] Sem observabilidade, Grafana, Great Expectations, TypeScript, dbt, S3, Glue ou GCP.

## Fase 5 — Certificações

Abrir `/certificacoes`.

- [ ] Só os dois cards Databricks, o Associate primeiro, com instituição, tipo e "jul. 2026" / "mai. 2026".
- [ ] "Ver credencial" abre a URL exata em nova aba (conferir o `href`).
- [ ] Sem a nota "Exemplos — substitua pelas suas.".

## Fase 6 — Redes profissionais

- [ ] Barra lateral: só LinkedIn e GitHub, com as URLs do proprietário; sem "Site externo".
- [ ] `/sobre`: LinkedIn e GitHub com o endereço real no texto de apoio; "Formação · UNOPAR" leva a
      `/experiencia` na mesma aba.
- [ ] `/contato`: LinkedIn, GitHub e `mailto:andersonmxrtins@gmail.com`.

## Fase 7 — Validação final

- [ ] Todos os portões automáticos acima verdes.
- [ ] Comparação visual das páginas alteradas em 1440, 1024 e 375 px contra o protótipo, com os desvios
      registrados (largura do texto do hero, 3 colunas de competências, frame com proporção do vídeo,
      blocos de Experiência).
- [ ] Teclado: Home, Experiência, Certificações, Sobre, Contato e página de projeto navegáveis com Tab, foco
      visível.
- [ ] `npm run build` conclui.
