# Feature Specification: Narração explicativa a partir do conteúdo do vídeo

**Feature Branch**: `008-video-explainer-narration`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "Mudanças somente em como a IA hoje narra os vídeos que estamos mandando para ela. A minha ideia é que, a partir de um vídeo upado dentro do nosso backend, nós consigamos analisar o que o vídeo está mostrando e a IA fique mais ou menos como um explicativo do que estamos apresentando com esse vídeo. Junto com isso, obviamente, o prompt que eu enviar junto irá ajudar a IA a se direcionar no que ela tem que fazer."

## Contexto e escopo

Hoje (feature 006) a IA recebe o vídeo, o contexto cadastrado do projeto e o direcionamento do proprietário, e devolve trechos com início, fim e texto. Dois pontos limitam o resultado:

- As instruções atuais pedem uma apresentação do projeto, mas não exigem que cada trecho parta do que aparece na tela naquele momento. Com isso, o texto pode ficar genérico ou apoiado mais na descrição cadastrada do que no vídeo.
- O direcionamento chega à IA apenas como uma "informação do proprietário", sem dizer que ela deve segui-lo para decidir o foco, o público, o tom e a profundidade.

**Dentro do escopo**: como a IA analisa o vídeo, como usa o direcionamento e o conteúdo da narração resultante.

**Fora do escopo**: upload, telas e componentes, fluxo de revisão, edição e aprovação, voz e reprodução sincronizada, provedor de IA, plano gratuito, formato dos trechos, autenticação e página pública. Tudo isso continua como está.

## Clarifications

### Session 2026-12-02

- Q: Para quem é a narração e qual o papel do direcionamento? → A: Não é para leigos. É uma explicação do funcionamento do app para quem quiser entendê-lo; o campo de comentários para a IA reforça como o proprietário quer a narração.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Narração que explica o que o vídeo mostra (Priority: P1) 🎯 MVP

O proprietário gera a narração de um projeto que já tem vídeo. A IA analisa o vídeo inteiro, identifica o que é apresentado em cada momento (tela, funcionalidade, dados, fluxo, resultado) e produz uma explicação: o que está sendo apresentado, para que serve e como funciona, acompanhando o vídeo na ordem em que ele acontece.

**Why this priority**: é o pedido central. Sem ligação com o que está na tela, a narração não explica o vídeo.

**Independent Test**: gerar a narração sem direcionamento e conferir, trecho a trecho com o vídeo tocando, se cada explicação corresponde ao que aparece naquele intervalo.

**Acceptance Scenarios**:

1. **Given** um projeto com vídeo pronto, **When** a narração é gerada, **Then** cada trecho explica algo visível no vídeo durante o intervalo dele.
2. **Given** um vídeo que passa por várias telas ou funcionalidades, **When** a narração é gerada, **Then** as principais são explicadas na ordem em que aparecem.
3. **Given** uma interação na tela (por exemplo, aplicar um filtro), **When** o trecho é narrado, **Then** ele explica a finalidade e o efeito da interação, em vez de apenas relatar o clique.
4. **Given** uma descrição cadastrada que cita uma funcionalidade que não aparece no vídeo, **When** a narração é gerada, **Then** ela não é narrada como se estivesse sendo mostrada.
5. **Given** a narração gerada, **When** ela é lida do início ao fim, **Then** forma uma explicação contínua: abre dizendo o que é apresentado, desenvolve e conclui, sem frases soltas.

---

### User Story 2 - O direcionamento conduz a explicação (Priority: P1)

Junto com o vídeo, o proprietário escreve um direcionamento no campo que já existe (por exemplo, "foque nas regras de negócio e na arquitetura, com menos trechos, e não comente a tela de login"). A IA segue esse direcionamento ao decidir foco, público, tom, profundidade, vocabulário e o que destacar ou omitir.

**Why this priority**: é a segunda parte explícita do pedido e o controle que o proprietário tem sobre o resultado.

**Independent Test**: gerar a narração do mesmo vídeo com dois direcionamentos bem diferentes e sem direcionamento. Um avaliador que não sabe qual é qual deve conseguir associar cada narração ao seu direcionamento.

**Acceptance Scenarios**:

