# Research: Frontend Nocturne V1

**Feature**: `002-portfolio-frontend` | **Date**: 2026-11-28 | **Plan**: [plan.md](./plan.md)

Cada decisão segue o formato **Decisão / Justificativa / Alternativas**. O briefing "NOCTURNE —
Arquitetura Frontend V1" (§3) pede para **avaliar a necessidade real** de cada dependência e não
usar bibliotecas quando o recurso nativo basta. As recusas abaixo seguem esse pedido e a
Constituição (Princípio II e "Restrições de Arquitetura").

## 1. Avaliação da stack proposta no briefing

| Item proposto | Veredito | Resumo |
|---------------|----------|--------|
| React | ✅ Adotado | Componentes únicos (Princípio II) e ecossistema de testes |
| TypeScript | ✅ Adotado | Tipos espelham o contrato REST e pegam divergências cedo |
| Vite | ✅ Adotado | Build estático e dev server rápidos |
| Tailwind CSS | ❌ **Não adotado** (PF-01 aprovada em 2026-11-28) | §3 |
| Motion | ❌ Não adotado | §4 |
| Lucide React | ❌ Não adotado | §5 |
| React Hooks | ✅ Adotado | Estado local + 2 contextos (sessão e toast), sem store global (§9) |
| React Markdown | ✅ Adotado, com `remark-gfm` | §6 |
| XMLHttpRequest para upload | ✅ Adotado (nativo) | §8 |
| Fetch | ✅ Adotado (nativo) | §7 |
| Vitest | ✅ Adotado, com Testing Library | §12 |
| Playwright | ✅ Adotado, com `@axe-core/playwright` | §12 |
| *(não proposto)* Roteador | ✅ **Acrescentado**: React Router v7 em modo biblioteca (SPA, PF-02) | §2 |

## 2. Roteamento e renderização (PF-02 decidida)

**Decisão** (proprietário, 2026-11-28): **aplicação de página única (SPA) renderizada só no
navegador, como o protótipo**. Nenhuma renderização em Node, nem por requisição nem no build. O
build gera arquivos estáticos (`index.html`, JS, CSS e mídia) servidos por qualquer servidor de
arquivos. Roteamento com **React Router v7 em modo biblioteca** (sem o modo framework), com URLs
limpas pela History API (`/projetos/{id}`), e `document.title`/`meta description` atualizados por
rota no cliente.

**Justificativa**: decisão do proprietário para manter a arquitetura do protótipo e evitar um
processo Node em produção. O roteador é necessário para ter URL própria por página e por projeto,
voltar/avançar do navegador e links compartilháveis.

**Consequência e conformidade**: a Constituição v2.1.0 ("Restrições de Arquitetura", item
"Indexação e prévia de links") exige título e descrição por rota e os metadados do site no documento
inicial, e torna **opcional** a renderização no servidor até a feature de infraestrutura de
produção. Uma SPA entrega HTML vazio a robôs que
não executam JavaScript (prévias do LinkedIn e do WhatsApp, por exemplo). Mitigações adotadas:
- `index.html` com título, descrição e Open Graph **do site** (nome, cargo e imagem do portfólio),
  de modo que qualquer link compartilhado mostre ao menos o cartão do portfólio;
- títulos e descrições por rota atualizados no cliente (o Google executa JavaScript e indexa);
- `robots.txt` e `sitemap.xml` estáticos com as rotas fixas.

A prévia de link por projeto (título, descrição e capa do projeto) **não existe na V1** e será
reavaliada na feature de infraestrutura de produção, como a v2.1.0 determina.

**Exigência de hospedagem**: o servidor de arquivos MUST devolver `index.html` para qualquer rota
desconhecida (*SPA fallback*). O dev server e o `vite preview` já fazem isso localmente.

**Alternativas**:
- *React Router em modo framework com SSR*: atende a constituição, mas exige Node em produção.
  Recusada pelo proprietário (PF-02).
- *Pré-renderização no build*: também renderiza em Node (no build) e não resolve os projetos.
  Recusada.
- *Rotas com hash, exatamente como o protótipo*: dispensam o *fallback*, mas as URLs ficam com `#`
  e piores para indexação. Recusada em favor das URLs limpas.

## 3. Estilo: CSS com tokens em vez de Tailwind

