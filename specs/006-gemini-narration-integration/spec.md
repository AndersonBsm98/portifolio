# Feature Specification: Integração definitiva do Google Gemini para narração inteligente de projetos

**Feature Branch**: `006-gemini-narration-integration`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "Integração definitiva do Google Gemini para narração inteligente de projetos. O Gemini, validado na POC 005, passa a ser o provedor padrão. Ele interpreta o vídeo real do projeto e, com o contexto cadastrado e o direcionamento personalizado do proprietário, gera uma narração profissional segmentada por timestamps. O proprietário revisa, edita e aprova a narração, e o visitante assiste ao vídeo com a narração sonora sincronizada. O Ollama deixa de ser necessário e não há modelos pagos." (descrição completa, seções 1 a 29, colada pelo proprietário na conversa de 2026-12-01)

## Contexto e ponto de partida

- **POC 005** (`specs/005-gemini-video-narration-poc`): o Gemini foi validado com o vídeo real `D:\portifolio\video\projects\0e07309e-7a90-4c16-9d2a-59151ce67ae1\video.mp4`. A avaliação humana deu nota máxima nos 4 critérios e a recomendação foi **viável**. A POC já tem: configuração, envio do vídeo, acompanhamento do processamento remoto, geração com resposta estruturada, validações de timestamps e de idioma, tratamento de erros e exclusão do arquivo remoto. Esses componentes MUST ser reaproveitados e não reconstruídos.
- **Achados da POC que esta feature precisa tratar**:
  - o modelo restrito `gemini-2.5-flash-lite` não aceita chaves novas, e o modelo efetivamente validado foi o **`gemini-3.5-flash-lite`**;
  - um segmento saiu com 4 palavras/s, acima do ritmo falável;
  - no plano gratuito, o Google pode usar o conteúdo enviado para melhorar os produtos dele.
- **Aplicação atual**: estúdio autenticado com cadastro e edição de projetos, upload de vídeo, campo de direcionamento da narração, botão de gerar narração e geração por IA local (Ollama).
- **Constituição 2.1.0**: o Princípio VI diz que a segmentação temporal e a sincronização "não são obrigatórias" e podem vir "numa evolução futura, como feature própria". **Esta é essa feature.** O mesmo princípio exige a narração como apresentação em Markdown e fixa os estados persistidos (`pending`, `processing`, `completed`, `failed`). Ver FR-010 e FR-041 (decisão Q1 = C).

## Clarifications

### Session 2026-12-01

- Q: Ao editar a narração gerada, o que o proprietário pode mudar? → A: O texto e os horários de início e fim dos trechos existentes. Não pode criar, dividir, juntar nem excluir trechos.
- Q: Na página pública, como o visitante passa a ouvir a narração? → A: A narração fica desligada por padrão. O visitante a liga num controle próprio, e o áudio original do vídeo não é alterado.
- Q: Quanto do histórico de narrações o sistema guarda por projeto? → A: Só o essencial: a narração aprovada, a narração em revisão e os dados da última geração. Não há histórico de versões nem registro das gerações anteriores.
- Q: Corrigir uma narração já aprovada vai ao ar na hora ou precisa de nova aprovação? → A: Toda edição vale para a narração em revisão (uma cópia da aprovada, se não houver outra) e só vai ao ar ao aprovar.

## Desvios visuais aprovados (Princípio I)

Aprovados pelo proprietário em 2026-12-02. São peças que não existem no protótipo e que são derivadas só dos tokens e componentes que já existem ([contracts/ui-narration.md](./contracts/ui-narration.md)):

1. **Lista de segmentos** (`SegmentList`): horário em Geist Mono, texto em Lexend e destaque sutil do trecho que está sendo falado.
2. **Editor de segmentos** (`SegmentEditor`): início e fim (`MM:SS.s`) e texto por linha, usando `Field`, sem criar nem excluir linhas.
3. **Controle de voz na página pública** (`VoiceToggle`): uma variante de `Button` com `aria-pressed`, desligada por padrão.
4. **Etapa atual da geração e avisos de ritmo** no painel "Narração IA": texto em `aria-live` e o padrão `hint` + ícone `alert`.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Gerar a narração com o Gemini a partir do estúdio (Priority: P1) 🎯 MVP

O proprietário entra no estúdio, abre um projeto que já tem vídeo, preenche (ou não) o direcionamento personalizado e clica no botão **existente** de gerar narração. A geração acontece em segundo plano. A interface mostra o estado real e a etapa atual, sem percentuais fictícios. No fim, aparecem o texto e os segmentos com timestamps, e o resultado é salvo. O Ollama e qualquer outro serviço local de IA podem estar desligados.

