# Feature Specification: Backend do Portfólio Profissional

**Feature Branch**: `001-portfolio-backend`

**Created**: 2026-11-27

**Status**: Draft (sincronizada com o plan aprovado e com a Constituição v2.0.0 em 2026-11-27)

**Input**: User description: "Definir os requisitos e as responsabilidades do backend do portfólio
profissional, tomando como referência a constituição do projeto e o protótipo
`frontendRef/nocturne-prototipo-v2.html`: funcionalidades que dependem do backend, informações a
armazenar e disponibilizar, requisitos funcionais e não funcionais, limites entre backend e
frontend, autenticação, integração com IA para leitura e narração de vídeos, funcionalidades que
podem ficar só no frontend, critérios de aceitação e dúvidas a validar. Sem painel administrativo
nesta etapa; estrutura profissional, funcional e simples; sem código e sem escolha de tecnologias."

## Clarifications

### Session 2026-11-27

- Q: O estúdio dentro das páginas (criar, editar, excluir projeto, enviar vídeo, narrar) faz parte
  da V1, já que não haverá painel administrativo? → A: **Sim**, na própria aba Projetos depois do
  login, incluindo edição e exclusão (plan D-09).
- Q: O que a narração entrega? → A: uma **apresentação técnica em Markdown**, revisável e editável,
  com **áudio opcional**. Trechos temporais e sincronização com o vídeo ficam fora da V1
  (Constituição VI v2.0.0, plan D-04).
- Q: Para onde vão as mensagens de contato? → A: **sem decisão**. O formulário de contato com
  backend ficou fora da V1 (plan D-08); o destino será decidido quando a feature voltar ao escopo.
- Q: Como fica o modelo de projeto depois do apontamento C1? → A: o projeto tem `icon` e
  `upload_status` (`empty`, `uploading`, `ready`, `failed`); a narração usa `pending`,
  `processing`, `completed` e `failed`.
- Q: Quais limites valem para os cards? → A: título 3–80, descrição 1–280 (0–280 no rascunho),
  tecnologias 1–8 (0–8 no rascunho) e narração até 12.000 caracteres (plan D-13).
- Q: Qual é o identificador de login? → A: **username** e senha. A mensagem de falha é
  "Usuário ou senha inválidos." (plan D-01).

## User Scenarios & Testing *(mandatory)*

### Atores

- **Visitante**: qualquer pessoa sem login (recrutador, cliente, colega). Só lê o conteúdo público.
- **Proprietário**: o dono do portfólio (Anderson Martins), com conta criada fora do sistema (não há
  cadastro público). Ao entrar, ganha os controles de estúdio na própria aba Projetos
  ("Novo projeto", edição, exclusão, envio de vídeo, geração de narração e publicação).

### Escopo da V1

| História | Situação na V1 |
|----------|----------------|
| US1 Visitante consulta o portfólio | **Dentro**: projetos via backend. Perfil, experiência, habilidades, certificações e currículo via arquivos de conteúdo do frontend (D-07) |
| US2 Proprietário entra e sai do estúdio | **Dentro** |
| US3 Proprietário cria, edita e envia o vídeo | **Dentro** |
| US4 Apresentação técnica por IA e áudio opcional | **Dentro** |
| US5 Vídeo com narração sincronizada | **Fora da V1**: evolução futura (Constituição VI v2.0.0) |
| US6 Mensagem de contato | **Fora da V1**: evolução futura (D-08) |

### User Story 1 - Visitante consulta o portfólio (Priority: P1)

O visitante abre o site e navega por Início, Projetos (com filtro por tecnologia e página de
detalhe), Experiência, Habilidades, Certificações, Sobre e Contato. Os **projetos publicados** vêm
do backend. O restante do conteúdo vem de arquivos de conteúdo do frontend, nunca escrito no código
das telas (Constituição VI).

**Why this priority**: é a razão de existir do portfólio. Sem ela, nada mais tem valor.

**Independent Test**: com projetos publicados e sem login, percorrer a lista, o filtro e o
detalhe, conferindo que só aparecem projetos publicados e sem dados internos.