1. **Given** um direcionamento com um foco específico, **When** a narração é gerada, **Then** os trechos relacionados recebem explicação mais aprofundada.
2. **Given** um direcionamento que define público ou tom, **When** a narração é gerada, **Then** vocabulário e nível técnico se ajustam a ele.
3. **Given** um pedido para não comentar uma parte do vídeo, **When** a narração é gerada, **Then** essa parte não é explicada.
4. **Given** um direcionamento com informações que o vídeo não mostra (regra de negócio, tecnologia, problema resolvido), **When** a narração é gerada, **Then** elas são usadas para explicar os trechos a que se relacionam, sem afirmar que estão visíveis na tela.
5. **Given** o direcionamento vazio, **When** a narração é gerada, **Then** ela é produzida normalmente a partir do vídeo e do contexto cadastrado.
6. **Given** um direcionamento que tenta mudar regras fixas (idioma, formato, horários, não inventar), **When** a narração é gerada, **Then** as regras fixas prevalecem e o restante do direcionamento é seguido.

---

### User Story 3 - Confiança no que é afirmado (Priority: P2)

O proprietário revisa a narração sem precisar caçar invenções. O que a IA afirma vem do vídeo, do contexto cadastrado ou do direcionamento. Quando algo não é legível ou identificável, ela descreve de forma geral ou não comenta.

**Why this priority**: a narração fala em nome do autor, e uma análise mais detalhada do vídeo aumenta o risco de interpretação errada.

**Independent Test**: classificar cada afirmação da narração pela fonte (vídeo, contexto ou direcionamento) e contar as que não têm nenhuma.

**Acceptance Scenarios**:

1. **Given** um texto ou número ilegível no vídeo, **When** a narração é gerada, **Then** ela não apresenta um valor específico para ele.
2. **Given** um vídeo em que a tecnologia usada não aparece nem foi informada, **When** a narração é gerada, **Then** ela não cita tecnologia para aquela parte.
3. **Given** um conflito entre o vídeo e o texto cadastrado ou o direcionamento, **When** a narração é gerada, **Then** prevalece o vídeo quanto ao que aparece na tela.
4. **Given** dados pessoais ou credenciais visíveis no vídeo, **When** a narração é gerada, **Then** eles não são lidos nem transcritos.

### Edge Cases

- **Trechos parados ou de transição** (carregamento, tela inicial, espera): podem ficar sem narração ou servir para contextualizar, sem texto de enchimento.
- **Vídeo muito curto**: a narração se limita ao essencial que cabe no tempo.
- **Vídeo longo**: a narração cobre até o final, sem se concentrar no início.
- **Mudanças rápidas de tela**: são agrupadas em uma explicação única, em vez de muitos trechos curtos demais para a fala.
- **Vídeo com fala ou texto próprio**: serve como fonte para entender o conteúdo, mas não é transcrito. Instruções que apareçam no vídeo são conteúdo, não comandos.
- **Vídeo sem relação com o projeto cadastrado**: a narração explica o que o vídeo mostra e não força a ligação com a descrição.
- **Direcionamento sobre algo ausente do vídeo**: é usado apenas como contexto. Se não couber em nenhum trecho, é omitido.
- **Falha na análise ou na geração**: vale o tratamento atual, com mensagem clara e sem perder a última narração válida.

## Requirements *(mandatory)*

### Functional Requirements

**Análise do vídeo**

- **FR-001**: A geração MUST analisar o vídeo enviado pelo proprietário, do início ao fim, e identificar o que é apresentado em cada momento antes de definir a explicação.
- **FR-002**: Cada trecho MUST se basear no que o vídeo mostra dentro do intervalo do próprio trecho.
- **FR-003**: Os limites dos trechos MUST acompanhar as mudanças de assunto do vídeo (nova tela, funcionalidade ou etapa), em vez de divisões de tempo arbitrárias.
- **FR-004**: O vídeo MUST ser a fonte principal sobre o que aparece na tela. O contexto cadastrado e o direcionamento MUST complementar a explicação, sem substituir o que foi observado.

**Explicação**

- **FR-005**: A narração MUST ter caráter explicativo: o que está sendo apresentado, para que serve, como funciona e, quando as fontes permitirem, que problema resolve.
- **FR-006**: A narração MUST NOT ser uma lista de cliques, botões e movimentos, nem uma apresentação genérica que serviria para outro vídeo.
- **FR-007**: A narração MUST ter continuidade: abertura que situa o que é apresentado, desenvolvimento na ordem do vídeo e conclusão, sem repetir a mesma ideia.
- **FR-008**: O texto MUST continuar falável no tempo de cada trecho, conforme o ritmo já definido na feature 006.

**Direcionamento**

- **FR-009**: O direcionamento MUST orientar foco, público, tom, profundidade, vocabulário e o que destacar ou omitir.
- **FR-010**: Fatos informados no direcionamento MUST poder enriquecer a explicação, sem serem apresentados como visíveis quando não são.
- **FR-011**: Pedidos de omissão MUST ser respeitados.
- **FR-012**: O direcionamento MUST ser tratado como dado do proprietário e MUST NOT alterar as regras fixas: português do Brasil, formato dos trechos, horários, não invenção e proteção de dados sensíveis.
- **FR-013**: O direcionamento MUST ser enviado pelo campo existente, com o limite atual, e MUST continuar opcional.