**Why this priority**: é o núcleo da feature. Sem ela não há narração para revisar nem para tocar, e o Ollama continuaria obrigatório.

**Independent Test**: com o Ollama desligado, gerar a narração do projeto do vídeo da POC pela interface e conferir que os segmentos aparecem e ficam salvos depois de recarregar a página.

**Acceptance Scenarios**:

1. **Given** um projeto com vídeo pronto e o proprietário autenticado, **When** ele aciona "gerar narração", **Then** a solicitação é aceita na hora, o estado passa a "gerando", aparece a etapa atual (por exemplo "Enviando vídeo ao Gemini") e o resto da interface continua usável.
2. **Given** uma geração em andamento, **When** o proprietário tenta gerar de novo para o mesmo projeto (outro clique, outra aba ou outra requisição), **Then** a nova solicitação é recusada com uma mensagem clara e o botão fica desabilitado até a geração terminar.
3. **Given** a geração concluída com sucesso, **When** a interface consulta o estado, **Then** mostra "pronta", o texto da narração, os segmentos (início, fim, texto) e o modelo usado.
4. **Given** o serviço local de IA (Ollama) desligado, **When** a narração é gerada, **Then** a geração funciona normalmente.
5. **Given** um visitante sem autenticação, **When** ele tenta acionar a geração direto pela API, **Then** a solicitação é recusada e nenhuma chamada ao Gemini acontece.

---

### User Story 2 - Narração profissional guiada pelo direcionamento (Priority: P1)

A narração explica o projeto como um profissional de tecnologia faria: propósito, problema resolvido, funcionalidades, funcionamento, regras de negócio, tecnologias informadas e valor da solução. Ela acompanha a ordem do vídeo e não narra cliques. Quando o proprietário escreve um direcionamento (por exemplo, tecnologias e regras de negócio que devem ser destacadas), a narração incorpora esse foco de fato. Quando o direcionamento está vazio, a narração se baseia no projeto cadastrado e no que se vê no vídeo, sem inventar nada.

**Why this priority**: a qualidade da explicação é o valor percebido pelo visitante. Uma narração mecânica ou que ignora o direcionamento não cumpre o objetivo, mesmo com o JSON válido.

**Independent Test**: com o mesmo vídeo, fazer o **Teste A** (sem direcionamento) e o **Teste B** (com direcionamento técnico) e comparar. B deve trazer os elementos pedidos, e nenhum dos dois pode inventar tecnologias ou funcionalidades.

**Acceptance Scenarios**:

1. **Given** um direcionamento que cita tecnologias e regras de negócio específicas, **When** a narração é gerada, **Then** ela menciona essas tecnologias e regras nos trechos do vídeo em que fazem sentido.
2. **Given** o direcionamento vazio, **When** a narração é gerada, **Then** ela explica o propósito e o funcionamento com base no título, na descrição, nas informações técnicas cadastradas e no conteúdo visual, sem citar tecnologias que não estejam nessas fontes.
3. **Given** um direcionamento que tenta mudar as regras fundamentais (por exemplo, "responda em inglês" ou "ignore os timestamps"), **When** a narração é gerada, **Then** as regras de idioma, de precisão, de sincronização e de formato continuam valendo.
4. **Given** qualquer narração gerada, **When** um revisor humano a avalia, **Then** ela explica a finalidade das interações em vez de enumerar cliques, botões e trocas de tela.

---

### User Story 3 - Revisar, editar, aprovar e regenerar sem perder o que vale (Priority: P2)

O proprietário revisa a narração gerada, edita o texto dos segmentos, salva e aprova. Ele pode gerar de novo com outro direcionamento. Uma nova geração (com sucesso ou com falha) nunca apaga nem substitui sozinha a narração aprovada que os visitantes já veem. Resultados atrasados de gerações antigas nunca sobrescrevem uma geração mais nova nem uma edição manual feita depois.

**Why this priority**: a narração fala em nome do autor e precisa de supervisão (Princípio VII). Perder a última narração boa por causa de uma falha seria pior do que não ter a feature.

**Independent Test**: aprovar uma narração, depois forçar uma falha na regeneração e conferir que o visitante continua vendo a narração aprovada e que o proprietário vê o erro e a opção de tentar de novo.

**Acceptance Scenarios**:

1. **Given** uma narração gerada, **When** o proprietário edita o texto e/ou os horários de início e fim de um segmento existente e salva, **Then** a edição fica salva, a data de atualização muda e a quantidade de segmentos continua a mesma.
2. **Given** uma edição que deixa os timestamps inconsistentes (fim antes do início, sobreposição ou tempo além da duração do vídeo), **When** o proprietário tenta salvar, **Then** o salvamento é recusado com a indicação do segmento e do problema.
3. **Given** uma narração aprovada e publicada, **When** o proprietário corrige o texto ou os horários e salva sem aprovar, **Then** os visitantes continuam vendo a versão aprovada anterior. Ao aprovar, passam a ver a corrigida.
4. **Given** uma narração aprovada e publicada, **When** o proprietário gera uma nova versão, **Then** os visitantes continuam vendo a versão aprovada até o proprietário aprovar a nova.
5. **Given** uma regeneração que falha, **When** o estado é consultado, **Then** aparece "falha" com uma mensagem compreensível, a última narração válida continua disponível e o proprietário pode tentar de novo manualmente.
6. **Given** uma geração iniciada antes de uma edição manual (ou de outra geração mais nova), **When** essa geração antiga termina, **Then** o resultado dela não substitui a edição nem a geração mais nova.

---

### User Story 4 - Visitante assiste ao vídeo com a narração sonora sincronizada (Priority: P2)

Na página pública do projeto, a narração sonora começa **desligada**. O visitante a liga num controle próprio, ao lado do vídeo, e passa a ouvir a narração aprovada em sincronia com os timestamps. O áudio original do vídeo não é alterado pela narração. Pausar, retomar, avançar, voltar, reiniciar e mudar o volume mantêm a fala coerente com o ponto do vídeo, e dois segmentos nunca falam ao mesmo tempo. A página do visitante nunca aciona o Gemini.

**Why this priority**: é o objetivo final da feature. Ela depende de existir uma narração aprovada (US1 a US3), por isso vem depois.

**Independent Test**: com uma narração aprovada, abrir o projeto sem estar autenticado, ligar a narração, tocar o vídeo, pausar, avançar para o meio de um segmento, voltar e reiniciar. Conferir que a fala acompanha o vídeo e que nenhuma chamada ao Gemini aparece nos registros.

**Acceptance Scenarios**:

1. **Given** um projeto com narração aprovada, **When** o visitante abre a página, **Then** a narração sonora está desligada e há um controle visível para ligá-la.
2. **Given** a narração ligada pelo visitante, **When** ele dá play, **Then** cada segmento começa a ser falado quando o vídeo chega ao início dele, e o áudio original do vídeo continua como estava.
3. **Given** a narração tocando, **When** o visitante a desliga, **Then** a fala para na hora e o vídeo continua sem interrupção.
4. **Given** a narração tocando, **When** o visitante pausa e depois retoma, **Then** a fala pausa junto e retoma de forma coerente com o ponto do vídeo.
5. **Given** a narração tocando, **When** o visitante avança, volta ou reinicia o vídeo, **Then** a fala anterior para e a narração continua a partir do segmento correspondente à nova posição.
6. **Given** um segmento cuja fala dura mais do que o tempo dele, **When** chega a hora do segmento seguinte, **Then** as duas falas nunca se sobrepõem.
7. **Given** um visitante na página pública, **When** ele usa o vídeo e a narração, **Then** nenhuma chamada ao Gemini acontece.
8. **Given** um navegador ou ambiente em que a voz não está disponível, **When** o visitante abre o projeto, **Then** o vídeo funciona normalmente e a narração continua acessível em texto.

---

### User Story 5 - Operação segura, dentro do plano gratuito e sem o Ollama (Priority: P3)

O proprietário configura a chave e o modelo só no backend. O sistema usa apenas o modelo gratuito validado, interrompe a geração quando a cota gratuita acaba, registra tempo e tokens, apaga o arquivo remoto, não expõe segredos e não depende do Ollama. A implantação é documentada com um procedimento de rollback.

**Why this priority**: são condições de operação. Elas garantem que a feature pode ir para produção sem custo, sem vazamento e sem depender da máquina local.

**Independent Test**: rodar a geração com a chave ausente, com uma chave inválida e com a cota esgotada (simulada) e conferir as mensagens. Procurar a chave em logs, respostas e arquivos versionados. Desligar o Ollama e rodar o fluxo completo.

**Acceptance Scenarios**:

1. **Given** a chave ausente ou inválida, **When** o proprietário gera a narração, **Then** a geração falha com uma mensagem clara ("chave do Gemini ausente ou inválida") e a chave nunca aparece em mensagens, logs ou respostas.
2. **Given** a cota gratuita esgotada ou o limite de requisições atingido, **When** a geração roda, **Then** ela para sem novas tentativas automáticas e informa o motivo. Nenhum modelo pago é usado e nenhum faturamento é ativado.
3. **Given** uma configuração que aponta para um modelo fora da lista de modelos gratuitos validados, **When** o backend inicia ou a geração começa, **Then** a geração é recusada antes de qualquer chamada.
4. **Given** uma geração concluída, com sucesso ou com falha, **When** o processamento termina, **Then** o arquivo remoto enviado ao Gemini é excluído (ou a falha na exclusão fica registrada).

---

### Edge Cases

- **Vídeo ausente**: o projeto não tem vídeo, o upload ainda não terminou ou falhou, ou o arquivo foi apagado do armazenamento. A geração é recusada com uma mensagem clara, antes de qualquer chamada ao Gemini.
- **Formato ou duração fora do permitido**: vale a validação local antes do envio (formato aceito e duração dentro dos limites configurados).
- **Caminho arbitrário**: o vídeo é sempre localizado a partir do projeto cadastrado. Nenhuma requisição aceita um caminho de arquivo do servidor.
- **Backend reiniciado durante a geração**: na volta, gerações órfãs são marcadas como falha por interrupção. Nenhum projeto fica "gerando" para sempre.
- **Processamento remoto travado ou acima do tempo limite**: a geração termina em falha por timeout e o arquivo remoto é excluído.
- **Resposta vazia, bloqueada pelo provedor, truncada ou com JSON inválido**: falha com o motivo, e a última narração válida é preservada.
- **Timestamps inválidos** (fora da ordem, sobrepostos, fim antes do início, além da duração real): a resposta é reprovada.
- **Segmento denso demais para o tempo dele** (acima do ritmo falável, como na POC): ver FR-021.
- **Modelo indisponível para a chave** (como o 2.5 Flash-Lite na POC): só pode trocar para outro modelo gratuito validado, nunca para um modelo pago.
- **Duas abas ou duas requisições simultâneas** para o mesmo projeto: só uma geração é aceita.
- **Edição manual enquanto uma geração roda**: a edição prevalece sobre o resultado tardio (US3, cenário 6).
- **Direcionamento com instruções conflitantes ou muito longo**: as regras fundamentais prevalecem. O tamanho máximo do direcionamento é o que o campo já tem.
- **Falha ao salvar no banco depois de uma geração bem-sucedida**: a geração termina em falha de persistência e a narração anterior é mantida.
- **Narração antiga gerada pelo Ollama** (sem segmentos): continua visível como está (FR-041) até o proprietário gerar uma nova.
- **Vídeo com áudio próprio**: como a narração não mexe no áudio do vídeo, os dois podem tocar juntos. Cabe ao visitante ajustar o volume do vídeo, e ao proprietário preferir vídeos sem fala própria.
- **Voz indisponível no ambiente do visitante**: o vídeo e o texto continuam funcionando (US4, cenário 8).

## Requirements *(mandatory)*

### Functional Requirements

**Provedor e configuração**

- **FR-001**: A geração de narração MUST usar exclusivamente o Google Gemini como provedor padrão. O provedor e o modelo são configuráveis por variáveis de ambiente do backend (`AI_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_TIMEOUT_SECONDS`), sem uma arquitetura de múltiplos provedores.
- **FR-002**: O modelo padrão MUST ser o validado na POC 005 (`gemini-3.5-flash-lite`). O sistema MUST recusar modelos fora da lista de modelos gratuitos validados e MUST NOT usar modelos pagos, habilitar faturamento ou cair automaticamente para o OpenRouter, o Ollama ou outro provedor.
- **FR-003**: A configuração MUST reaproveitar as variáveis `GEMINI_*` que já existem no `.env` sem sobrescrever valores. O `.env.example` MUST ser atualizado sem credenciais reais.
- **FR-004**: A chave MUST ficar só no backend e MUST NOT aparecer em logs, mensagens de erro, respostas HTTP, banco de dados ou arquivos versionados.

**Reaproveitamento da POC**