**Decisão**: **CSS puro com custom properties**, portando o CSS do protótipo quase literalmente:
`tokens.css` (todos os tokens `:root` do protótipo), `base.css` (reset, tipografia e utilitários do
protótipo: `.mono`, `.label`, `.body`, `.overline`…) e **um arquivo CSS por componente**, importado
pelo próprio componente, mantendo os nomes de classe do protótipo (`.pcard`, `.badge--spark`,
`.nav__item.is-active`…). Um script de verificação (sem dependência) falha o build se existir hex,
`rgb()`, raio em `px` ou `box-shadow` literal fora de `tokens.css` (portão de tokens).

**Justificativa**:
- O protótipo já tem ~140 linhas de CSS final, com classes, estados e breakpoints validados. Portar
  esse CSS é o caminho de menor risco para o **portão visual** ("um quase igual é um defeito",
  Princípio I). Traduzir para utilitários Tailwind cria uma camada de conversão onde surgem as
  pequenas diferenças.
- O Princípio II proíbe valores literais fora dos tokens. No Tailwind, valores arbitrários
  (`rounded-[7px]`, `bg-[#123]`) e a paleta padrão são caminhos fáceis para burlar isso.
- Uma dependência nova "MUST ser justificada (o que resolve e por que o sistema atual não
  resolve)". O CSS nativo com custom properties já resolve tema, estados e responsividade.

**Alternativas**:
- *Tailwind v4 com `@theme` apontando para os tokens e paleta padrão desligada*: viável e
  compatível com a constituição, se acompanhado de lint contra valores arbitrários. Era a alternativa;
  o proprietário aprovou o CSS puro (PF-01, 2026-11-28).
- *CSS Modules*: escopo automático, mas renomeia classes e afasta o código do protótipo. Os
  nomes BEM do protótipo já evitam colisões.
- *CSS-in-JS*: custo em runtime, sem ganho. Rejeitada.

## 4. Animações: CSS nativo em vez de Motion

**Decisão**: manter as animações do protótipo em CSS: `@keyframes fade` (entrada `reveal`, até
500 ms), `spin`, `wave` e as transições de 150–200 ms. O bloco
`@media (prefers-reduced-motion: reduce)` do protótipo desliga tudo.

**Justificativa**: o Princípio III limita o movimento a transições curtas e indicadores de
processamento. Tudo isso já existe em CSS no protótipo. Motion resolveria animações de saída e de
layout, que o design não usa.

**Alternativas**: Motion (Framer Motion). Rejeitada por falta de necessidade. Pode voltar numa
feature futura que precise de transições de layout, com justificativa.

## 5. Ícones: componente próprio com os traços do protótipo

**Decisão**: um único componente `Icon` com o mapa de caminhos SVG do protótipo (objeto `I`, ~40
ícones), `viewBox 0 0 24 24`, `stroke-width 1.75`, `currentColor`, cantos arredondados e
`aria-hidden`. O mapa dos **10 ícones de projeto** aceitos pelo backend (`layers`, `network`, `bar`,
`database`, `cloud`, `code`, `parking`, `book`, `rocket`, `film`) é fechado: um valor desconhecido
cai em `layers`. Nunca se renderiza SVG ou HTML vindo da API.

**Justificativa**: o Lucide tem desenhos parecidos, mas não iguais (o `parking`, o `network` e o
`zap` do protótipo são próprios). A constituição aceita pacote de ícones "só se mantiver esse
estilo"; trocar os desenhos seria divergência visual. O mapa do protótipo já está pronto e pesa
poucos KB.

**Alternativas**: Lucide React com `strokeWidth={1.75}`. Rejeitada pelos desenhos diferentes.

## 6. Markdown seguro

**Decisão**: `react-markdown` + `remark-gfm` (tabelas, listas de tarefas e riscado, pedidos no
briefing §14 para a especificação técnica). Configuração única num componente `Markdown`:
- **sem** `rehype-raw`: HTML aparece como texto (padrão seguro da biblioteca);
- `urlTransform` que aceita só `http:` e `https:`; outros esquemas viram texto sem link;
- links com `target="_blank"` e `rel="noopener noreferrer"`;
- imagens no Markdown **não** são renderizadas (viram o texto alternativo), para não carregar mídia
  externa não prevista no contrato;
- mapeamento dos elementos para a escala tipográfica (`h2` → `section-title sm`, `p` → `body-lg`,
  `code` → `mono`).

