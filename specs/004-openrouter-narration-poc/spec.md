# Feature Specification: POC de narração de vídeo com modelo gratuito via OpenRouter

**Feature Branch**: `004-openrouter-narration-poc`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "POC — Integração OpenRouter com Google Gemma para Narração de Vídeos: validar, de forma exclusivamente experimental e isolada, se um modelo multimodal gratuito do OpenRouter (`google/gemma-4-26b-a4b-it:free`) consegue interpretar o vídeo real de um projeto do portfólio e gerar uma narração profissional em pt-BR, segmentada com timestamps, registrando métricas, resultados e uma recomendação sobre substituir futuramente o Ollama local. Sem alterar frontend, banco, rotas, autenticação ou o fluxo atual de narração; sem modelos pagos; sem geração de áudio."

## Contexto

Hoje a narração por IA do portfólio roda localmente (Ollama + Qwen3-VL). Como o portfólio usa pouca IA, o proprietário quer avaliar um provedor externo gratuito, o que dispensaria manter um modelo rodando na máquina. Esta feature é **somente uma prova de conceito**. Ela gera evidências (respostas, métricas e relatório) para uma decisão futura. Nada do produto em uso muda.

A POC pede narração segmentada por timestamps. Pela constituição (Princípio VI), a segmentação temporal **não é obrigatória** no produto, mas pode ser avaliada como evolução futura. Aqui ela é medida apenas como capacidade do modelo e não muda o formato atual da apresentação em Markdown.

**Vídeo de referência**: `D:\portifolio\video\projects\0e07309e-7a90-4c16-9d2a-59151ce67ae1\video.mp4`. É um MP4 de cerca de 41,6 s e 6 MB, vertical (576×1280), com faixa de áudio.

## Clarifications

### Session 2026-12-01

- Q: Que contexto textual sobre o projeto a POC envia ao modelo, além do vídeo? → A: Nenhum. Só o vídeo e o prompt de narração (teste puro de interpretação visual).
- Q: Se o Gemma 4 gratuito não aceitar entrada visual ou estiver indisponível, outro modelo gratuito pode ser usado? → A: Não. Só `google/gemma-4-26b-a4b-it:free`. Se ele falhar, a POC termina registrando o achado.
- Q: Quantos frames, no máximo, a estratégia B pode enviar? → A: Até 20 frames (~1 a cada 2 s), sem frames quase idênticos.
- Q: Em que formato a avaliação humana da narração é registrada? → A: Nota de 1 a 5 em 4 critérios (fidelidade ao vídeo, ausência de invenções, precisão dos timestamps, qualidade do texto em pt-BR), com comentário. Aprova com média ≥ 4 e nota 5 em ausência de invenções.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Confirmar conectividade com o modelo gratuito (Priority: P1)

O proprietário configura a chave do OpenRouter no ambiente do backend e executa um teste de conectividade. O teste confirma que a chave é aceita e que o modelo gratuito configurado está disponível. Depois envia uma pergunta simples e mostra no terminal a resposta, o tempo de resposta, o modelo que respondeu de fato, os tokens e o custo informado.

**Why this priority**: sem autenticação e sem o modelo gratuito disponível, nenhuma outra etapa faz sentido. Também é o teste mais barato para descobrir bloqueios, como chave inválida, modelo retirado ou limite de uso.

**Independent Test**: com a chave preenchida, executar só o teste de conectividade e ver no terminal uma resposta em pt-BR com as métricas. Com a chave vazia, ver uma mensagem clara de chave ausente, sem chamada à API.

**Acceptance Scenarios**:

1. **Given** a chave válida e o modelo gratuito disponível, **When** o teste de conectividade é executado, **Then** o terminal mostra a resposta em pt-BR, o tempo de resposta, o modelo solicitado, o modelo efetivamente usado e os tokens e o custo (ou "indisponível" quando a API não informar).
2. **Given** a chave ausente, **When** o teste é executado, **Then** ele termina com a mensagem "chave do OpenRouter não configurada", sem fazer requisição e sem mostrar valores de credenciais.
3. **Given** que o modelo configurado está indisponível ou não é gratuito, **When** o teste é executado, **Then** ele para com uma mensagem que identifica o motivo e **não** tenta nenhum outro modelo.
4. **Given** a chave inválida ou o limite de requisições atingido, **When** o teste é executado, **Then** a mensagem distingue "chave inválida" de "limite atingido" e não repete a chamada automaticamente.

---

### User Story 2 - Gerar narração segmentada a partir do vídeo real (Priority: P2)

Com a conectividade confirmada, o proprietário executa o teste multimodal sobre o vídeo de referência. O teste valida o arquivo (existência, formato, duração, tamanho) e verifica se o modelo aceita vídeo direto. Se aceitar, envia o vídeo (estratégia A). Se não aceitar, extrai localmente frames representativos com seus timestamps e os envia em ordem (estratégia B). O modelo devolve uma narração em pt-BR, organizada em segmentos cronológicos, que é validada automaticamente e salva.