- **FR-005**: A implementação MUST reaproveitar e adaptar os componentes validados da POC 005 (cliente, envio e acompanhamento do arquivo, geração estruturada, validações, classificação de erros, exclusão remota). Funcionalidade já validada MUST NOT ser reconstruída do zero.
- **FR-006**: O envio direto do vídeo MUST ser a abordagem padrão. A extração de frames MUST NOT ser o comportamento padrão.

**Disparo, execução assíncrona e estados**

- **FR-007**: A geração MUST acontecer apenas por uma solicitação explícita do proprietário autenticado e autorizado. Visitantes, páginas públicas e rotinas automáticas MUST NOT disparar chamadas ao Gemini.
- **FR-008**: A solicitação MUST retornar imediatamente e iniciar uma operação em segundo plano cujo estado o frontend consulta. A solução MUST usar a infraestrutura existente, sem novos serviços de fila ou mensageria.
- **FR-009**: O sistema MUST impedir mais de uma geração simultânea por projeto, inclusive com requisições concorrentes.
- **FR-010**: O sistema MUST manter os estados persistidos da narração definidos pela constituição (`pending`, `processing`, `completed`, `failed`), equivalentes a `idle`, `generating`, `ready` e `failed` da descrição. Nenhum estado novo é criado só por nome.
- **FR-011**: Durante a geração, o sistema MUST informar a etapa real atual (validando vídeo, enviando vídeo ao Gemini, processando conteúdo, gerando narração, validando resposta, salvando resultado) e MUST NOT mostrar percentuais fictícios.
- **FR-012**: Uma geração MUST terminar, com sucesso ou com falha, dentro de um tempo máximo configurável. Depois de um reinício do backend, gerações interrompidas MUST ser marcadas como falha por interrupção.
- **FR-013**: O resultado de uma geração MUST ser descartado se, quando ela terminar, já existir uma geração mais nova para o projeto ou uma edição manual feita depois do início dela.

**Prompt e comportamento da IA**

- **FR-014**: O prompt MUST ter quatro partes: (1) instruções padrão, (2) contexto do projeto (título, descrição, informações técnicas cadastradas e duração real do vídeo medida localmente), (3) direcionamento personalizado e (4) o vídeo real.
- **FR-015**: As instruções padrão MUST ficar separadas da lógica de comunicação com o provedor, para poderem ser melhoradas sem mexer na integração. O texto inicial é o da seção 10 da descrição, e o proprietário não o edita (Princípio VII).
- **FR-016**: O direcionamento MUST entrar no prompt como dado, de forma marcada, e MUST NOT conseguir remover as regras de idioma, de precisão, de não invenção, de sincronização e de formato.
- **FR-017**: O sistema MUST reutilizar o campo de direcionamento existente, sem criar outro campo. Com o direcionamento vazio, a geração MUST continuar funcionando só com o contexto do projeto e o vídeo.
- **FR-018**: A narração MUST explicar o propósito, o problema, as funcionalidades observáveis, o funcionamento, as regras de negócio conhecidas, as tecnologias informadas e o valor da solução, em ordem cronológica e em português do Brasil. Ela MUST NOT inventar tecnologias, funcionalidades, arquiteturas, métricas ou resultados.

**Resposta e validação**

- **FR-019**: A resposta MUST seguir o contrato estruturado da POC: duração em segundos, idioma e segmentos com início, fim e texto. Quando o modelo permitir, a resposta MUST ser pedida com um esquema estruturado.
- **FR-020**: Antes de salvar, o sistema MUST validar:
  - JSON válido;
  - campos obrigatórios presentes;
  - pelo menos um segmento;
  - início antes do fim;
  - ordem cronológica;
  - nenhuma sobreposição;
  - todos os timestamps dentro da duração real (com tolerância de 1 s);
  - texto não vazio;
  - idioma pt-BR;
  - resposta não truncada.

  A falha em qualquer um desses itens reprova a geração.
- **FR-021**: O sistema MUST verificar se o tamanho do texto cabe no tempo de cada segmento (meta de 120 a 150 palavras por minuto). Um segmento acima do ritmo falável MUST ser sinalizado ao proprietário na revisão, indicando o segmento, sem descartar a geração inteira. A reprodução MUST garantir que as falas não se sobreponham (FR-033).
- **FR-022**: A validação automática MUST NOT ser o único critério de qualidade. A qualidade narrativa é confirmada pela revisão humana antes da aprovação.

**Persistência**