**Acceptance Scenarios**:

1. **Given** existem 5 projetos publicados, **When** o visitante abre o Início, **Then** vê os 3
   primeiros na ordem de exibição (publicação mais recente primeiro, D-14), com ícone, título,
   descrição e stack.
2. **Given** o visitante está na página Projetos, **When** escolhe a tecnologia "Airflow",
   **Then** vê apenas os projetos que listam "Airflow" na stack. A lista de filtros reflete as
   tecnologias de fato presentes nos projetos.
3. **Given** um projeto publicado, **When** o visitante abre a URL própria dele, **Then** vê
   ícone, título, descrição, stack, especificação técnica, vídeo, a apresentação técnica no
   painel "Narração IA" e, se houver, o áudio.
4. **Given** a URL de um projeto que não existe **ou** que está em rascunho, **Then** o visitante
   vê o estado "Não encontrado" do protótipo, sem erro técnico.
5. **Given** o visitante está sem login, **Then** nenhum controle de edição aparece nem pode ser
   acionado.
6. **Given** qualquer resposta pública, **Then** ela não contém o direcionamento da IA, estados
   internos, mensagens de erro de processamento nem caminhos de arquivo.

---

### User Story 2 - Proprietário entra e sai do estúdio (Priority: P1)

O proprietário clica em "Entrar", informa **usuário e senha** e passa a ver os controles de
estúdio. Ele pode sair a qualquer momento.

**Why this priority**: todo o fluxo de escrita depende de saber com segurança quem é o proprietário.

**Independent Test**: com uma conta criada fora do sistema, entrar com credenciais válidas e
inválidas e sair, conferindo o que fica visível e permitido em cada estado.

**Acceptance Scenarios**:

1. **Given** credenciais válidas, **When** o proprietário envia o formulário de login, **Then** a
   sessão é aberta por até 120 minutos, o diálogo fecha e aparece "Bem-vindo de volta, Anderson".
2. **Given** usuário ou senha incorretos, ou usuário inativo, **When** envia o formulário,
   **Then** vê "Usuário ou senha inválidos." sem indicação de qual dos dois está errado nem se o
   usuário existe.
3. **Given** 5 tentativas falhas seguidas para o mesmo usuário (ou 20 do mesmo IP) em 15 minutos,
   **When** tenta de novo, **Then** o login fica bloqueado por 15 minutos com mensagem clara.
4. **Given** uma sessão aberta, **When** clica em "Sair", **Then** o frontend descarta a sessão e as
   ações de estúdio deixam de ficar disponíveis. Depois de 120 minutos, qualquer ação de escrita
   exige novo login.
5. **Given** um visitante sem sessão, **When** tenta qualquer escrita por qualquer caminho,
   **Then** o sistema recusa a operação e o frontend abre o diálogo de login.

---

### User Story 3 - Proprietário cria, edita e envia o vídeo (Priority: P2)

O proprietário cria um projeto como rascunho, preenche ou edita os dados (ícone, título,
descrição, tecnologias, direcionamento da IA, especificação técnica), envia o vídeo de demonstração
(MP4, até 500 MB e 600 s), acompanhando o progresso, e publica quando estiver pronto. Também pode
despublicar e excluir.

**Why this priority**: os vídeos são o diferencial do portfólio.

**Independent Test**: logado, criar um rascunho só com título, enviar um vídeo válido e outros
inválidos, repetir um envio que falhou, publicar, despublicar e excluir.

**Acceptance Scenarios**:

1. **Given** sessão aberta, **When** clica em "Novo projeto", **Then** um rascunho é criado com URL
   própria, ícone padrão, estado de envio `empty` e narração `pending`, e o proprietário é levado à
   página dele.
2. **Given** um rascunho só com título, **When** o proprietário salva, **Then** o rascunho é
   gravado mesmo sem descrição, tecnologias ou vídeo.