O mesmo componente renderiza a apresentação, a especificação técnica e as pré-visualizações dos
editores, o que garante que o proprietário vê exatamente o que o visitante verá.

A ocultação de "Pontos a confirmar" para visitantes (FR-022) é feita antes da renderização:
o texto é dividido por títulos de nível 2, e a seção com esse título é removida só na visão
pública.

**Alternativas**: `marked` + `DOMPurify` (gera HTML e exige `dangerouslySetInnerHTML`, o que
aumenta a superfície de XSS); `markdown-it` (idem). Rejeitadas.

## 7. Cliente HTTP

**Decisão**: um módulo `api/http.ts` sobre `fetch` nativo, responsável por:
- URL base vinda da variável de ambiente `VITE_API_BASE_URL` (padrão `http://localhost:8000`),
  fixada no build;
- enviar `Authorization: Bearer` só nas chamadas marcadas como privadas;
- converter o envelope `{ error: { code, message, details } }` num `ApiError` tipado, guardando
  o `X-Request-ID`;
- em **401** numa chamada privada, emitir o evento de "sessão inválida" (FR-026), que o contexto de
  sessão trata num lugar só;
- prefixar a URL base nas URLs de mídia relativas (`/media/...`);
- nunca registrar token, senha nem corpo de login em log.

Sobre ele, `api/projects.ts`, `api/auth.ts` e `api/narration.ts` expõem funções tipadas, uma por
endpoint. Os componentes só conhecem essas funções.

**Alternativas**: Axios (resolveria o progresso de upload, mas só para isso; o XHR nativo basta),
TanStack Query (cache e polling prontos, mas o volume é pequeno e o polling é um único hook).
Rejeitadas.

## 8. Upload com progresso real

**Decisão**: `XMLHttpRequest` nativo, encapsulado em `api/upload.ts`, com `FormData` (campo `file`)
e `xhr.upload.onprogress` para a porcentagem **real** de bytes enviados. Aborto por
`xhr.abort()` ("Cancelar envio"). Ao chegar a 100% dos bytes, a interface mostra
"Validando vídeo…" (sem porcentagem inventada) até a resposta do backend, que faz ffprobe e capa.

Validação prévia no navegador (FR-038), sem dependência:
- extensão `.mp4` e tipo `video/mp4`;
- tamanho ≤ limite configurado;
- duração lida carregando só os metadados do arquivo num elemento de vídeo oculto (`URL` de objeto,
  `preload="metadata"`), ≤ limite configurado. Se o navegador não conseguir ler os metadados, o
  arquivo segue para o backend, que é a validação definitiva.

A mesma URL de objeto serve de **pré-visualização local** do vídeo escolhido enquanto ele sobe
(briefing §8), e é liberada no fim.

Os limites vêm de variáveis de ambiente do frontend (`VITE_MAX_VIDEO_SIZE_MB=500`,
`VITE_MAX_VIDEO_DURATION_SECONDS=600`), com os mesmos nomes e padrões do backend, para acompanhar
a configuração efetiva (briefing §8). O contrato não tem rota que informe os limites; a diferença
fica documentada como lacuna **GAP-03**.

**Alternativas**: `fetch` com corpo em stream (não há progresso de upload confiável nos navegadores
atuais); upload retomável (fora da V1, Constituição VII). Rejeitadas.

## 9. Estado da aplicação

**Decisão**: hooks do React, sem store global:
- `SessionProvider`: token, `expiresAt`, estado (`checking`, `anonymous`, `owner`), login, logout,
  aviso de expiração e reação ao evento de sessão inválida;
- `ToastProvider`: um toast por vez (FR-050);
- dados de página por hooks por página (`usePublishedProjects`, `useOwnerProjects`,
  `useProject`), com cancelamento ao sair da rota;
- `usePolling(fn, 3000, ativo)`: consulta `GET /projects/{id}/narration` enquanto texto ou áudio
  estiver `processing`, pausa com a aba oculta e para ao desmontar;
- `useUpload(projectId)`: estado local da máquina de envio ([data-model §4](./data-model.md)).

**Justificativa**: dois contextos pequenos cobrem o que é realmente global. O briefing §18 pede para
evitar "sistemas complexos de estado global".

**Alternativas**: Redux, Zustand, TanStack Query. Rejeitadas pelo mesmo motivo.

## 10. Sessão e armazenamento do token

