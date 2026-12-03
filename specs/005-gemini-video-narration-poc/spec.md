# Feature Specification: POC de interpretação e narração de vídeo com a API do Google Gemini

**Feature Branch**: `005-gemini-video-narration-poc`

**Created**: 2026-12-01

**Status**: Draft

**Input**: User description: "POC — Integração Gemini API para Interpretação e Narração de Vídeos: validar, de forma exclusivamente experimental e isolada, se um modelo Gemini Flash-Lite do plano gratuito (inicialmente `gemini-2.5-flash-lite`), acessado diretamente pela API do Google com o SDK oficial e sem OpenRouter, consegue receber o MP4 real de um projeto do portfólio, interpretá-lo e gerar uma narração profissional em pt-BR segmentada com timestamps, registrando métricas, limitações e uma recomendação sobre substituir futuramente o Ollama local. Sem alterar frontend, banco, rotas, autenticação ou o fluxo atual de narração; sem modelos pagos." (descrição completa, seções 1–19, recebida em 2026-12-01)

## Contexto

Hoje a narração por IA do portfólio roda localmente (Ollama + Qwen3-VL). O uso de IA é baixo e pontual: só quando o proprietário cadastra um projeto ou pede uma nova narração. Visitantes nunca disparam a IA. Por isso o proprietário quer avaliar uma API externa gratuita no lugar do modelo local.

**Relação com a feature 004** (POC OpenRouter + Gemma 4): a 004 está implementada e validou a chave e o catálogo. Nas duas execuções reais, porém, o modelo gratuito foi bloqueado pelo limite compartilhado do provedor upstream (HTTP 429, *"temporarily rate-limited upstream"*), e o próprio OpenRouter sugeriu usar uma chave do Google diretamente. Esta feature testa justamente esse caminho direto, **sem intermediário**. A 004 continua como está. Seus resultados e seu código de validação podem ser reaproveitados, mas não alterados.

Esta feature é **somente uma prova de conceito**: ela gera evidências (respostas, métricas e relatório) para uma decisão futura, e nada do produto em uso muda.

A segmentação com timestamps vai além da apresentação textual em Markdown exigida pelo Princípio VI da constituição. Aqui ela é medida só como capacidade do modelo.

**Vídeo de referência**: `D:\portifolio\video\projects\0e07309e-7a90-4c16-9d2a-59151ce67ae1\video.mp4`. É um MP4 H.264 + AAC de cerca de 41,6 s e 5,8 MB, vertical (576×1280), **com faixa de áudio**.

## Clarifications

### Session 2026-12-01

- Q: Se o modelo configurado estiver descontinuado ou indisponível no plano gratuito, a POC pode usar sozinha outro Flash-Lite gratuito com suporte a vídeo? → A: Sim. Ela usa automaticamente o Flash-Lite gratuito mais recente que aceite vídeo, entre os modelos listados pelo próprio Google, e registra a troca em destaque no relatório. Nunca usa modelo pago nem de outra família.
- Q: Como a POC confirma que o projeto da chave está no plano gratuito, se a API não informa o faturamento? → A: Por uma confirmação explícita do proprietário na configuração, desligada por padrão, feita depois de conferir no Google AI Studio que o projeto está sem faturamento. Sem ela, nada é gerado. O relatório registra que a gratuidade foi declarada pelo proprietário, e não detectada pela API.
- Q: A POC 005 reaproveita a validação e o relatório da POC 004 importando de lá ou tem cópias próprias? → A: Importa da 004 sem alterá-la (validação da narração, leitura de timestamps, escrita protegida de arquivos) e estende só o que é novo (repetições, truncamento, campos do relatório do Gemini).

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Confirmar conectividade com o modelo gratuito do Gemini (Priority: P1)

O proprietário configura a chave do Google AI Studio no ambiente do backend e executa um teste de conectividade. O teste confirma que a chave é aceita, que o modelo configurado existe e aceita vídeo, e que o uso é gratuito. Depois envia uma pergunta simples e mostra no terminal a resposta, o tempo, o modelo e os tokens.

**Why this priority**: é o pré-requisito de tudo e o teste mais barato para achar bloqueios (chave inválida, modelo descontinuado, projeto sem plano gratuito, limite atingido).

**Independent Test**: com a chave preenchida, executar só o teste de conectividade e ver no terminal uma resposta em pt-BR com as métricas. Com a chave vazia, ver uma mensagem clara de chave ausente, sem nenhuma chamada.

**Acceptance Scenarios**:

1. **Given** uma chave válida e o modelo disponível, **When** o teste de conectividade é executado, **Then** o terminal mostra a resposta em pt-BR, o tempo de resposta, o modelo solicitado e o efetivamente usado, e os tokens (ou "indisponível" quando a API não informar).
2. **Given** a chave ausente, **When** o teste é executado, **Then** ele termina com "chave do Gemini não configurada", sem requisição e sem mostrar credenciais.
2a. **Given** que o proprietário não confirmou na configuração que o projeto está sem faturamento, **When** o teste é executado, **Then** ele termina antes de qualquer geração, com instruções para conferir e confirmar.
3. **Given** que o modelo configurado está descontinuado, indisponível no plano gratuito ou não aceita vídeo, **When** o teste é executado, **Then** a POC escolhe o Flash-Lite gratuito mais recente com suporte a vídeo entre os listados pelo Google, mostra no terminal o motivo e o modelo substituto, e registra a troca. Se não houver nenhum candidato, ela para com uma mensagem clara.
4. **Given** a chave inválida, o limite de requisições atingido ou um projeto que exige faturamento, **When** o teste é executado, **Then** a mensagem distingue os três casos e não repete a chamada automaticamente.
5. **Given** uma resposta de texto bem-sucedida, **When** o relatório é gerado, **Then** ele deixa claro que essa resposta **não** comprova a capacidade de interpretar vídeo.

---

### User Story 2 - Enviar o vídeo real e gerar a narração segmentada (Priority: P2)

Com a conectividade confirmada, o proprietário executa o teste multimodal. O teste valida o vídeo (existência, formato, duração, tamanho, limites do Gemini e autorização para envio externo) e faz o upload do MP4 original para o armazenamento de arquivos do Gemini. Ele acompanha o processamento do arquivo até que fique disponível (ou até o tempo limite) e pede a narração em formato estruturado. Depois valida a resposta, salva os resultados e **apaga o arquivo remoto**.

**Why this priority**: é o objetivo central, avaliar se o Gemini interpreta o vídeo diretamente (imagem e áudio) sem extração manual de frames.

**Independent Test**: com a conectividade confirmada e o envio autorizado, executar só o teste multimodal e conferir que a resposta original e a narração validada foram gravadas, que a estratégia usada foi registrada e que o arquivo remoto foi excluído.

**Acceptance Scenarios**:

1. **Given** o vídeo de referência dentro dos limites e o envio externo autorizado, **When** o teste é executado, **Then** o MP4 original é enviado sem modificação e sem cópia local, o estado do arquivo remoto é acompanhado até ficar pronto, a narração é pedida e a estratégia "vídeo direto" fica registrada.
2. **Given** que o processamento remoto falha ou passa do tempo limite configurado, **When** o teste está aguardando, **Then** a espera termina (nunca há espera infinita), o estado final e o tempo decorrido são registrados e o arquivo remoto é excluído.
3. **Given** que o vídeo passa dos limites do Gemini, **When** a validação local roda, **Then** a limitação é registrada **antes** do envio, e a estratégia alternativa (trechos menores ou frames, com timestamps originais preservados) só é usada se a validação indicar necessidade, ficando registrada.
4. **Given** uma resposta com JSON válido, **When** a validação automática roda, **Then** são verificados os campos obrigatórios, a ordem cronológica, o início antes do fim, a ausência de sobreposição, os limites dentro da duração real (obtida localmente), os textos válidos, o idioma pt-BR, a extensão compatível com o tempo (120 a 150 palavras/min), as repetições excessivas e a ausência de truncamento, e cada resultado fica registrado.
5. **Given** uma resposta inválida, truncada ou com timestamps inconsistentes, **When** a validação roda, **Then** a resposta original continua salva, os problemas são registrados e nada é corrigido em silêncio nem completado com segmentos inventados.
6. **Given** que o envio externo do vídeo não foi autorizado pelo proprietário, **When** o teste é executado, **Then** ele termina antes de qualquer upload, com uma mensagem que explica como autorizar.
7. **Given** que o vídeo não existe no caminho esperado, **When** o teste é executado, **Then** ele informa o caminho e termina sem chamar a API e sem simular resultados.

---

### User Story 3 - Relatório técnico, avaliação humana e recomendação (Priority: P3)

Ao fim, é gerado um relatório com as métricas, as validações, os erros, as limitações, os pontos positivos e negativos e a recomendação sobre trocar o Ollama pela API do Gemini. A avaliação humana da narração, feita assistindo ao vídeo original, é incorporada antes da recomendação final. O relatório também compara o resultado com a POC 004 (OpenRouter).