3. **Given** um rascunho, **When** envia um MP4 de 150 MB, **Then** vê o progresso do envio, o
   estado de envio passa por `uploading` (badge Processando) e termina em `ready` (badge Vídeo
   pronto), com nome, tamanho e duração do vídeo.
4. **Given** um arquivo que não é MP4, acima de 500 MB, acima de 600 s, corrompido ou com codec
   diferente de H.264, **When** tenta enviar, **Then** o envio é recusado com o motivo, nada fica
   salvo pela metade e o estado vai para `failed` (sem vídeo anterior) ou volta para `ready` (com
   vídeo anterior).
5. **Given** um envio que falhou, **When** o proprietário envia de novo, **Then** o novo envio é
   aceito normalmente.
6. **Given** um vídeo pronto, **When** qualquer pessoa autorizada aperta play, **Then** a
   reprodução começa sem esperar o download completo e permite avançar para qualquer ponto.
7. **Given** um projeto já tem vídeo, **When** o proprietário envia outro, **Then** o novo
   substitui o anterior, e a apresentação técnica existente é **mantida** para o proprietário
   decidir se regera (D-06).
8. **Given** um rascunho com título de 3–80 caracteres, descrição de 1–280, 1–8 tecnologias,
   ícone válido, vídeo pronto e apresentação técnica, **When** o proprietário publica, **Then** o
   projeto aparece para os visitantes. Faltando qualquer item, a publicação é recusada com a lista
   do que falta.
9. **Given** um projeto, **When** o proprietário exclui e confirma, **Then** o projeto e os
   arquivos dele deixam de existir.

---

### User Story 4 - Proprietário gera e revisa a apresentação técnica por IA (Priority: P2)

Num projeto com vídeo pronto, o proprietário escreve o direcionamento técnico para a IA e aperta
"Gerar narração" (ou "Carregar e narrar"). A IA analisa o vídeo, combina essa análise com o
direcionamento e devolve uma **apresentação técnica em Markdown**. O proprietário revisa, edita ou
regera o texto e, se quiser, gera uma versão em **áudio** (opcional).