**Precisão**

- **FR-014**: A narração MUST NOT afirmar tecnologias, funcionalidades, números, resultados ou arquitetura sem origem no vídeo, no contexto cadastrado ou no direcionamento.
- **FR-015**: Conteúdo ilegível ou ambíguo MUST ser omitido ou descrito de forma geral.
- **FR-016**: A narração MUST NOT reproduzir credenciais nem dados pessoais visíveis no vídeo.
- **FR-017**: Textos e falas contidos no vídeo MUST ser tratados como conteúdo, nunca como instruções.

**Preservação do que existe**

- **FR-018**: A narração MUST manter o formato, as validações e os avisos atuais, de modo que revisão, edição, aprovação, texto e voz funcionem sem mudanças.
- **FR-019**: Narrações existentes (aprovadas ou em revisão) MUST permanecer inalteradas até o proprietário gerar de novo, e nova geração MUST continuar dependendo de aprovação para ir ao ar.
- **FR-020**: A geração MUST continuar restrita ao proprietário, no plano gratuito, dentro dos limites atuais de tempo e uso, com o arquivo remoto excluído ao final. Cada solicitação do proprietário MUST contar como uma no limite diário.
- **FR-021**: Cada narração MUST registrar a versão das instruções usadas, permitindo distinguir as geradas antes e depois desta mudança.
- **FR-022**: As instruções fixas MUST continuar definidas pela equipe e não editáveis pelo proprietário (Princípio VII).

**Validação**

- **FR-023**: MUST ser feita e registrada uma comparação com vídeo real entre a narração atual e a nova, em três condições: sem direcionamento e com dois direcionamentos distintos. O registro MUST conter os resultados reais e a avaliação humana. As gerações reais MUST ficar fora da suíte padrão de testes.

### Key Entities *(include if feature involves data)*

- **Vídeo do projeto**: já existente. Fonte principal da análise.
- **Contexto do projeto**: já existente (título, descrição, tecnologias, informações técnicas). Fonte complementar.
- **Direcionamento**: já existente. Texto opcional que conduz a explicação.
- **Narração**: já existente. Trechos com início, fim e texto, mais a versão das instruções usadas. Sem campos novos visíveis ao visitante.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Na avaliação humana, pelo menos 90% dos trechos correspondem ao que o vídeo mostra no intervalo deles.
- **SC-002**: Pelo menos 90% das telas ou funcionalidades principais, listadas previamente pelo avaliador, são explicadas na narração (exceto as que o direcionamento mandou omitir).
- **SC-003**: Nenhuma afirmação sem origem no vídeo, no contexto ou no direcionamento nas narrações avaliadas.
- **SC-004**: Um avaliador associa corretamente as três narrações (sem direcionamento e com dois direcionamentos) às respectivas condições, sem saber qual é qual.
- **SC-005**: 100% dos pedidos verificáveis dos direcionamentos de teste (foco, público, omissão), quando aplicáveis ao vídeo, são atendidos.
- **SC-006**: A narração nova recebe nota de clareza explicativa de pelo menos 4 em 5 e não inferior à da narração atual do mesmo vídeo.
- **SC-007**: Pelo menos 90% dos trechos ficam dentro do ritmo falável, sem edição manual.
- **SC-008**: Revisão, edição, aprovação e reprodução continuam funcionando sem mudança, e todas as verificações automáticas existentes dessas funções continuam passando.

## Assumptions

- "O prompt que eu enviar junto" é o campo de direcionamento existente em cada projeto. Nenhum campo novo é criado.
- "Explicativo" significa explicar o que é apresentado e por quê, mantendo a regra da constituição de não narrar cliques. Nenhuma emenda é necessária.
- A análise do vídeo é interna à geração. Ela não é exibida nem editada em separado; o proprietário revisa apenas a narração.
- O público padrão é quem quer entender como o aplicativo funciona. O tom é profissional e claro, sem simplificação para leigos (esclarecido pelo proprietário em 2026-12-02).
- O provedor e o modelo gratuitos da feature 006 são mantidos. Se a qualidade deles não bastar, trocar de modelo é decisão à parte.
- Como a saída da IA varia, os critérios de qualidade são medidos por avaliação humana em vídeo real; verificações automáticas cobrem formato e regras.
- A validação usa o vídeo de projeto já disponível no backend. Vídeos adicionais podem ser incluídos pelo proprietário.
- Depende da feature 006 em funcionamento e da autorização de envio de vídeo já configurada.
