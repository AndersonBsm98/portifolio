# Feature Specification: Refinamento de conteúdo e do player do portfólio

**Feature Branch**: `003-frontend-content-refresh`

**Created**: 2026-11-30

**Status**: Draft

**Input**: User description: "Clarify — Refinamento do frontend do portfólio profissional: atualizar título, descrição e competências da Home; adaptar o player de vídeo da página de projeto à proporção original do vídeo; atualizar experiência, formação, habilidades, certificações e links das redes profissionais. Alterações exclusivamente no frontend, com conteúdo estático, preservando identidade visual, componentes e funcionalidades existentes."

## Contexto

O portfólio (features 001 e 002) está implementado. O conteúdo profissional exibido hoje ainda contém textos
genéricos e de exemplo (empresas "Empresa atual" e "Empresa anterior", certificações de AWS, Google Cloud e dbt
com a nota "Exemplos — substitua pelas suas.", links que apontam só para a página inicial do LinkedIn e do
GitHub, e-mail `contato@example.com`). Esta feature substitui esse conteúdo pelas informações reais do
proprietário e corrige a apresentação de vídeos que não estão em 16:9.

Não se trata de reconstruir a aplicação. Layout, componentes, tokens, rotas, estúdio, autenticação, upload e
narração por IA permanecem como estão.

## Clarifications

### Session 2026-11-30

- Q: URLs das credenciais Databricks? → A: Data Engineer Associate
  `https://credentials.databricks.com/5b1c98ce-e321-4414-b2db-c22f6af1eabf#acc.1EndJ8vm`; SQL Analytics
  Knowledge Badge `https://credentials.databricks.com/e5ddae87-1a2d-4a36-a10a-c85350a8b51a#acc.H2GwjmXb`. As duas
  exibem "Ver credencial".
- Q: Perfis profissionais? → A: LinkedIn `https://www.linkedin.com/in/andersonbsmartins/`; GitHub
  `https://github.com/AndersonBsm98`.
- Q: Demais dados de exemplo? → A: e-mail `andersonmxrtins@gmail.com`; link de formação da página Sobre
  renomeado para a instituição, UNOPAR. "Site externo" não recebeu URL real e é removido.

## User Scenarios & Testing *(mandatory)*

As histórias seguem as fases de implementação pedidas pelo proprietário. Cada uma pode ser entregue e validada
sozinha.

### User Story 1 - Home apresenta o novo posicionamento profissional (Priority: P1)

Um recrutador abre a página inicial e entende em poucos segundos que o proprietário atua como Engenheiro de
Dados e Engenheiro de Software, lê a nova descrição e vê as seis competências principais.

**Why this priority**: a Home é a primeira impressão e hoje mostra só "Engenheiro de Dados" com uma descrição
antiga. É a mudança de maior visibilidade.

**Independent Test**: abrir `/` em 1440 px, 1024 px e 375 px e conferir título, descrição, as seis
competências e a seção de projetos em destaque inalterada.

**Acceptance Scenarios**:

1. **Given** um visitante na Home, **When** a página carrega, **Then** o título profissional exibido é
   exatamente "Engenheiro de Dados • Engenheiro de Software".
2. **Given** um visitante na Home, **When** a página carrega, **Then** a descrição exibida é exatamente
   "Uno engenharia de dados e engenharia de software para arquitetar soluções escaláveis, construir pipelines
   eficientes e transformar desafios de negócio em tecnologia, com foco em qualidade e boas práticas."
3. **Given** a Home em 1440 px de largura, **When** a descrição é exibida, **Then** ela ocupa no máximo três
   linhas.
4. **Given** a Home, **When** a seção de competências é exibida, **Then** aparecem, nesta ordem, "Engenharia e
   modelagem de dados", "Bancos de dados", "Cloud Computing — Azure", "Arquitetura de software", "Qualidade e
   testes de software" e "Escalabilidade de soluções", no mesmo componente visual de hoje, cada uma com um ícone
   do conjunto existente.
5. **Given** a Home, **When** a seção de projetos em destaque é exibida, **Then** ela se comporta exatamente
   como antes desta feature.