**Decisão** (backend P-05 aprovada): token **em memória + `sessionStorage`**, com `expiresAt`
calculado do `expires_in` do login e reconfirmado por `GET /auth/me` ao abrir a aba.

Mitigações de XSS, já que um script injetado conseguiria ler o `sessionStorage`:
- **CSP restritiva** por `<meta http-equiv="Content-Security-Policy">` no `index.html` (não há
  servidor próprio), **injetada só no build de produção** por um `transformIndexHtml` com
  `apply: 'build'` no `vite.config.ts` (sem dependência nova). No `npm run dev` ela não é aplicada,
  porque o dev server do Vite e o plugin React injetam um script inline de recarga que a política
  bloquearia. A política vale para `npm run build`/`npm run preview` e para os testes que rodam
  sobre o build: `default-src 'self'`; `script-src 'self'` (sem scripts inline); `style-src
  'self' https://fonts.googleapis.com`; `font-src https://fonts.gstatic.com`; `img-src`, `media-src`
  e `connect-src` limitados a `'self'` e à origem da API; `object-src 'none'`; `base-uri 'self'`.
  `frame-ancestors` não funciona por `<meta>` e fica como cabeçalho recomendado para a hospedagem;
- nenhum `dangerouslySetInnerHTML` no código (verificado por busca no portão de tokens);
- Markdown sem HTML (§6) e ícones só por mapa fechado (§5);
- nenhum script de terceiros (analytics, widgets);
- `sessionStorage` (não `localStorage`): fechar a aba encerra a sessão, e outras abas não herdam;
- token nunca em URL, log, mensagem de erro ou relatório de teste.

O botão "Sair" apaga memória e `sessionStorage`. Não há revogação no servidor (backend D-02), então
um token copiado vale até expirar; risco aceito pelo backend.

**Alternativas**: cookie HttpOnly (mais seguro contra XSS, mas exige mudança no backend e no
contrato, proibida sem autorização). Fica como evolução recomendada.

## 11. Mocks para desenvolvimento paralelo

**Decisão**: **adaptador de API trocável** escolhido por variável de ambiente
(`VITE_API_MODE=http|mock`). As funções de `api/*.ts` têm duas implementações com a mesma
assinatura: `http` (real) e `mock` (em memória, no próprio navegador). Os componentes não mudam.

O mock:
- tem dados iniciais (publicados, rascunhos, com e sem vídeo, com narração, com áudio, com áudio
  desatualizado, com falhas) tipados pelos mesmos tipos do contrato;
- simula o login (credencial de desenvolvimento documentada no quickstart), o 401 com mensagem
  única, o bloqueio 429 e a expiração (TTL encurtável por `VITE_MOCK_SESSION_SECONDS`);
- simula o upload com progresso por eventos de tempo e os erros 413/415/422 por regra (nome do
  arquivo com `invalid`, tamanho, duração lida);
- simula a narração e o áudio com `processing` por alguns segundos e falhas forçáveis;
- serve mídia de exemplo de `public/mock-media/` (vídeo curto H.264, capa e MP3), só no modo mock;
- aplica a mesma regra de badges e os mesmos códigos de erro do contrato §6.

O mock não entra no bundle de produção: a importação é condicional ao modo e eliminada no build.

**Alternativas**: MSW (intercepta `fetch` e XHR na rede, ótimo para testes, mas a simulação do
progresso de upload não é natural e é mais uma dependência); servidor mock separado (mais um
processo). Os testes E2E usam o modo mock e, nos fluxos de contrato, `page.route` do Playwright.

## 12. Estratégia de testes

**Decisão**:
- **Vitest + @testing-library/react + jsdom**: regra de badges (todas as combinações do
  contrato §2.5), validação de arquivo e de formulários (limites D-13), conversão de erros,
  `Markdown` (HTML como texto, links não `http(s)`, ocultação de "Pontos a confirmar"),
  `SessionProvider` (expiração, 401), `usePolling`, componentes únicos e seus estados.