**Why this priority**: é o objetivo central da POC. A conectividade só tem valor se o modelo interpretar o conteúdo visual real.

**Independent Test**: executar só o teste multimodal (com a conectividade já confirmada) e conferir que a resposta original e a narração validada foram gravadas na pasta de resultados, com a estratégia usada registrada.

**Acceptance Scenarios**:

1. **Given** o vídeo de referência presente e o modelo disponível, **When** o teste multimodal é executado, **Then** o conteúdo visual do vídeo é enviado por uma das duas estratégias, a estratégia usada fica registrada e a narração recebida é salva.
2. **Given** que o modelo não aceita vídeo direto, **When** o teste é executado, **Then** frames são extraídos localmente, sem nenhum modelo de IA local, com timestamps em ordem cronológica, sem frames visualmente redundantes e com a quantidade enviada registrada.
3. **Given** uma resposta com JSON válido, **When** a validação automática roda, **Then** ela verifica campos obrigatórios, ordem cronológica, início antes do fim, ausência de sobreposição, limites dentro da duração real, textos não vazios, idioma pt-BR e extensão do texto compatível com cada segmento, e grava o resultado de cada verificação.
4. **Given** uma resposta sem JSON válido ou com timestamps inconsistentes, **When** a validação roda, **Then** a resposta original continua salva, a falha é registrada com o motivo e o teste não gera uma narração "corrigida" nem inventada.
5. **Given** que o vídeo não existe no caminho esperado, **When** o teste é executado, **Then** ele informa o caminho esperado e termina sem chamar a API e sem simular resultados.

---

### User Story 3 - Relatório técnico e recomendação (Priority: P3)

Ao fim da execução, é gerado um relatório técnico com as métricas coletadas, os resultados das validações, os erros, as limitações, os pontos positivos e negativos e a recomendação sobre trocar o Ollama pelo OpenRouter. A avaliação humana da qualidade da narração, feita assistindo ao vídeo original, entra no relatório antes da recomendação final.

**Why this priority**: o relatório transforma a execução numa decisão. Depende das duas histórias anteriores para ter conteúdo.

**Independent Test**: depois das execuções, abrir o relatório e conferir que todos os campos listados existem, com valores medidos ou marcados como "indisponível", e que a recomendação se apoia nos resultados registrados.

**Acceptance Scenarios**:

1. **Given** execuções concluídas (com sucesso ou falha), **When** o relatório é gerado, **Then** ele contém: modelo solicitado e efetivamente usado, provedor, estratégia visual, duração e tamanho do vídeo, número de frames (quando houver), tempo de processamento, tokens de entrada e saída, custo, número de requisições, resultado das validações, erros, limitações, pontos positivos e negativos, qualidade da narração e recomendação final.
2. **Given** uma métrica não informada pela API, **When** o relatório é gerado, **Then** ela aparece como "indisponível", nunca com um valor estimado ou inventado.
3. **Given** que a narração passou na validação automática, **When** o relatório é concluído, **Then** a qualidade narrativa e a coerência visual vêm da avaliação humana registrada (notas de 1 a 5 nos quatro critérios da FR-016, com comentários), e não só do JSON válido.

---

### Edge Cases

- O modelo gratuito some do catálogo, muda de identificador ou passa a ser pago entre a validação e a execução: o teste para e informa, sem fallback.
- A API responde com outro modelo, por roteamento do provedor: o modelo efetivamente usado é registrado e destacado no relatório. Se não for gratuito, isso conta como falha do critério "nenhum modelo pago".
- O limite diário ou por minuto da cota gratuita é atingido no meio da execução: o teste para, registra o ponto de parada e não tenta de novo em sequência.
- Timeout ou queda de conexão: uma mensagem clara, sem retentativas em loop. No máximo uma nova tentativa, configurável.
- O vídeo ultrapassa o tamanho, a duração ou o formato aceitos pelo modelo: o teste informa o limite violado antes de enviar.
- A extração de frames falha (arquivo corrompido, ferramenta local ausente): mensagem que identifica a causa, sem chamada à API.
- Resposta vazia, JSON em bloco de código Markdown ou com texto ao redor: a resposta original é salva e a extração do JSON é tentada só uma vez, de forma determinística. Se falhar, conta como "JSON inválido".
- A narração cita tecnologias ou funcionalidades que não aparecem no vídeo: é registrado como alucinação na avaliação humana.
- O vídeo tem faixa de áudio: a POC avalia só o conteúdo visual, e o relatório registra se o áudio foi ou não considerado.

## Requirements *(mandatory)*