---

### User Story 2 - Vídeo do projeto respeita o formato original (Priority: P1)

Um visitante abre a página de um projeto cujo vídeo foi gravado na vertical (por exemplo, tela de celular). O
player aparece em formato vertical, centralizado e inteiro, sem faixas pretas desproporcionais, sem cortes e
sem distorção. Vídeos horizontais e quadrados também aparecem no próprio formato.

**Why this priority**: hoje o espaço do vídeo é sempre 16:9. Um vídeo vertical fica pequeno no meio de uma
área larga e a capa antes do play é cortada. É o defeito visível mais perceptível na página de projeto.

**Independent Test**: publicar (ou usar já publicados) três projetos com vídeos 9:16, 16:9 e 1:1 e abrir cada
página de projeto em 1440 px e 375 px, antes e depois de dar play.

**Acceptance Scenarios**:

1. **Given** um projeto com vídeo vertical, **When** a página do projeto carrega, **Then** a área do vídeo
   (capa e play) tem a proporção do vídeo, fica centralizada horizontalmente e a capa não é cortada.
2. **Given** um projeto com vídeo vertical em tela de desktop, **When** a página carrega, **Then** a altura do
   player não ultrapassa a área visível da janela, e o vídeo inteiro cabe na tela sem rolagem.
3. **Given** um projeto com vídeo horizontal, **When** a página carrega, **Then** o player ocupa a largura
   disponível na proporção do vídeo, como hoje para vídeos 16:9.
4. **Given** um projeto com vídeo quadrado, **When** a página carrega, **Then** o player é quadrado e
   centralizado, dentro dos limites da tela.
5. **Given** qualquer projeto com vídeo, **When** o visitante dá play, **Then** o vídeo toca na mesma área,
   sem mudar de tamanho, sem esticar, cortar ou distorcer, com os controles, a tela cheia, a duração e a
   narração por IA funcionando como antes.
6. **Given** uma tela de 320 px de largura, **When** um vídeo de qualquer formato é exibido, **Then** não há
   rolagem horizontal.

---

### User Story 3 - Trajetória profissional e acadêmica real (Priority: P2)

Um recrutador abre a página de Experiência e vê a trajetória real: formação no Serratec, a posição atual de
Engenheiro de Dados na INFO4, a graduação em Engenharia de Software na UNOPAR em andamento e o nível de inglês.

**Why this priority**: a página hoje mostra empresas e graduação fictícias, o que prejudica a credibilidade.

**Independent Test**: abrir `/experiencia` e conferir cada item, datas, situação e a distinção entre
experiência profissional e formação.

**Acceptance Scenarios**:

1. **Given** a página de Experiência, **When** ela carrega, **Then** aparece a INFO4 com o cargo "Engenheiro de
   Dados", período "set. 2025 — atual" e destacada como experiência vigente.
2. **Given** a página de Experiência, **When** ela carrega, **Then** aparece o Serratec — Parque Tecnológico da
   Região Serrana, como formação em tecnologia, de janeiro a agosto de 2025 (8 meses), em Petrópolis, RJ,
   indicado como início da trajetória na área.
3. **Given** a página de Experiência, **When** ela carrega, **Then** aparece a UNOPAR, curso de Engenharia de
   Software, início em setembro de 2026, situação "cursando", identificada como formação acadêmica.
4. **Given** a página de Experiência, **When** ela carrega, **Then** aparece o inglês, nível básico a
   intermediário, curso em andamento, com maior facilidade em leitura e escrita e conversação em
   desenvolvimento.