**Why this priority**: transforma a execução numa decisão fundamentada. Depende das histórias anteriores para ter conteúdo.

**Independent Test**: depois das execuções, abrir o relatório e conferir todos os campos (valores medidos ou "indisponível"), a seção de avaliação humana e a recomendação apoiada nos resultados.

**Acceptance Scenarios**:

1. **Given** execuções concluídas (com sucesso ou falha), **When** o relatório é gerado, **Then** ele contém: modelo solicitado; modelo efetivamente usado, quando identificável; provedor; estratégia de análise visual; caminho do vídeo; duração real; tamanho; tempo de upload; tempo de processamento do arquivo; tempo de geração da narração; tempo total da operação; tokens de entrada, de saída e total; número de requisições; resultado das validações; situação do plano gratuito; custo confirmado, quando disponível; erros; limitações; pontos positivos e negativos; qualidade da narração; comparação com a POC 004; e recomendação final.
2. **Given** uma métrica não informada pela API, **When** o relatório é gerado, **Then** ela aparece como "indisponível", nunca com um valor estimado ou inventado.
3. **Given** que a API não devolve informação financeira, **When** o relatório trata de custo e plano, **Then** o custo aparece como "indisponível" e a situação do plano gratuito mostra só o que foi verificado (e como). A requisição **não** é declarada gratuita só porque não houve cobrança informada.
4. **Given** a narração aprovada na validação automática, **When** o relatório é concluído, **Then** a qualidade narrativa e a coerência vêm da avaliação humana registrada, e a recomendação fica "pendente" até essa avaliação existir.

---

### Edge Cases

- O modelo sugerido foi descontinuado ou renomeado: a POC troca automaticamente pelo Flash-Lite gratuito mais recente que aceite vídeo (Clarificação 1) e registra a troca. Se nenhum Flash-Lite gratuito com vídeo estiver disponível, a execução é interrompida.
- O modelo substituto também falha (por exemplo, limite atingido): não há uma segunda troca, e a execução é interrompida.
- A cota gratuita diária ou por minuto é atingida no meio da execução: o teste para, registra o ponto de parada e mantém a limpeza do arquivo remoto.
- O projeto da chave tem faturamento ativo: a POC não consegue detectar isso. A proteção é a confirmação obrigatória do proprietário (FR-007), e o relatório registra essa limitação.
- O upload termina, mas o arquivo fica preso em processamento: a espera termina no tempo limite configurado e o arquivo remoto é excluído.
- A exclusão do arquivo remoto falha: o erro é registrado com o identificador do arquivo, para remoção manual, e o relatório informa que o arquivo expira sozinho no prazo do provedor.
- A resposta é cortada por limite de tokens de saída: conta como "truncada" e não é aproveitada como narração válida.
- O modelo ignora o formato estruturado e devolve texto com JSON: a resposta original é salva e a extração do JSON é tentada uma única vez, de forma determinística.
- O áudio do vídeo influencia a narração (fala, música): isso é registrado como achado. O áudio faz parte da análise nesta POC.
- A narração descreve a arquitetura interna em vez do que a interface mostra, ou cita tecnologias que não aparecem: é registrado como invenção na avaliação humana.
- O vídeo contém dados pessoais, corporativos ou credenciais: o envio fica bloqueado até o proprietário autorizar explicitamente.
- Timeout ou queda de conexão: mensagem clara, no máximo uma nova tentativa, e limpeza do arquivo remoto.
- A cota gratuita está esgotada ou o modelo está indisponível no plano gratuito: a execução é **interrompida**, sem recorrer a serviço, modelo ou faturamento pagos, e o impedimento é documentado no relatório.
- A chave não tem permissão para o serviço de arquivos ou para o modelo: a mensagem distingue "permissão insuficiente" de "chave inválida".

## Requirements *(mandatory)*

### Functional Requirements

**Configuração e segurança**