### Functional Requirements

**Configuração e segurança**

- **FR-001**: A POC MUST ler a chave, o endereço base e o identificador do modelo do OpenRouter da configuração de ambiente do backend, acrescentados ao arquivo existente sem alterar nem remover as configurações atuais (incluindo as do provedor local).
- **FR-002**: A chave MUST NOT aparecer em código, logs, saída do terminal, respostas salvas, relatório ou frontend. O arquivo de ambiente continua fora do versionamento.
- **FR-003**: A POC MUST usar exclusivamente o modelo `google/gemma-4-26b-a4b-it:free` e MUST NOT usar nenhum outro modelo, pago ou gratuito, nem de forma automática nem por troca manual na configuração. Se esse modelo estiver indisponível, deixar de ser gratuito ou não aceitar entrada visual, a POC MUST terminar e registrar o achado no relatório como resultado da avaliação.

**Conectividade (Etapa 1)**

- **FR-004**: O teste de conectividade MUST validar a presença da chave antes de qualquer requisição.
- **FR-005**: O teste MUST consultar a disponibilidade do modelo configurado e registrar suas modalidades de entrada aceitas (texto, imagem, vídeo) e se ele é gratuito.
- **FR-006**: O teste MUST enviar um prompt textual simples em pt-BR e mostrar a resposta, o tempo de resposta, o modelo usado, os tokens e o custo quando a API informar.
- **FR-007**: O teste multimodal MUST NOT ser executado se a conectividade não tiver sido confirmada.

**Interpretação do vídeo (Etapa 2)**

- **FR-008**: A POC MUST validar a existência, o formato, a duração e o tamanho do vídeo, e a compatibilidade com os limites declarados do modelo, antes de qualquer envio.
- **FR-009**: A POC MUST priorizar o envio direto do vídeo (estratégia A) quando o modelo e o provedor aceitarem vídeo como entrada. Caso contrário, MUST usar a extração local de frames (estratégia B).
- **FR-010**: Na estratégia B, os frames MUST ser extraídos localmente sem modelo de IA, MUST manter a ordem cronológica e o timestamp original de cada frame, MUST descartar frames quase idênticos ao anterior e MUST ter a quantidade registrada. O máximo é **20 frames** por requisição, com amostragem de cerca de 1 frame a cada 2 s distribuída por toda a duração do vídeo. Esse limite pode ser configurado sem alterar a lógica.
- **FR-011**: A estratégia usada MUST ser registrada nos resultados e no relatório.
- **FR-012**: O vídeo real MUST ser a única fonte de interpretação. Nenhum contexto textual sobre o projeto (título, descrição, stack, direcionamento) é enviado ao modelo além do prompt de narração, e a POC MUST NOT ler o banco de dados. Descrições prontas MUST NOT substituir a análise visual.

**Narração (Etapa 3)**

- **FR-013**: O prompt de narração MUST ser configurável sem alterar a lógica da integração. O prompt inicial é o definido pelo proprietário (seção 10 da descrição original).
- **FR-014**: A narração MUST ser pedida em pt-BR, em segmentos cronológicos com início e fim, num JSON com duração total, idioma e lista de segmentos.

**Validação**

- **FR-015**: A resposta MUST ser validada quanto a: JSON válido, campos obrigatórios, existência de segmentos, ordem cronológica, início antes do fim, ausência de sobreposição, limites dentro da duração real (com tolerância de até 1 s no fim), textos não vazios, idioma pt-BR e extensão do texto compatível com a duração do segmento.
- **FR-016**: Uma resposta válida em JSON MUST NOT ser considerada satisfatória sem avaliação humana. O proprietário assiste ao vídeo original e dá nota de 1 a 5, com comentário curto, a quatro critérios: (1) fidelidade ao conteúdo do vídeo, (2) ausência de invenções, (3) precisão dos timestamps em relação às cenas, (4) qualidade do texto em pt-BR. A narração é aprovada se a média for ≥ 4 **e** "ausência de invenções" tiver nota 5. O relatório MUST trazer uma seção para essa avaliação, e a recomendação final MUST considerar o resultado.

**Registro e resultados**

- **FR-017**: A POC MUST salvar a resposta original da API, com os metadados disponíveis e sem credenciais.
- **FR-018**: A POC MUST salvar a narração estruturada e o resultado da validação, inclusive quando a validação falhar.
- **FR-019**: A POC MUST gerar o relatório técnico com todos os campos da User Story 3. Métricas ausentes aparecem como "indisponível".
- **FR-020**: Os resultados MUST ser mostrados no terminal e gravados na pasta de resultados da POC.

**Erros e consumo de cota**