5. **Given** a página de Experiência, **When** ela carrega, **Then** nenhum item antigo de exemplo ("Empresa
   atual", "Empresa anterior", "Faculdade", "Sistemas de Informação") é exibido.

---

### User Story 4 - Habilidades atualizadas (Priority: P2)

Um recrutador abre a página de Habilidades e encontra as tecnologias que o proprietário usa hoje, agrupadas em
sete categorias, sem a categoria de observabilidade.

**Why this priority**: as habilidades orientam a triagem técnica e hoje listam ferramentas que não refletem o
trabalho atual.

**Independent Test**: abrir `/habilidades` e comparar categorias e itens com a lista de FR-020.

**Acceptance Scenarios**:

1. **Given** a página de Habilidades, **When** ela carrega, **Then** as categorias e itens são exatamente os de
   FR-020, na ordem definida, com o mesmo padrão visual de hoje.
2. **Given** a página de Habilidades, **When** ela carrega, **Then** não existe categoria de observabilidade
   nem os itens Grafana, Great Expectations, TypeScript, dbt, S3, Glue e GCP.

---

### User Story 5 - Certificações reais com link verificável (Priority: P2)

Um recrutador abre a página de Certificações, vê as duas credenciais Databricks e consegue abrir a página
oficial de cada uma para verificar.

**Why this priority**: certificações de exemplo comprometem a credibilidade; um link verificável aumenta a
confiança.

**Independent Test**: abrir `/certificacoes`, conferir os dois itens e clicar no link de cada credencial.

**Acceptance Scenarios**:

1. **Given** a página de Certificações, **When** ela carrega, **Then** aparecem só "Databricks Certified Data
   Engineer Associate" (Databricks, julho de 2026, certificação profissional) e "Databricks SQL Analytics
   Knowledge Badge" (Databricks, maio de 2026, Knowledge Badge).
2. **Given** uma certificação com link fornecido pelo proprietário, **When** o visitante aciona o link,
   **Then** a página oficial da credencial abre em nova aba.
3. **Given** a página de Certificações, **When** ela carrega, **Then** a nota "Exemplos — substitua pelas
   suas." e as certificações AWS, Google Cloud e dbt não aparecem.

---

### User Story 6 - Redes profissionais levam aos perfis reais (Priority: P3)

Um visitante clica em LinkedIn ou GitHub (na página Sobre, na barra lateral ou em Contato) e chega ao perfil
do proprietário, não à página inicial da rede.

**Why this priority**: é uma correção pequena, mas um link genérico interrompe a jornada do recrutador.

**Independent Test**: acionar cada link de LinkedIn e GitHub do site e conferir o destino.

**Acceptance Scenarios**:

1. **Given** qualquer ponto do site que exiba um link de LinkedIn, **When** o visitante o aciona, **Then** abre
   o perfil oficial informado pelo proprietário.
2. **Given** qualquer ponto do site que exiba um link de GitHub, **When** o visitante o aciona, **Then** abre o
   perfil oficial informado pelo proprietário.
3. **Given** a página Sobre, **When** ela carrega, **Then** o texto de apoio de cada link mostra o endereço real
   do perfil, sem reticências de exemplo ("linkedin.com/in/…", "github.com/…").

---

### User Story 7 - Validação visual, funcional e responsiva (Priority: P3)

Após as fases anteriores, o proprietário verifica que nada quebrou: estúdio, login, upload, geração de
narração, filtros de projetos e navegação continuam funcionando, e as páginas alteradas seguem o design
Nocturne em todos os tamanhos de tela.

**Why this priority**: é a fase de fechamento; depende das anteriores.

**Independent Test**: rodar a suíte de testes existente e a comparação visual nas larguras 1440, 1024, 375 e
320 px.

**Acceptance Scenarios**:

1. **Given** todas as fases concluídas, **When** os testes automatizados existentes rodam, **Then** todos
   passam, com ajustes apenas nas verificações que conferem o conteúdo antigo.
2. **Given** as páginas alteradas, **When** verificadas em 1440, 1024, 375 e 320 px, **Then** não há rolagem
   horizontal, texto cortado ou sobreposição.

---

### Edge Cases

- **Proporção ainda desconhecida**: enquanto a capa ou os dados do vídeo não carregaram, o player mostra o
  formato padrão atual (16:9). Quando a proporção chega, o espaço se ajusta uma única vez, antes do play.
- **Projeto sem capa**: a proporção é obtida do próprio vídeo ao dar play. Até lá vale o formato padrão com a
  ilustração decorativa atual.
- **Vídeo muito vertical ou muito largo** (por exemplo, 9:21 ou 32:9): o player é limitado à altura visível da
  janela e à largura do conteúdo, mantendo a proporção e centralizado.
- **Tela cheia**: o comportamento nativo de tela cheia continua igual para qualquer formato.
- **Prévia do envio no estúdio**: usa o mesmo componente de vídeo. Deve continuar funcionando e, ao herdar o
  ajuste de proporção, não pode quebrar o fluxo de upload.
- **Certificação sem link**: se algum link não for fornecido, a certificação aparece sem o link, nunca com um
  endereço inventado.
- **Descrição da Home em telas menores**: abaixo do desktop, a descrição pode passar de três linhas; não pode
  ser truncada.
- **Nomes longos** ("Serratec — Parque Tecnológico da Região Serrana", "Databricks Certified Data Engineer
  Associate") quebram linha sem estourar o layout em 320 px.

## Requirements *(mandatory)*

### Functional Requirements

**Fase 1 — Página inicial**

- **FR-001**: A Home MUST exibir o título profissional "Engenheiro de Dados • Engenheiro de Software".
- **FR-002**: A Home MUST exibir a descrição "Uno engenharia de dados e engenharia de software para arquitetar
  soluções escaláveis, construir pipelines eficientes e transformar desafios de negócio em tecnologia, com foco
  em qualidade e boas práticas.", em no máximo três linhas a 1440 px, sem truncamento em nenhuma largura.
- **FR-003**: A seção de competências MUST exibir as seis competências da User Story 1, na ordem dada, no
  componente atual, cada uma com um ícone já existente no sistema.
- **FR-004**: A seção de projetos em destaque MUST permanecer inalterada.
- **FR-005**: O título e a descrição do site usados na aba do navegador e na prévia de links compartilhados
  MUST refletir o novo título profissional e a nova descrição, para não contradizer a Home.

**Fase 2 — Player de vídeo na página de projeto**

- **FR-006**: O player da página de projeto MUST assumir a proporção original do vídeo (vertical, horizontal
  ou quadrada), antes e depois do play.
- **FR-007**: O conteúdo (capa e vídeo) MUST NOT ser esticado, cortado ou distorcido.
- **FR-008**: O player MUST ficar centralizado horizontalmente no espaço do conteúdo.
- **FR-009**: A altura do player MUST NOT passar da altura visível da janela, descontada a margem do layout, e
  a largura MUST NOT passar da coluna de conteúdo, em qualquer largura de tela.
- **FR-010**: A proporção MUST ser descoberta a partir da capa ou do próprio vídeo, sem nenhuma mudança na API,
  no backend ou no banco.
- **FR-011**: Enquanto a proporção é desconhecida, o player MUST usar o formato padrão atual (16:9); o ajuste
  ao formato real MUST acontecer no máximo uma vez e antes do play, sem pular de tamanho durante a reprodução.
- **FR-012**: Reprodução, controles, tela cheia, pílulas de duração e nome do arquivo, narração por IA, upload
  e a prévia do estúdio MUST continuar funcionando como antes.

**Fase 3 — Experiência e formação**

- **FR-013**: A página de Experiência MUST exibir somente os itens INFO4, Serratec, UNOPAR e Inglês, com os
  dados das User Stories 3, e remover todos os itens de exemplo.
- **FR-014**: INFO4 MUST aparecer como experiência profissional vigente, cargo "Engenheiro de Dados", desde
  setembro de 2025, com o destaque de item atual que o componente já oferece.
- **FR-015**: Serratec MUST aparecer como formação em tecnologia, janeiro a agosto de 2025 (8 meses),
  Petrópolis, RJ, descrita como início da trajetória profissional na área.
- **FR-016**: UNOPAR MUST aparecer como formação acadêmica, Engenharia de Software, desde setembro de 2026,
  situação "cursando".
- **FR-017**: Inglês MUST aparecer com nível básico a intermediário, curso em andamento, maior facilidade em
  leitura e escrita e conversação em desenvolvimento.
- **FR-018**: O visitante MUST conseguir distinguir experiência profissional de formação (acadêmica, técnica e
  de idioma), reutilizando o componente de linha do tempo atual.
- **FR-019**: Os itens MUST seguir ordem cronológica reversa (mais recente primeiro), com o item atual em
  destaque.

**Fase 4 — Habilidades**

- **FR-020**: A página de Habilidades MUST exibir exatamente estas categorias e itens, nesta ordem:
  1. Linguagens de programação: Python, SQL, Java.
  2. Orquestração e transformação de dados: Databricks, Apache Airflow.
  3. Business Intelligence e visualização de dados: Power BI, Tableau.
  4. Cloud Computing: Microsoft Azure, Amazon Web Services (AWS).
  5. Processamento de dados: Apache Spark.
  6. Bancos de dados: PostgreSQL, SQLite.
  7. Engenharia de software: Arquitetura de software, Boas práticas de desenvolvimento, Testes de software,
     Escalabilidade.
- **FR-021**: A categoria de observabilidade e todos os itens que não estão em FR-020 MUST ser removidos.
- **FR-022**: O padrão visual dos grupos e chips de habilidade MUST ser mantido.

**Fase 5 — Certificações**

- **FR-023**: A página de Certificações MUST exibir somente "Databricks Certified Data Engineer Associate"
  (Databricks, emitida em julho de 2026, certificação profissional) e "Databricks SQL Analytics Knowledge
  Badge" (Databricks, emitido em maio de 2026, Knowledge Badge), da mais recente para a mais antiga.
- **FR-024**: Cada certificação MUST exibir instituição, mês e ano de emissão e tipo (certificação
  profissional ou Knowledge Badge).
- **FR-025**: Cada certificação MUST exibir o link "Ver credencial", aberto em nova aba, com estas URLs
  exatamente como fornecidas:
  - Databricks Certified Data Engineer Associate:
    `https://credentials.databricks.com/5b1c98ce-e321-4414-b2db-c22f6af1eabf#acc.1EndJ8vm`
  - Databricks SQL Analytics Knowledge Badge:
    `https://credentials.databricks.com/e5ddae87-1a2d-4a36-a10a-c85350a8b51a#acc.H2GwjmXb`
- **FR-026**: Nenhuma URL, identificador de credencial ou data de validade MUST ser inventado; a nota de
  exemplo da página MUST ser removida.

**Fase 6 — Redes profissionais**

- **FR-027**: Todos os links de LinkedIn e GitHub do site (página Sobre, barra lateral e Contato) MUST apontar
  para os perfis oficiais do proprietário, e o texto de apoio da página Sobre MUST mostrar o endereço real:
  - LinkedIn: `https://www.linkedin.com/in/andersonbsmartins/` (texto de apoio
    "linkedin.com/in/andersonbsmartins").
  - GitHub: `https://github.com/AndersonBsm98` (texto de apoio "github.com/AndersonBsm98").
- **FR-028**: Os demais dados de exemplo ainda visíveis nos mesmos componentes MUST ser tratados assim:
  - E-mail de contato: `andersonmxrtins@gmail.com`, no lugar de `contato@example.com`.
  - Link de formação da página Sobre: passa a se chamar "Formação · UNOPAR", com o texto de apoio "Engenharia
    de Software · cursando", e leva à página de Experiência do próprio site (não há URL externa fornecida).
  - Link "Site externo" da barra lateral (`example.com`): removido, porque nenhum site real foi fornecido.

**Restrições (todas as fases)**

- **FR-029**: Todo o conteúdo desta feature MUST continuar estático, nos arquivos de conteúdo já existentes no
  frontend, sem nova tabela, rota de API, tela administrativa ou gerenciamento dinâmico.
- **FR-030**: Backend, banco, contratos da API e autenticação MUST NOT ser alterados.
- **FR-031**: Nenhuma dependência nova MUST ser adicionada.
- **FR-032**: Identidade visual, tokens e componentes atuais MUST ser preservados; mudanças fora das páginas e
  do player citados MUST NOT ocorrer.

### Key Entities *(include if feature involves data)*

- **Perfil**: nome, título profissional, descrição da Home, título e descrição do site.
- **Competência**: rótulo e ícone; seis itens ordenados.
- **Item da trajetória**: instituição, título (cargo, curso ou idioma), período, local (opcional), resumo,
  tipo (experiência profissional ou formação) e se é atual.
- **Grupo de habilidades**: nome da categoria e lista ordenada de itens.
- **Certificação**: nome, instituição, mês e ano de emissão, tipo (certificação profissional ou Knowledge
  Badge) e link opcional da credencial.
- **Link profissional**: rede (LinkedIn, GitHub, e-mail), rótulo e endereço.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 100% dos textos de exemplo listados nesta spec (empresas fictícias, certificações de exemplo, nota
  "Exemplos — substitua pelas suas.", links genéricos e e-mail de exemplo) deixam de aparecer no site público.
- **SC-002**: Em vídeos 9:16, 16:9 e 1:1, a diferença entre a proporção do player e a do vídeo é zero (sem
  faixas pretas internas nem cortes) em 1440 px e 375 px.
- **SC-003**: Um vídeo vertical cabe inteiro na janela em 1440×900 e 375×667, sem rolagem para ver o vídeo.
- **SC-004**: A troca do formato padrão para o formato real do vídeo não gera deslocamento de layout acima da
  meta da constituição (CLS ≤ 0.1) na página de projeto. **Exceção aprovada em 2026-11-30**: medido 0,109
  com vídeo vertical no mobile; registrada no Complexity Tracking do `plan.md`, com prazo de reavaliação.
- **SC-005**: A descrição da Home ocupa no máximo 3 linhas em 1440 px.
- **SC-006**: 100% dos links de LinkedIn, GitHub e certificações levam ao destino oficial informado pelo
  proprietário.
- **SC-007**: Nenhuma página alterada apresenta rolagem horizontal em 320 px, e a verificação de
  acessibilidade continua sem violações sérias ou críticas.
- **SC-008**: Todos os fluxos existentes (navegar, abrir projeto, login, upload, gerar narração) continuam
  passando nos testes de ponta a ponta.

## Assumptions

- **Proporção a partir da capa**: a capa gerada para cada vídeo preserva a proporção da gravação, então o
  frontend conhece o formato antes do play sem mudar a API. Sem capa, a proporção vem do vídeo ao começar a
  carregar.
- **Escopo do player**: a mudança mira a página de projeto. A prévia do estúdio usa o mesmo componente e pode
  herdar o ajuste, desde que o upload continue funcionando.
- **Distinção entre experiência e formação**: feita por rótulo ou agrupamento dentro da linha do tempo
  existente, não por uma página nova.
- **Serratec** é tratado como formação em tecnologia (capacitação), não como vínculo de emprego, conforme a
  descrição do proprietário.
- **Período em formato curto** na linha do tempo (por exemplo, "jan. 2025 — ago. 2025 · 8 meses"), seguindo o
  estilo de metadados atual.
- **Ícones das competências** são escolhidos entre os já existentes no sistema; nenhum ícone novo é criado.
- **Barra lateral**: o cargo curto da barra lateral ("Data Engineer") não está no pedido e fica como está.
- **Página Sobre**: o texto de resumo atual não está no pedido e fica como está; só os links mudam.
- **Cidade** do perfil ("Rio de Janeiro, RJ") não está no pedido e fica como está.
- **Testes de conteúdo**: verificações automatizadas que conferem o conteúdo antigo podem ser atualizadas para
  o novo conteúdo; isso não conta como refatoração fora do escopo.
- **Constituição**: o conteúdo continua em arquivos de conteúdo estático (Princípio VI). O ajuste do player
  usa só tokens e o componente existente (Princípios I e II).
- **Desvios intencionais do protótipo** (Princípio I), detalhados no `research.md`:
  1. frame do vídeo na proporção real, em vez de 16:9 fixo (R2);
  2. texto do hero mais largo, para a descrição caber em até três linhas (R5);
  3. competências em 3 colunas, em vez de 4, por serem seis itens (R7);
  4. Experiência em dois blocos, "Experiência profissional" e "Formação", com a mesma linha do tempo (R8).