- **FR-001**: A POC MUST ler a chave do Gemini, o identificador do modelo e o tempo limite da configuração de ambiente do backend. As variáveis são acrescentadas sem alterar nem remover as existentes (incluindo as do Ollama e da POC 004). Se já existir uma chave do Gemini configurada, ela MUST ser reaproveitada.
- **FR-002**: O exemplo de configuração versionado do backend MUST receber só os **nomes** das novas variáveis, sem valores reais.
- **FR-003**: A chave MUST NOT aparecer em código, logs, saída do terminal, arquivos de resultado, relatório, prompts ou frontend. A configuração real continua fora do versionamento.
- **FR-004**: A POC MUST acessar o Google Gemini **diretamente**, usando o SDK oficial do provedor, **sem** intermediários como o OpenRouter.
- **FR-005**: A POC MUST usar o modelo configurado se ele existir, aceitar vídeo e estiver no plano gratuito. Caso contrário (detectado na consulta do modelo ou na primeira geração, o teste de texto), MUST escolher **uma única vez**, antes da geração da narração, o Flash-Lite gratuito mais recente com suporte a vídeo entre os modelos listados pelo próprio Google, e registrar o motivo e o modelo substituto no terminal e no relatório. A POC MUST NOT usar modelo pago, modelo de outra família nem fazer uma segunda troca durante a execução. Se não houver nenhum candidato, a execução MUST ser interrompida.

**Conectividade (Etapa 1)**

- **FR-006**: O teste de conectividade MUST validar a presença da chave antes de qualquer requisição, confirmar que o modelo existe e aceita vídeo, e registrar as informações do modelo que a API expõe (por exemplo, limites de tokens).
- **FR-007**: **Antes de qualquer chamada de geração** (inclusive o teste de texto), a POC MUST exigir a confirmação explícita do proprietário na configuração, desligada por padrão, de que o projeto da chave está sem faturamento (conferido no Google AI Studio). Sem essa confirmação, MUST terminar com uma mensagem que explica como conferir e confirmar. O relatório MUST registrar a situação do plano gratuito como "declarada pelo proprietário", e não como detectada pela API. A POC MUST NOT habilitar faturamento.
- **FR-008**: O teste MUST enviar o prompt textual da seção 7 da descrição original e mostrar a resposta, o tempo, o modelo e os tokens, quando houver.
- **FR-009**: O teste multimodal MUST NOT ser executado se a conectividade não tiver sido confirmada.

**Envio e interpretação do vídeo (Etapa 2)**

- **FR-010**: A POC MUST validar a existência, o formato, a duração real (obtida localmente), o tamanho e a compatibilidade com os limites documentados do Gemini **antes** do envio.
- **FR-011**: O envio externo MUST exigir uma **autorização explícita do proprietário**, registrada na configuração da POC e desligada por padrão, declarando que o vídeo não contém dados confidenciais, pessoais sensíveis ou credenciais. Sem ela, nenhum upload acontece.
- **FR-012**: A estratégia principal MUST ser o **envio direto do MP4 original** pelo serviço de arquivos do Gemini, a partir do armazenamento existente, sem cópia nem modificação do vídeo.
- **FR-013**: A POC MUST acompanhar o estado de processamento do arquivo remoto (em processamento, pronto, com falha) com intervalos de consulta e o tempo limite configurado, sem espera infinita, e registrar o tempo de upload e o de processamento.
- **FR-014**: O arquivo remoto MUST ser excluído ao final, com sucesso ou falha, sempre que tiver sido criado. Uma falha na exclusão MUST ser registrada com o identificador do arquivo.
- **FR-015**: A estratégia alternativa (trechos menores ou frames, com os timestamps originais preservados) MUST ser usada **somente** quando o vídeo passar dos limites suportados, e MUST ficar registrada. A extração de frames MUST NOT ser o comportamento padrão.
- **FR-016**: O vídeo real MUST ser a única fonte de interpretação, junto com eventuais informações adicionais do proprietário, que nesta POC estão vazias por padrão. Descrições prontas MUST NOT substituir a análise.

**Narração (Etapa 3)**

- **FR-017**: O prompt de narração MUST ficar num arquivo separado da lógica, com o texto inicial da seção 10 da descrição original, e poder ser alterado sem mudar o código.
- **FR-018**: A POC MUST pedir a resposta no **formato estruturado** do Gemini, com um schema da narração (duração total, idioma e segmentos com início, fim e texto), quando o modelo aceitar. Se o modelo não aceitar, MUST pedir JSON pelo prompt e registrar a limitação.
- **FR-018a**: A POC MUST NOT ativar ferramentas adicionais do provedor que possam gerar cobrança ou consumo extra (por exemplo, busca na web, execução de código ou cache de contexto pago), nem fazer chamadas contínuas ou automáticas.

**Validação**