- **FR-021**: A POC MUST dar mensagens distintas e claras para: chave ausente, chave inválida, modelo indisponível, limite de requisições, timeout, falha de conexão, vídeo inexistente, formato incompatível, tamanho excedido, duração excedida, falha na extração de frames, resposta vazia, JSON inválido e timestamps inconsistentes.
- **FR-022**: A POC MUST limitar as retentativas a no máximo uma por chamada, configurável, e MUST NOT entrar em reprocessamento automático que consuma a cota gratuita.

**Isolamento e escopo**

- **FR-023**: Todo o código experimental MUST ficar numa área isolada dos testes do backend e MUST NOT rodar na suíte padrão de testes. Ele roda só por execução explícita, como os testes manuais de IA local que já existem.
- **FR-024**: A POC MUST NOT alterar frontend, banco de dados, tabelas, rotas, autenticação, fluxo de cadastro de projetos, integração com o Ollama ou o provedor de IA em uso.
- **FR-025**: A POC MUST NOT gerar áudio nem criar infraestrutura nova.
- **FR-026**: Vídeos e resultados que possam conter dados do projeto MUST NOT ser versionados. A pasta de resultados e eventuais cópias do vídeo ficam fora do versionamento.
- **FR-027**: A entrega MUST incluir instruções de reprodução: configuração, comandos de execução e onde encontrar os resultados.

### Key Entities

- **Configuração do provedor**: chave (secreta), endereço base, identificador do modelo e parâmetros de tempo limite e retentativa.
- **Execução de teste**: etapa (conectividade ou multimodal), início e fim, duração, número de requisições, modelo solicitado e efetivamente usado, tokens, custo, erros.
- **Vídeo de referência**: caminho, formato, duração, tamanho, resolução e presença de áudio.
- **Frame extraído** (estratégia B): timestamp original e posição na sequência.
- **Narração**: duração total, idioma e segmentos (início, fim, texto).
- **Resultado de validação**: cada verificação, com aprovado/reprovado e motivo.
- **Relatório técnico**: consolida execuções, validações, avaliação humana e recomendação.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: O teste de conectividade termina com resposta válida em pt-BR em uma única execução, com tempo de resposta registrado.
- **SC-002**: 100% das requisições feitas na POC usam o modelo gratuito configurado. Nenhum custo diferente de zero é registrado.
- **SC-003**: O vídeo real de referência, de cerca de 41,6 s, é usado como entrada visual, e a estratégia (vídeo direto ou frames) fica registrada.
- **SC-004**: A narração gerada passa em todas as verificações automáticas da FR-015. Todos os segmentos ficam entre 0 s e a duração real do vídeo.
- **SC-005**: Na avaliação humana com o vídeo original (FR-016), a narração tem média ≥ 4 nos quatro critérios e nota 5 em "ausência de invenções". Nenhum segmento descreve funcionalidade, tecnologia ou tela que não aparece no vídeo (não existe outro contexto fornecido).
- **SC-006**: O ciclo completo (conectividade e narração) usa no máximo 5 requisições à API, para preservar a cota gratuita.
- **SC-007**: A resposta original, a narração estruturada e o relatório existem na pasta de resultados ao fim da execução, sem nenhuma credencial em seu conteúdo.
- **SC-008**: A suíte de testes existente do backend continua passando sem alterações, e nenhum arquivo do frontend, de migração do banco ou de rota é modificado.
- **SC-009**: Outra pessoa consegue reproduzir a POC seguindo só as instruções entregues, em até 15 minutos de configuração.

## Assumptions

- A chave do OpenRouter é fornecida pelo proprietário. Sem ela, só as validações locais (vídeo, frames) podem ser exercitadas, e os resultados da API ficam registrados como não executados, nunca simulados.
- O modelo `google/gemma-4-26b-a4b-it:free` é o único avaliado nesta POC. Disponibilidade, gratuidade e modalidades aceitas são confirmadas no início da execução. Avaliar outros modelos exige uma nova especificação.
- A POC avalia só o conteúdo visual. A faixa de áudio do vídeo não é enviada nem transcrita.
- A extração de frames usa uma ferramenta local de processamento de mídia disponível ou instalável no ambiente de desenvolvimento, sem modelo de IA.
- A "extensão do texto compatível com o segmento" usa como referência uma velocidade de fala de cerca de 2 a 3 palavras por segundo em pt-BR.
- A detecção de idioma pt-BR pode ser heurística (por exemplo, palavras e acentuação típicas). Casos ambíguos vão para a avaliação humana.
- Os testes experimentais ficam junto da estrutura de testes do backend, marcados para execução manual, seguindo o padrão já usado para os testes com IA local.
- A segmentação com timestamps é avaliada só como capacidade do modelo. Adotá-la no produto exige outra feature e, se preciso, revisão do Princípio VI da constituição.
- A troca definitiva do provedor de IA depende de aprovação do proprietário e de uma nova especificação.