- **Playwright** (Chromium, Firefox e WebKit; larguras 1440, 1024, 375 e 320):
  - E2E em modo mock: navegar, filtro, abrir projeto, login (ok, erro, bloqueio), expiração, criar,
    editar, enviar vídeo (progresso, cancelar, falha, repetir), narrar, editar texto, gerar áudio,
    publicar (pendências e aviso), despublicar, excluir;
  - E2E de integração com o backend real (`E2E_API=real`), para os fluxos críticos da constituição;
  - **acessibilidade** com `@axe-core/playwright` em todas as páginas e estados principais (sem
    violações sérias ou críticas) e um roteiro de teclado;
  - **comparação visual**: capturas do protótipo (aberto direto do arquivo, somente leitura) e da
    aplicação no mesmo estado, nas 3 larguras do portão visual, com relatório lado a lado; as
    diferenças esperadas são as da tabela de desvios da spec.
- **Contrato**: testes que validam respostas reais do backend contra os tipos (campos obrigatórios,
  enums de estado, ausência de campos privados na visão pública).
- **Performance**: Lighthouse (CLI) nas páginas públicas com perfil mobile e 4G simulado; medição
  do início do vídeo (do clique ao primeiro quadro, por evento `playing`) com vídeo de 200 MB,
  registrando hardware, rede e navegador (briefing §20).

**Alternativas**: Jest (mais lento e sem integração nativa com Vite), Cypress (sem WebKit).
Rejeitadas.

## 13. Vídeo e áudio

**Decisão**: elementos nativos:
- `<video>` com `preload="none"`, `poster` = capa do projeto e a moldura e o botão de play do
  protótipo sobrepostos. Ao clicar, a moldura sai e os controles nativos assumem (pausar, buscar,
  volume, tela cheia, teclado). O backend entrega com HTTP Range e faststart, o que permite começar
  antes do download completo (SC-003);
- `<audio>` com `preload="none"` e **controles próprios** no painel "Narração IA" (tocar/pausar,
  barra de progresso como `input range` acessível, tempo em Geist Mono, volume), desenhados com os
  tokens, porque os controles nativos de áudio fogem da identidade do protótipo;
- um coordenador simples garante que só uma mídia toca por vez (FR-017);
- erro de carga em mídia de rascunho → recarrega o projeto uma vez para obter URLs assinadas novas
  (FR-018).

Nenhum vídeo carrega na abertura do portfólio: cards mostram só ícone e textos, como o protótipo;
a página do projeto carrega a capa, e o vídeo só depois do play.

**Alternativas**: players de terceiros (Plyr, Video.js): trazem tema próprio, que a constituição
proíbe. Rejeitados.

## 14. Fontes, imagens e conteúdo estático

**Decisão**:
- Google Fonts com `preconnect` e `display=swap`, exatamente como o protótipo (Princípio V);
- avatar e ilustração do hero como arquivos em `public/` (a ilustração vira um SVG estático,
  o avatar um WebP/AVIF com `width`/`height`), nunca base64 (Princípio V);
- conteúdo estático em **arquivos JSON tipados** em `app/content/` (perfil, competências,
  experiência, habilidades, certificações, sobre, canais, links) e o currículo em
  `public/curriculo.pdf`. Esquema em [contracts/content-schema.md](./contracts/content-schema.md).

**Alternativas**: Markdown com frontmatter para o conteúdo (mais um parser sem ganho), CMS
(fora da V1, backend D-07). Rejeitadas.

## 15. Lacunas do contrato encontradas

Documentadas para avaliação conjunta, **sem alterar o contrato** (briefing §17):

| # | Lacuna | Comportamento adotado |
|---|--------|------------------------|
| GAP-01 | O contrato expõe só `prompt_version`, não o texto do prompt do sistema | Quadro mostra a versão e "Definido pela equipe" (spec FR-043) |
| GAP-02 | `GET /projects` (pública) não traz estados internos dos publicados | No modo proprietário, leitura autenticada de `GET /projects/{id}` por publicado, em paralelo limitado a 4 |
| GAP-03 | Nenhuma rota informa os limites de upload configurados | Limites repetidos em variáveis de ambiente do frontend com os mesmos nomes e padrões |
| GAP-04 | `/auth/me` devolve `username`, não o nome de exibição | Nome e foto vêm do conteúdo de perfil (spec FR-028) |
| GAP-05 | A resposta de `POST /publish` traz `warnings`, que o §2.2 não lista (está nas tasks do backend como `PublishResponse`) | O tipo do frontend aceita `warnings` opcional |
| GAP-06 | O `GET /projects/{id}/narration` não traz `narration_error` legível além do código | Mensagens em pt-BR mapeadas por código no frontend ([contracts/api-consumption.md](./contracts/api-consumption.md)) |