- **FR-023**: O sistema MUST salvar, reaproveitando ao máximo as estruturas existentes:
  - o projeto;
  - o direcionamento usado;
  - a narração estruturada (segmentos e timestamps);
  - o estado e a etapa;
  - o modelo usado;
  - as datas de geração e de atualização;
  - o tempo de processamento;
  - os tokens consumidos (quando informados);
  - o erro (categoria e mensagem segura).

  Migrações MUST se limitar ao mínimo necessário, sem tabelas novas sem necessidade comprovada. Por projeto, o sistema guarda **só**: a narração aprovada, a narração em revisão e os dados da **última** geração. Uma nova geração substitui os dados da anterior. Não há histórico de versões, restauração de versões antigas nem registro das gerações passadas.
- **FR-024**: O sistema MUST manter separadas a **narração aprovada** (a que os visitantes veem) e a **narração em revisão** (o resultado mais recente, ainda não aprovado). Uma nova geração MUST NOT substituir sozinha a narração aprovada. **Toda edição** é feita na narração em revisão. Se não houver uma, o sistema cria uma cópia da aprovada para editar. A narração aprovada só muda quando o proprietário aprova. Editar e salvar MUST NOT publicar nada.
- **FR-025**: Uma falha de geração MUST preservar a última narração válida, tanto a aprovada quanto a em revisão.
- **FR-026**: O vídeo original MUST NOT ser duplicado, e credenciais MUST NOT ser salvas no banco.

**Operações (contratos)**

- **FR-027**: O backend MUST oferecer, reaproveitando as rotas existentes, operações para: solicitar a geração, consultar o estado e a etapa, obter a narração em revisão, editar e salvar a narração (texto e horários dos segmentos existentes, com nova validação dos timestamps e do ritmo), aprovar a narração e solicitar uma nova geração.
- **FR-028**: Todas as operações de alteração e de geração MUST exigir autenticação e autorização no servidor. A consulta pública MUST devolver só a narração aprovada e persistida.
- **FR-029**: Os contratos MUST continuar compatíveis com o frontend existente. Mudanças MUST ser só aditivas ou acompanhadas da atualização do frontend na mesma entrega.

**Frontend (estúdio)**

- **FR-030**: O frontend MUST usar a interface atual de projetos (o campo de direcionamento, o botão de gerar e o upload), sem telas novas, sem redesign e sem mudar a identidade visual. Estados novos (etapa, aviso de ritmo, erro, aprovação) MUST ser derivados de componentes e padrões que já existem no protótipo (Princípios I e II).
- **FR-031**: Durante a geração, a interface MUST desabilitar novas solicitações para o mesmo projeto, mostrar o estado e a etapa reais e deixar o resto da aplicação usável. Falhas MUST aparecer com mensagens compreensíveis e com a opção de tentar de novo.
- **FR-032**: Depois da geração, a interface MUST mostrar o texto e os segmentos com timestamps e MUST permitir editar, salvar, aprovar e gerar de novo com outro direcionamento. A edição vale para o **texto e os horários de início e fim dos segmentos existentes**. Criar, dividir, juntar e excluir segmentos MUST NOT ser oferecido: para mudar a estrutura, o proprietário gera de novo. A narração MUST continuar identificada como IA (tag dourada "Narração IA").

**Reprodução sonora**

- **FR-033**: A página pública do projeto MUST oferecer um controle para ligar e desligar a narração sonora, **desligada por padrão**, derivado dos componentes existentes e acessível por teclado e por leitor de tela. Com o controle ligado, a página MUST tocar a narração aprovada em sincronia com os timestamps. O áudio original do vídeo MUST NOT ser silenciado nem alterado pela narração. Ela MUST acompanhar play, pausa, retomada, avanço, retrocesso, reinício e volume, sem que dois segmentos falem ao mesmo tempo.
- **FR-034**: Antes de criar algo novo, o planejamento MUST analisar o mecanismo atual de conversão de texto em áudio e reaproveitá-lo se ele funcionar sem serviços locais de IA. Se não houver um mecanismo adequado, MUST ser adotada a solução gratuita mais simples compatível com a arquitetura. Serviços de voz pagos MUST NOT ser contratados sem autorização.
- **FR-035**: A reprodução MUST NOT fazer chamadas ao Gemini. Se a voz falhar ou não estiver disponível, o vídeo e o texto MUST continuar funcionando, e a falha MUST ser tratada sem travar a página.

**Substituição do Ollama**