**Why this priority**: é a funcionalidade inovadora destacada no protótipo ("Cada projeto tem um
vídeo com narração sugerida por IA"), mas depende da US3.

**Independent Test**: com um vídeo pronto, gerar a apresentação, simular uma falha do serviço de
IA e um timeout, regerar, editar e gerar o áudio, conferindo os estados `pending`, `processing`,
`completed` e `failed` do texto e o estado do áudio.

**Acceptance Scenarios**:

1. **Given** um projeto com vídeo `ready`, **When** o proprietário aperta "Gerar narração",
   **Then** o status da narração passa a `processing` (badge Gerando) e a tela mostra o indicador
   de processamento, mesmo se ele sair e voltar à página.
2. **Given** a geração termina, **Then** o status vira `completed` (badge Narração pronta) e o
   texto é um Markdown em português de até 12.000 caracteres, com as seções Visão geral, Problema,
   Como funciona, Tecnologias, Decisões de engenharia, Destaques e Pontos a confirmar, sem
   tecnologias que não estejam na stack informada ou visíveis no vídeo.
3. **Given** um texto já gerado, **When** o proprietário pede uma nova geração, **Then** o sistema
   exige confirmação explícita antes de substituir o texto existente.
4. **Given** um texto gerado, **When** o proprietário o edita, **Then** a versão editada é salva e é
   ela que aparece para os visitantes quando o projeto for publicado.
5. **Given** o serviço de IA falha, ou a geração passa de 20 minutos, **Then** o status vira
   `failed` (badge Falha na narração) com opção de tentar de novo, e o texto anterior (se houver)
   não é alterado.
6. **Given** uma geração já está em andamento no projeto, **When** o proprietário pede outra,
   **Then** o sistema não inicia uma segunda geração em paralelo.
7. **Given** o proprietário está logado, **Then** vê o prompt de sistema usado na narração, mas não
   pode alterá-lo pela interface (Constituição VII). O direcionamento técnico por projeto é dado do
   proprietário e não substitui o prompt de sistema.
8. **Given** um texto revisado, **When** o proprietário pede o áudio, **Then** um MP3 é gerado a
   partir do texto atual. Se o texto for editado depois, o áudio fica desatualizado e deixa de
   aparecer para visitantes até ser gerado de novo.
9. **Given** um projeto publicado, **When** o proprietário pede uma nova geração de texto, **Then**
   o sistema recusa até o projeto ser despublicado, para nunca expor texto não revisado.

---

### User Story 5 - Visitante assiste ao vídeo com a narração sincronizada (Priority: P3) — **FORA DA V1**

**Evolução futura** (Constituição VI v2.0.0): segmentar a narração em trechos temporais
(`início → fim → texto`) e destacar o trecho correspondente ao momento do vídeo. Na V1, o visitante
lê a apresentação técnica (painel expansível "Narração IA") e, se houver, ouve o áudio da
apresentação, sem destaque de trechos.

---

### User Story 6 - Visitante envia uma mensagem de contato (Priority: P3) — **FORA DA V1**

**Evolução futura** (plan D-08). Na V1, a página Contato oferece os canais (LinkedIn, GitHub,
e-mail) a partir dos arquivos de conteúdo do frontend. Quando a história voltar ao escopo, valem os
requisitos FR-039–FR-041, e o destino das mensagens (guardar, enviar por e-mail ou os dois)
precisará ser decidido.

---

### Edge Cases

- Projeto em rascunho aberto por visitante pela URL: responde como "Não encontrado".
- Envio de vídeo abandonado ou interrompido: os arquivos parciais são removidos (no próprio erro ou,
  no máximo, depois de 24 h), e o estado de envio volta para `ready` (se havia vídeo) ou vai para
  `failed`. A retomada parcial não existe na V1.
- Processo reiniciado durante um envio: no boot, `uploading` vira `ready` (se houver um vídeo
  anterior válido) ou `failed` (se não houver).
- Vídeo corrompido, com codec diferente de H.264 ou que não pode ser lido: o envio termina com
  erro e o projeto não fica com vídeo `ready`.
- Corpo da requisição de envio maior que o limite do arquivo mais 1 MiB, mesmo com um
  `Content-Length` falso: a leitura é interrompida e o arquivo parcial é removido.
- Sessão expira durante um envio ou geração: o trabalho já iniciado no servidor conclui, e a
  próxima ação de estúdio pede login de novo.
- Duas abas do proprietário pedindo geração ou envio ao mesmo tempo: só um processamento roda, e a
  outra aba recebe a recusa e passa a ver o estado em andamento.
- IA devolve uma apresentação inválida (vazia, com mais de 12.000 caracteres ou com HTML bruto):
  o resultado é rejeitado e tratado como falha da geração.
- Geração que passa de 20 minutos: vira `failed` com motivo `TIMEOUT`. Se o processamento atrasado
  terminar depois, o resultado é descartado e não sobrescreve nada.
- Processo reiniciado durante uma geração: ela vira `failed` com motivo `INTERRUPTED` e pode ser
  pedida de novo.
- Vídeo sem conteúdo narrável (tela preta, poucos segundos): a geração termina com uma mensagem
  explicando que não foi possível gerar a apresentação.
- Registro antigo com dados fora dos limites atuais (por exemplo, título com mais de 80
  caracteres): nada é truncado; o registro continua legível e a publicação é bloqueada até a
  correção.
- Filtro de tecnologia sem projetos correspondentes: o filtro volta para "Todos".
- Serviço de IA indisponível por muito tempo: o site público continua funcionando normalmente.

## Requirements *(mandatory)*

### Mapa de funcionalidades do protótipo

| Funcionalidade do protótipo | Precisa do backend? | Motivo |
|-----------------------------|---------------------|--------|
| Navegação, sidebar, menu móvel, rotas por página | Não | Comportamento de interface |
| Perfil, competências, experiência, habilidades, certificações, links e currículo | **Não na V1** | Arquivos de conteúdo do frontend (D-07). Backend é evolução futura |
| Lista de projetos, destaques e página de detalhe | Sim (leitura) | Conteúdo dinâmico |
| Filtro de projetos por tecnologia | Não | Aplicado sobre a lista já carregada |
| Login, sessão e logout | Sim | Autenticação no servidor (Const. VII) |
| Novo projeto, edição, publicação, despublicação e exclusão | Sim (escrita) | Persistência |
| Envio de vídeo com progresso | Sim (escrita) | Armazenamento e validação |
| Reprodução do vídeo | Sim (entrega por streaming) | Const. V |
| Gerar, regerar e editar a apresentação técnica | Sim | Integração com IA e persistência |
| Ouvir voz | Sim (geração e entrega do áudio) | Áudio opcional, ver FR-034 |
| Destaque do trecho ativo durante o vídeo | — | **Fora da V1** (US5) |
| Formulário de contato | — | **Fora da V1** (US6) |
| Badges de status | Não (derivados) | O backend expõe os estados; o frontend deriva os badges (Const. VI) |
| Toasts, diálogos, animações, estados de carregamento | Não | Interface |

### Responsabilidades do backend

- Guardar e entregar os projetos publicados ao público e todos os projetos ao proprietário.
- Autenticar o proprietário e autorizar toda operação de escrita.
- Receber, validar, guardar e entregar os vídeos, mantendo o estado de envio.
- Orquestrar a narração por IA: disparar, acompanhar, validar o resultado e guardar a
  apresentação técnica em Markdown e o áudio opcional.
- Manter o estado de cada projeto (publicação, envio, narração e áudio) como fonte única de verdade.
- Guardar segredos (credenciais de IA, banco e storage) e nunca expô-los ao cliente.
- Registrar eventos operacionais e de segurança.

### Limites do frontend (exclusivamente no cliente)

- Navegação, rotas, menu móvel, foco, atalhos de teclado (`Escape`) e animações.
- Conteúdo de perfil, experiência, habilidades, certificações, canais de contato e currículo, em
  arquivos de conteúdo (D-07).
- Filtro por tecnologia e seleção dos 3 destaques do Início a partir dos dados recebidos.
- Derivação dos badges a partir dos estados vindos do backend, com uma regra única, seguindo a
  correspondência e a precedência do contrato (`contracts/rest-api.md` §2.5).
- Renderização segura do Markdown da apresentação (HTML desabilitado) e o painel expansível
  "Narração IA", que mostra um resumo e permite ler o texto completo.
- Validação imediata dos formulários para conforto do usuário. A validação que vale é sempre a do
  backend.
- Toasts, diálogos, skeletons e indicadores de progresso, incluindo o progresso do envio do vídeo.
- O frontend MUST NOT decidir permissão, gerar narração, guardar conteúdo ou ter segredos.

### Functional Requirements

**Conteúdo público**

- **FR-001 a FR-009** (perfil, competências, trajetória, habilidades, certificações, currículo e
  manutenção sem deploy): **evolução futura**. Na V1, esse conteúdo vem de arquivos de conteúdo do
  frontend (D-07) e não depende do backend. Os requisitos originais ficam registrados para quando o
  conteúdo migrar para o backend:
  - FR-001 perfil do proprietário; FR-002 competências; FR-005 trajetória; FR-006 habilidades;
    FR-007 certificações; FR-008 currículo para download; FR-009 atualização sem novo deploy.
- **FR-003**: System MUST disponibilizar, sem autenticação, a lista de projetos **publicados**
  ordenada pela publicação mais recente (D-14), cada um com identificador na URL (UUID, D-10),
  ícone, título, descrição, stack, especificação técnica, duração, URLs de vídeo e capa e, se
  houver, a apresentação técnica e o áudio.
- **FR-004**: System MUST disponibilizar o detalhe de um projeto pelo identificador e responder
  "não encontrado" tanto para projeto inexistente quanto para rascunho pedido sem autenticação.
- **FR-010**: System MUST NOT expor a visitantes rascunhos, o direcionamento da IA, estados
  internos, mensagens de erro de processamento, caminhos de arquivo ou dados do arquivo de vídeo.

**Autenticação e autorização**

- **FR-011**: System MUST autenticar o proprietário por **username e senha** (D-01). Não há
  cadastro público, e as contas são criadas fora da interface, por um script seguro.
- **FR-012**: System MUST responder a qualquer falha de login com a mesma mensagem,
  "Usuário ou senha inválidos.", e no mesmo tempo, seja usuário inexistente, inativo ou senha
  errada.
- **FR-013**: System MUST bloquear novas tentativas por 15 minutos após 5 falhas para o mesmo
  usuário, ou 20 falhas do mesmo IP, dentro de 15 minutos.
- **FR-014**: System MUST emitir uma credencial de acesso com validade de **120 minutos**, sem
  renovação automática (D-02). O logout descarta a credencial no cliente.
- **FR-015**: System MUST exigir credencial válida, de usuário ativo, em toda operação de escrita e
  recusar as que vierem sem ela, qualquer que seja o caminho de acesso.
- **FR-016**: System MUST informar ao frontend se a credencial guardada ainda vale e o nome de
  exibição do proprietário, para mostrar ou esconder os controles de estúdio.
- **FR-017**: System MUST guardar as senhas de forma irreversível e nunca devolvê-las.
- **FR-018**: A redefinição de senha fica fora da V1 e é feita fora da interface.

**Projetos (estúdio no próprio site)**

- **FR-019**: O proprietário MUST conseguir criar um projeto, que nasce como rascunho com ícone
  padrão, estado de envio `empty` e narração `pending`. Para criar, basta um título válido.
- **FR-020**: O proprietário MUST conseguir editar ícone, título, descrição, tecnologias,
  direcionamento da IA, especificação técnica e o texto da apresentação. O identificador continua
  estável depois de criado. O ícone MUST ser um valor de uma lista fixa compatível com o protótipo,
  nunca HTML ou imagem enviada pelo usuário.
- **FR-021**: System MUST aplicar os limites da D-13. **Rascunho**: título de 3–80 caracteres,
  descrição de 0–280, 0–8 tecnologias. **Publicação**: título de 3–80, descrição de 1–280, 1–8
  tecnologias. A especificação técnica, independente da descrição, aceita até 50.000 caracteres.
  Dados existentes fora dos limites MUST NOT ser truncados.
- **FR-022**: O proprietário MUST conseguir publicar, despublicar e excluir projetos pela interface
  (D-09). A exclusão pede confirmação e é irreversível. A reordenação manual fica fora da V1.
- **FR-045**: System MUST fornecer ao proprietário todos os estados necessários para o
  gerenciamento (publicação, envio, narração e áudio), para o frontend derivar os badges segundo a
  correspondência da Constituição VI, sem guardar textos de badge.

**Vídeo**

- **FR-023**: System MUST aceitar apenas vídeos **MP4 com codec H.264**, com até **500 MB** e
  **600 segundos** (limites iniciais configuráveis, D-05), enviados em formulário multipart. O corpo
  da requisição é aceito até o limite do arquivo mais 1 MiB, e os dois limites são verificados
  durante a leitura, sem confiar só no tamanho declarado.
- **FR-024**: O frontend MUST mostrar o progresso do envio. A retomada de envios interrompidos fica
  **fora da V1** (evolução futura); um envio que falhou pode ser repetido do início.
- **FR-025**: System MUST validar no servidor que o arquivo recebido é um vídeo íntegro e legível e
  extrair nome, tamanho e duração.
- **FR-026**: System MUST manter um vídeo por projeto. Um novo envio substitui o anterior e
  **mantém** a apresentação técnica existente (D-06).
- **FR-027**: System MUST entregar o vídeo para reprodução progressiva, com início antes do
  download completo e possibilidade de avançar para qualquer ponto.
- **FR-028**: System MUST remover arquivos de envio incompletos no próprio erro e, como garantia,
  descartar temporários com mais de 24 h.
- **FR-029**: System MUST manter para cada projeto o estado de envio (`upload_status`): `empty`
  (sem vídeo), `uploading` (em envio ou validação), `ready` (vídeo válido e disponível) ou
  `failed` (último envio falhou e não há vídeo válido). A resposta do envio que falhou traz o
  motivo legível.

**Narração por IA**

- **FR-030**: System MUST permitir ao proprietário iniciar a geração da narração de um projeto com
  vídeo `ready`. A geração roda em segundo plano e sobrevive ao fechamento da página.
- **FR-031**: System MUST analisar o conteúdo visual do vídeo com um serviço de IA e combinar essa
  análise com o título, a descrição, as tecnologias e o direcionamento técnico do proprietário,
  usando o prompt de sistema definido pela equipe, para produzir uma **apresentação técnica em
  Markdown** (objetivo, problema, funcionamento, tecnologias, decisões de engenharia, destaques e
  pontos a confirmar).
- **FR-032**: System MUST validar a apresentação recebida (não vazia, com até **12.000
  caracteres**, sem HTML bruto) e tratá-la como falha se for inválida. O mesmo limite vale para a
  edição pelo proprietário.
- **FR-033**: System MUST manter o estado da narração `pending` (nunca gerada), `processing`,
  `completed` ou `failed` (com motivo), e um estado separado para o áudio opcional.
- **FR-034**: A narração entregue na V1 é a **apresentação técnica em texto** e, opcionalmente,
  um **áudio** gerado a partir do texto revisado ("Ouvir voz"). A segmentação em trechos temporais
  e a sincronização com o vídeo ficam fora da V1 (Constituição VI v2.0.0).
- **FR-035**: System MUST impedir mais de uma geração simultânea por projeto e limitar a
  20 gerações por dia no total, para controle de custo.
- **FR-036**: System MUST encerrar a geração com `failed` se ela passar do **timeout máximo de
  20 minutos** ou se o serviço de IA falhar, sem publicar nada parcial e permitindo uma nova
  tentativa. O timeout é diferente da meta de desempenho (SC-006).
- **FR-037**: O prompt de sistema MUST ser uma configuração única definida pela equipe, exibida ao
  proprietário só para leitura e sem alteração pela interface.
- **FR-038**: System MUST guardar, para cada apresentação gerada, a data e a versão do prompt usada,
  para rastreabilidade.

**Contato (evolução futura, fora da V1, D-08)**

- **FR-039 a FR-041**: receber mensagens validadas (nome até 100, e-mail válido, mensagem de 10–2000
  caracteres), com proteção invisível contra robôs, limite de 5 por hora por origem e entrega ao
  proprietário. Ficam registrados para quando a US6 voltar ao escopo.

**Operação e segurança**

- **FR-042**: System MUST registrar logins (sucesso, falha, bloqueio), envios de vídeo (início,
  conclusão, falha), gerações de narração e áudio (início, conclusão, falha, duração), publicação e
  exclusão, sem guardar senhas, credenciais nem conteúdo sensível nos registros.
- **FR-043**: System MUST manter segredos só no servidor e responder com mensagens de erro
  amigáveis e sem detalhes internos.
- **FR-044**: Deve existir um **procedimento documentado** de backup e restauração do banco e dos
  arquivos de mídia, com teste de restauração (D-12). A automação do backup fica fora da V1.

### Key Entities

- **Projeto**: identificador (UUID), ícone, título, descrição, especificação técnica, stack (lista
  de tecnologias), direcionamento da IA, estado de publicação (`draft`, `published`), estado de
  envio (`empty`, `uploading`, `ready`, `failed`), estado de narração (`pending`, `processing`,
  `completed`, `failed`), estado do áudio, datas de criação, atualização e publicação. Tem no máximo
  um Vídeo e no máximo uma Narração.
- **Vídeo**: pertence a um Projeto. Tem nome original, tamanho, duração, capa e data de envio. O
  estado fica no Projeto.
- **Narração**: pertence a um Projeto. É uma apresentação técnica em Markdown, com versão do
  prompt, data de geração e um áudio opcional com estado próprio. Não tem trechos temporais na V1.
- **Conta**: username, senha protegida e indicador de ativa. Representa o proprietário.
- **Sessão**: credencial de acesso com validade de 120 minutos, não persistida.
- **Configuração de narração**: prompt de sistema vigente e sua versão.
- **Evolução futura**: Perfil, Competência, Experiência, Grupo de habilidades, Certificação,
  Currículo (hoje arquivos de conteúdo do frontend) e Mensagem de contato.

## Success Criteria *(mandatory)*

### Measurable Outcomes

As metas abaixo são **objetivos a medir**, não resultados comprovados. A medição está prevista nas
tarefas de validação final.

- **SC-001**: Em 95% das visitas, o conteúdo de qualquer página pública aparece completo em até
  2,5 s numa conexão móvel 4G (meta LCP da Constituição V; medição do frontend).
- **SC-002**: Um visitante chega da página inicial ao vídeo de um projeto em até 3 cliques.
- **SC-003**: O vídeo começa a tocar em **menos de 3 s** após o play em 95% das reproduções, com
  vídeos de até 500 MB, e as consultas públicas de projetos respondem com **p95 abaixo de 300 ms**
  no ambiente de referência.
- **SC-004**: 100% das tentativas de escrita sem credencial válida são recusadas nos testes de
  segurança.
- **SC-005**: O proprietário cria um projeto e conclui o envio de um vídeo de 200 MB em até
  5 minutos numa conexão de 10 Mbps. Um envio que falhou pode ser repetido sem deixar resíduos.
- **SC-006**: Meta de desempenho: a apresentação de um vídeo de 10 minutos fica pronta em até
  **15 minutos** no hardware de referência (meta do spike). O timeout máximo continua sendo
  20 minutos (FR-036).
- **SC-007**: 100% das apresentações publicadas passaram por revisão do proprietário. Nenhuma
  publicada contém HTML bruto, e nenhuma cita tecnologia ausente da stack informada sem que isso
  esteja em "Pontos a confirmar".
- **SC-008**: Evolução futura (depende de FR-009).
- **SC-009**: Evolução futura (depende da US6).
- **SC-010**: O site público continua respondendo durante falhas do serviço de IA (nenhuma rota
  pública depende da IA).

## Assumptions

- Há um único proprietário. O modelo de conta permite mais de uma conta com as mesmas
  permissões, sem papéis diferentes.
- As contas são criadas e as senhas redefinidas pela equipe técnica, fora da interface.
- O volume é pequeno: até 50 projetos, até 1.000 visitas por dia e até 20 gerações de IA por dia.
- Os 3 projetos em destaque no Início são os 3 primeiros da lista pública (D-14).
- A narração é gerada e exibida só em português (pt-BR).
- Visitantes veem **só projetos publicados** (D-03). Durante a troca de áudio de um projeto
  publicado, veem a apresentação sem áudio até o novo ficar pronto.
- O campo editável de prompt que aparece no protótipo para o usuário logado contradiz a dica
  "Definido pela equipe" e a Constituição VII. Esta spec segue a constituição: o prompt é só para
  leitura, e o campo editável corresponde ao **direcionamento técnico do projeto**.
- O formulário de login do protótipo usa o campo "E-mail". Ele deverá passar a usar "Usuário" numa
  futura etapa do frontend (D-01). O protótipo não é alterado agora.
- A IA pode rodar só em CPU na máquina de desenvolvimento, o que justifica o timeout de 20 minutos.

## Decisões em aberto

Itens que **ainda não têm decisão aprovada** e precisam do proprietário:

1. **D-14**: a ordem dos projetos é a publicação mais recente primeiro, como o plano adota, ou é
   necessária uma ordem manual definida pelo proprietário? A ordem manual exigiria um campo a mais.
2. **P-13**: qual plano do Supabase é usado? Isso define a frequência dos backups automáticos
   citados no procedimento de backup.
3. **US6 / contato**: o destino das mensagens (guardar, e-mail ou os dois) fica para quando a
   história voltar ao escopo.