- **FR-019**: A resposta MUST ser validada quanto a: JSON válido; campos obrigatórios; existência de segmentos; ordem cronológica; início antes do fim; ausência de sobreposição; limites dentro da duração real (tolerância de 1 s no fim); textos não vazios; idioma pt-BR; extensão do texto compatível com o segmento (120 a 150 palavras/min como referência; reprova acima de 3,5 palavras/s); repetições excessivas; e conclusão sem truncamento.
- **FR-020**: Timestamps inconsistentes ou segmentos ausentes MUST NOT ser corrigidos nem completados. Os problemas MUST ser registrados.
- **FR-021**: Uma resposta com JSON válido MUST NOT ser considerada satisfatória sem avaliação humana. O proprietário assiste ao vídeo original e dá nota de 1 a 5, com comentário curto, a quatro critérios: (1) fidelidade ao conteúdo do vídeo, (2) ausência de invenções, (3) precisão dos timestamps, (4) qualidade do texto em pt-BR. A narração é aprovada se a média for ≥ 4 **e** "ausência de invenções" tiver nota 5.

**Registro e resultados**

- **FR-022**: A POC MUST salvar a resposta original do Gemini, com os metadados disponíveis (uso de tokens, motivo de término, versão do modelo, estado do arquivo) e sem credenciais.
- **FR-023**: A POC MUST salvar a narração estruturada e o resultado da validação, inclusive quando a validação falhar.
- **FR-024**: A POC MUST gerar o relatório técnico com todos os campos da User Story 3. Métricas ausentes aparecem como "indisponível". Custo e gratuidade MUST NOT ser presumidos pela falta de informação financeira. O relatório pode ser gerado de novo depois da avaliação humana, sem nova chamada à API.
- **FR-025**: Os resultados MUST ser mostrados no terminal e gravados na pasta de resultados da POC, que fica fora do versionamento.

**Erros e consumo de cota**

- **FR-026**: A POC MUST dar mensagens distintas e claras para: chave ausente; chave inválida; permissão insuficiente; modelo inexistente ou descontinuado; modelo sem suporte a vídeo; modelo indisponível no plano gratuito ou faturamento exigido; limite de requisições; limite de tokens; timeout; falha de conexão; vídeo inexistente; envio não autorizado; formato incompatível; tamanho excedido; duração excedida; falha no upload; falha ou tempo limite no processamento do arquivo; falha na exclusão do arquivo remoto; resposta vazia; resposta truncada; resposta bloqueada por filtro de segurança; JSON inválido; timestamps inconsistentes.
- **FR-027**: A POC MUST permitir no máximo uma retentativa por ciclo e no máximo 3 requisições de geração por ciclo completo (1 de texto e até 2 de narração). Ela MUST NOT entrar em reprocessamento automático. Se a cota gratuita acabar ou o modelo ficar indisponível, a execução MUST ser interrompida sem recorrer a serviços pagos.

**Isolamento e escopo**

- **FR-028a**: Para evitar duplicação, a POC MUST reaproveitar **por importação** os componentes já validados da POC 004 (regras de validação da narração, leitura de timestamps, escrita de resultados protegida contra vazamento da chave), sem alterar nenhum arquivo da 004. Ela só implementa o que é novo: as regras de repetições excessivas e de truncamento e os campos de relatório próprios do Gemini.
- **FR-028**: O código experimental MUST ficar numa área isolada dos testes do backend, e os testes com chamadas reais MUST rodar só por execução explícita, fora da suíte padrão.
- **FR-029**: A POC MUST NOT alterar frontend, banco de dados, tabelas, rotas, autenticação, fluxo de cadastro de projetos, integração com o Ollama, provedor de IA em uso nem a POC 004. Ela MUST NOT modificar o vídeo original nem integrar o OpenRouter.
- **FR-030**: A POC MUST NOT gerar áudio, criar infraestrutura nova nem executar modelos de IA localmente. O processamento local de mídia sem IA (por exemplo, ler a duração) é permitido.
- **FR-031**: A entrega MUST incluir instruções de reprodução (configuração, autorizações, comandos, resultados, avaliação humana).
- **FR-032**: Quando a chave e o vídeo estiverem disponíveis, a entrega MUST incluir a **execução real** contra a API, não só testes com respostas simuladas. Qualquer impedimento à execução real MUST ser documentado no relatório.
- **FR-033**: O relatório e as instruções MUST avisar que o conteúdo enviado pelo plano gratuito pode ser usado pelo Google conforme os termos de serviço dele. É por isso que a autorização de envio (FR-011) é obrigatória.

### Key Entities