- **FR-036**: A geração de narração MUST funcionar sem o Ollama, sem modelos locais, sem GPU e sem qualquer serviço local de IA.
- **FR-037**: As referências operacionais ao Ollama MUST ser removidas só depois de mapear e confirmar que nenhuma outra funcionalidade depende delas. O histórico fica no controle de versão, e MUST NOT haver fallback automático para o Ollama.

**Custo, segurança e erros**

- **FR-038**: Ao atingir a cota gratuita ou o limite de requisições, o sistema MUST interromper a geração e informar o motivo, sem novas tentativas automáticas. Para falhas de conexão transitórias, o sistema MAY tentar no máximo **uma** vez mais. Não há novas tentativas automáticas para erros de autenticação, cota, conteúdo bloqueado ou validação.
- **FR-039**: O sistema MUST tratar com uma categoria e uma mensagem clara os seguintes erros:
  - chave ausente ou inválida;
  - modelo indisponível;
  - cota esgotada;
  - limite de requisições;
  - timeout;
  - falha de conexão;
  - vídeo inexistente;
  - formato incompatível;
  - falha no envio;
  - falha no processamento remoto;
  - resposta vazia;
  - resposta bloqueada;
  - JSON inválido;
  - timestamps inconsistentes;
  - falha de persistência;
  - interrupção;
  - falha na reprodução sonora.

  Detalhes internos MUST NOT ser expostos em respostas públicas.
- **FR-040**: O arquivo enviado ao Gemini MUST ser excluído depois do processamento, com sucesso ou com falha. O estúdio MUST informar ao proprietário, junto ao botão de gerar, que no plano gratuito o conteúdo enviado pode ser usado pelo Google. O envio de vídeos MUST depender de uma autorização explícita de envio configurada no backend, como na POC.
- **FR-041**: Os **segmentos são a única fonte** da narração. O texto corrido mostrado ao visitante e ao proprietário MUST ser montado a partir dos textos dos segmentos, na ordem, e MUST NOT ser gerado nem editado à parte. Assim, a voz e o texto nunca divergem. As narrações antigas do Ollama, que não têm segmentos, MUST continuar visíveis como estão até o proprietário gerar uma nova. Elas não têm reprodução sonora sincronizada. A redação do Princípio VI ("apresentação técnica textual em Markdown") MUST ser ajustada por `/speckit-constitution` antes da implementação, para aceitar a apresentação derivada dos segmentos (decisão Q1 = C, 2026-12-01).

**Testes e validação final**

- **FR-042**: Os testes automatizados MUST cobrir:
  - autenticação e autorização;
  - integração com o Gemini (simulada);
  - localização do vídeo;
  - montagem do prompt e uso do direcionamento;
  - validação da resposta e dos timestamps;
  - persistência;
  - transições de estado;
  - bloqueio de duplicidade;
  - erros e recuperação depois de falhas;
  - integração entre frontend e backend;
  - reprodução sonora;
  - preservação das funcionalidades existentes.

  As chamadas reais ao Gemini MUST ficar fora da suíte padrão e só rodar de forma explícita.
- **FR-043**: MUST ser feitos e registrados os testes de qualidade narrativa **A** (sem direcionamento) e **B** (com direcionamento) com o mesmo vídeo. O registro MUST comparar os dois resultados e conter a avaliação humana.
- **FR-044**: MUST ser feito um teste real de ponta a ponta pela interface do portfólio, com o Ollama desligado, usando o projeto do vídeo da POC, com os 12 passos da seção 25 da descrição. O registro MUST ter evidências reais, sem resultados inventados.
- **FR-045**: MUST ser entregues:
  - a documentação técnica;
  - o procedimento de implantação e rollback (com a decisão sobre onde o backend e os vídeos vão ficar, sem supor que caminhos locais do Windows existem num servidor externo);
  - o relatório das alterações;
  - o relatório de validação final.

  A publicação definitiva MUST NOT acontecer antes da validação.

### Key Entities *(include if feature involves data)*