- **Configuração do Gemini**: chave (secreta), modelo, tempo limite, autorização de envio externo, confirmação de plano gratuito, parâmetros de retentativa e de consulta do estado do arquivo.
- **Execução de teste**: etapa, duração, número de requisições, modelo solicitado e usado, tokens (por modalidade, quando houver), erros.
- **Vídeo de referência**: caminho, formato, duração real, tamanho, resolução e presença de áudio.
- **Arquivo remoto**: identificador, estado de processamento, tempos de upload e de processamento, resultado da exclusão.
- **Narração**: duração total, idioma e segmentos (início, fim, texto).
- **Resultado de validação**: cada verificação, com aprovado ou reprovado e o motivo.
- **Avaliação humana**: notas de 1 a 5 em quatro critérios, comentários e recomendação.
- **Relatório técnico**: consolida tudo, inclusive a comparação com a POC 004.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: O teste de conectividade termina com resposta válida em pt-BR numa única execução, com tempo e modelo registrados.
- **SC-002**: O vídeo real de referência (cerca de 41,6 s) é enviado sem modificação e interpretado diretamente, sem extração de frames, numa única execução do teste multimodal.
- **SC-003**: A espera pelo processamento do arquivo remoto nunca passa do tempo limite configurado (padrão de 300 s), e o arquivo remoto é excluído em 100% das execuções em que foi criado (ou a falha fica registrada com o identificador).
- **SC-004**: A narração passa em todas as verificações automáticas bloqueantes da FR-019, com todos os segmentos entre 0 s e a duração real do vídeo.
- **SC-005**: Na avaliação humana, a narração tem média ≥ 4 e nota 5 em "ausência de invenções".
- **SC-006**: Um ciclo completo (conectividade e narração) usa no máximo 3 requisições de geração, todas dentro do plano gratuito verificado (FR-007), sem faturamento habilitado e sem nenhum modelo pago.
- **SC-007**: A resposta original, a narração estruturada e o relatório existem na pasta de resultados ao fim da execução, sem credenciais em seu conteúdo.
- **SC-008**: A suíte de testes existente do backend continua passando, e nenhum arquivo do frontend, de migração do banco, de rota ou da POC 004 é modificado, nem o vídeo original.
- **SC-010**: Os 20 critérios de aceite da seção 17 da descrição original aparecem no relatório, cada um como atendido, não atendido ou pendente, com evidência.
- **SC-009**: Outra pessoa consegue reproduzir a POC seguindo só as instruções entregues, em até 15 minutos de configuração.

## Assumptions

- A descrição completa (seções 1 a 19) não define o formato da avaliação humana nem o número máximo de requisições. Por isso **foram mantidos os da POC 004**: notas de 1 a 5 em quatro critérios (FR-021) e no máximo 3 requisições de geração por ciclo (FR-027), ajustado para o fluxo sem fallback de modelo.
- A chave do Google AI Studio é fornecida pelo proprietário. Que o projeto dela está sem faturamento é declarado pelo proprietário na configuração (Clarificação 2), não detectado. Sem a chave, só as validações locais são exercitadas, e nada é simulado.
- `gemini-2.5-flash-lite` é o modelo inicial. Disponibilidade, suporte a vídeo, gratuidade, limites (tamanho, duração, tokens, requisições) e suporte a resposta estruturada são confirmados na documentação oficial durante o planejamento e checados de novo na execução.
- O vídeo de referência é uma demonstração de software sem dados confidenciais, mas a confirmação formal cabe ao proprietário, pela autorização da FR-011.
- O áudio do vídeo é enviado junto com o MP4 e pode ser considerado pelo modelo. Esta é uma diferença intencional em relação à POC 004, que avaliava só a imagem.
- Nenhuma informação adicional do projeto é enviada por padrão, para manter a comparação com a POC 004 (Clarificação 1 da 004). O prompt pode receber contexto no futuro sem mudar o código.
- A POC 005 depende da pasta da POC 004 (importação, Clarificação 3). Se a 004 for removida no futuro, os componentes comuns precisarão ser movidos antes. Isso fica registrado para a feature de integração definitiva.
- O arquivo remoto, se a exclusão falhar, expira sozinho no prazo de retenção do provedor (a confirmar na documentação).
- Uma dependência nova (o SDK oficial do Gemini) é aceitável nesta POC, desde que seja justificada no plano, como exige a constituição, e fique restrita ao ambiente de desenvolvimento e teste.
- A migração definitiva depende de aprovação do proprietário e de uma nova especificação, que deve reaproveitar os componentes validados aqui e **persistir** a narração gerada, para que visitantes nunca disparem chamadas à API.