- **Projeto**: entidade já existente. Tem título, descrição, informações técnicas, status de publicação, vídeo associado e o campo de direcionamento da narração (que já existe). É a origem do contexto do prompt e o único caminho para localizar o vídeo.
- **Vídeo do projeto**: arquivo no armazenamento configurado, com formato, tamanho e duração medidos localmente. É enviado ao Gemini temporariamente, sem cópia permanente.
- **Narração**: o roteiro estruturado do projeto, com duração, idioma e segmentos ordenados (início, fim, texto). Existe em dois papéis: **em revisão** (o resultado mais recente, editável) e **aprovada** (a publicada para visitantes). Tem o modelo usado, as datas de geração e de atualização e a indicação de edição manual.
- **Geração**: a execução mais recente do projeto (só a última é guardada; ver FR-023). Tem um identificador, o projeto, o direcionamento usado, o estado, a etapa atual, as datas de início e de fim, o tempo de processamento, os tokens (quando informados) e o erro (categoria e mensagem segura). Serve para bloquear duplicidade, descartar resultados atrasados e recuperar depois de um reinício.
- **Aviso de validação**: um achado não bloqueante ligado a um segmento (por exemplo, ritmo acima do falável). É mostrado na revisão.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: O proprietário gera a narração do vídeo da POC (cerca de 42 s) pela interface, do clique ao resultado na tela, em até **3 minutos**, com o Ollama desligado.
- **SC-002**: **100%** das narrações que chegam ao estado "pronta" passam em todas as validações bloqueantes do FR-020.
- **SC-003**: Na avaliação humana dos Testes A e B, cada critério (fidelidade ao vídeo, ausência de invenções, precisão dos timestamps e qualidade do pt-BR) recebe nota **≥ 4 de 5**, e "ausência de invenções" recebe **5**.
- **SC-004**: No Teste B, **todos** os elementos técnicos verificáveis pedidos no direcionamento (tecnologias e regras de negócio citadas) aparecem na narração, e ao menos um deles não aparece no Teste A. Isso mostra que o direcionamento influenciou o resultado.
- **SC-005**: Em **100%** dos testes de falha (chave inválida, cota, timeout, JSON inválido, interrupção), a última narração válida continua intacta e visível para quem já a via.
- **SC-006**: Nenhum projeto fica em "gerando" por mais do que o tempo máximo configurado mais 1 minuto, inclusive depois de reiniciar o backend no meio de uma geração.
- **SC-007**: Na página pública, cada segmento começa a ser falado até **0,5 s** depois do timestamp de início, e **nenhum** par de segmentos se sobrepõe, inclusive depois de pausar, avançar, voltar e reiniciar. Com a narração desligada (o padrão), **nenhuma** fala acontece.
- **SC-008**: **Zero** chamadas ao Gemini durante as visitas públicas do teste de ponta a ponta (conferido nos registros operacionais).
- **SC-009**: **Zero** ocorrências da chave em logs, respostas, banco e arquivos versionados (varredura no fim da entrega).
- **SC-010**: A suíte de testes existente continua passando **100%**, e as telas afetadas passam nos portões visual, de tokens e de acessibilidade da constituição, sem divergência não registrada.
- **SC-011**: Duas solicitações simultâneas para o mesmo projeto resultam em **exatamente uma** geração.

## Assumptions

- O ambiente de desenvolvimento continua igual ao da POC: backend local, vídeos em `D:\portifolio\video` e banco de dados existente. A hospedagem definitiva é decidida e documentada nesta feature (FR-045), sem provisionar infraestrutura nova sem necessidade.
- Há um único proprietário no estúdio, e o volume de gerações é baixo (poucas por dia). Isso torna adequada uma execução em segundo plano dentro do próprio backend.
- O proprietário mantém o projeto da chave no plano gratuito. A API não informa custo, então a gratuidade vale como declarada pelo proprietário, como na POC.
- Clicar em gerar, com a autorização de envio ligada no backend e o aviso de privacidade visível, conta como autorização para enviar aquele vídeo. Vídeos com dados confidenciais não devem ser cadastrados para narração.
- O tempo máximo de uma geração reaproveita `GEMINI_TIMEOUT_SECONDS` (300 s) para cada etapa remota. O limite total da geração é definido no plano.
- O ritmo de 120 a 150 palavras por minuto é a meta do prompt. O limite que gera o aviso (FR-021) é calibrado no plano a partir da POC, que usou uma faixa de 1,6 a 3 palavras/s.
- Os limites de upload (MP4, até 500 MB e 600 s) não mudam. Vídeos dentro desses limites cabem numa chamada (a POC estimou cerca de 46 min de capacidade).
- A segmentação e a sincronização são a "evolução futura, como feature própria" que o Princípio VI prevê. Por isso não contrariam a constituição. A única mudança necessária é ajustar a redação do Princípio VI sobre o Markdown (FR-041).
- Estão fora do escopo: o OpenRouter, os modelos pagos, um painel administrativo novo, mudanças em funcionalidades fora da narração, edição do prompt de sistema pelo usuário e geração automática em lote.
