# Feature Specification: Frontend do Portfólio Profissional Nocturne

**Feature Branch**: `002-portfolio-frontend`

**Created**: 2026-11-28

**Status**: Draft

**Input**: User description: "Especificação exclusiva do frontend do portfólio profissional Nocturne,
tomando como referência a constituição, o protótipo `frontendRef/nocturne-prototipo-v2.html`, a
especificação e o planejamento técnico do backend, os contratos da API REST e as decisões
arquiteturais aprovadas. Transformar o protótipo visual numa aplicação funcional, moderna,
profissional, responsiva e interativa, preservando a identidade visual, a sofisticação, o minimalismo
e a proposta conceitual. Cobrir autenticação, gerenciamento de projetos, upload de vídeos, geração da
apresentação textual por IA, reprodução opcional de áudio e apresentação das especificações
técnicas. Sem painel administrativo independente: o gerenciamento fica integrado ao próprio
portfólio quando o proprietário está autenticado. Não alterar backend, contratos nem constituição.
Identificar responsabilidades, requisitos funcionais e não funcionais, comportamentos esperados e
critérios de aceitação. Sem código e sem escolha de tecnologias."

## Referências e limites

| Referência | Papel nesta spec |
|------------|------------------|
| `.specify/memory/constitution.md` (v2.1.0) | Regras que prevalecem sobre esta spec (Princípios I–VII e portões de qualidade) |
| `frontendRef/nocturne-prototipo-v2.html` | Fonte de verdade visual e de interação (Princípio I). Somente leitura |
| `specs/001-portfolio-backend/spec.md` e `plan.md` | Responsabilidades do backend, decisões D-01–D-14 e P-01–P-14 |
| `specs/001-portfolio-backend/contracts/rest-api.md` | Contrato que o frontend consome **sem alteração** (schemas, estados, badges §2.5, erros §6) |
| `specs/001-portfolio-backend/data-model.md` | Estados e transições (`status`, `upload_status`, `narration_status`, `audio_status`) |

Esta feature **não altera** o backend, o contrato REST nem a constituição. Quando esta spec
encontra uma lacuna no contrato, ela adota um comportamento que funciona com o contrato atual e
registra a lacuna em "Dependências e riscos".

## Clarifications

### Session 2026-11-28

- Q: Em projetos publicados, a seção "Pontos a confirmar" aparece para visitantes? → A: **Não**. O
  frontend a oculta na visão pública e a mostra só ao proprietário, sem alterar o texto salvo (FR-022).
- Q: O que o quadro "Prompt do sistema" mostra, se o contrato só expõe `prompt_version`? → A: **A
  versão do prompt e "Definido pela equipe"**, sem o texto e sem alteração do contrato (FR-043).
- Q (briefing do plano, 2026-11-28): como se cria um projeto e qual o rótulo da ação de IA? → A:
  **diálogo "Novo projeto"** com os dados iniciais (DV-12) e ação **"Narrar projeto com IA"** (DV-14).
  O rótulo da tag continua "Narração IA" (Constituição VII, confirmado pelo proprietário).
- Q (`/speckit-analyze`, 2026-11-28): os desvios DV-01 a DV-14 estão aprovados? → A: **Sim**. O
  proprietário aprovou todas as recomendações da análise, incluindo a tabela completa de desvios
  intencionais do protótipo (Princípio I).
- Q (plano, 2026-11-28): renderizar páginas no servidor para SEO e prévia de links? → A: **Não**.
  A interface fica como o protótipo, só no navegador, sem renderização em Node (PF-02). A prévia por
  projeto fica fora da V1. A constituição foi emendada para a v2.1.0, que torna a renderização no
  servidor opcional até a feature de infraestrutura de produção.

## User Scenarios & Testing *(mandatory)*

### Atores

- **Visitante**: qualquer pessoa sem login (recrutador, cliente, colega). Navega e lê o conteúdo
  público. Nunca vê nem aciona controles de gerenciamento.
- **Proprietário**: o dono do portfólio (Anderson Martins), com conta criada fora do sistema. Depois
  de entrar, as mesmas páginas do portfólio passam a exibir os controles de estúdio. Não existe
  painel administrativo separado nem rota administrativa própria.

### Escopo da V1 do frontend

| História | Situação |
|----------|----------|
| US1 Visitante navega pelo portfólio público | **Dentro** |
| US2 Visitante assiste ao projeto, lê a apresentação técnica e ouve o áudio | **Dentro** |
| US3 Proprietário entra e sai do estúdio | **Dentro** |
| US4 Proprietário cria, edita, publica, despublica e exclui projetos | **Dentro** |
| US5 Proprietário envia e troca o vídeo do projeto | **Dentro** |
| US6 Proprietário gera, revisa e edita a apresentação técnica por IA e o áudio | **Dentro** |
| Narração sincronizada com o vídeo (trechos com tempo e destaque do trecho ativo) | **Fora da V1** (Constituição VI v2.0.0, backend US5) |
| Formulário de contato que envia mensagens | **Fora da V1** (backend D-08). A página Contato mostra só os canais |
| Edição pela interface de perfil, experiência, habilidades, certificações e currículo | **Fora da V1** (backend D-07). Esse conteúdo vem de arquivos de conteúdo do frontend |

### User Story 1 - Visitante navega pelo portfólio público (Priority: P1)

O visitante abre o site e percorre Início, Projetos, Experiência, Habilidades, Certificações, Sobre
e Contato, com a mesma aparência, ritmo e microinterações do protótipo, em qualquer tamanho de tela.
Os projetos publicados vêm do backend. O restante do conteúdo vem de arquivos de conteúdo do
frontend, nunca escrito dentro das telas.

**Why this priority**: é a razão de existir do portfólio e a primeira impressão de quem avalia o
profissional. Sozinha, já entrega um portfólio publicável.

**Independent Test**: sem login, com projetos publicados no backend e os arquivos de conteúdo
preenchidos, abrir cada página por URL direta e pela navegação, em 1440, 1024 e 375 px, e comparar
lado a lado com o protótipo.

**Acceptance Scenarios**:

1. **Given** o visitante abre o endereço raiz, **When** a página carrega, **Then** vê o Início do
   protótipo: ilustração do hero, "Anderson Martins", "Engenheiro de Dados", texto de apresentação,
   botões "Ver Projetos" e "Baixar Currículo", "Principais competências" e "Projetos em destaque" com
   os 3 primeiros projetos publicados na ordem entregue pelo backend.
2. **Given** existem menos de 3 projetos publicados, **When** o visitante abre o Início, **Then** a
   seção de destaques mostra só os existentes. Sem nenhum publicado, mostra um estado vazio derivado
   do protótipo, e o link "Ver todos" continua levando a Projetos.
3. **Given** o visitante está em Projetos, **When** escolhe a tecnologia "Airflow" nos filtros,
   **Then** o chip fica ativo e só aparecem os projetos com "Airflow" na stack. "Todos" volta a
   mostrar a lista completa. Os filtros listam só as tecnologias presentes nos projetos exibidos.
4. **Given** qualquer página, **When** o visitante usa a sidebar, **Then** o item da página atual
   fica destacado e marcado como página atual para tecnologias assistivas. A página de um projeto
   mantém "Projetos" ativo.
5. **Given** a tela tem 860 px ou menos, **When** o visitante abre o menu pela barra móvel, **Then**
   a sidebar aparece sobreposta. Ela fecha ao escolher um destino, ao tocar fora dela ou com `Escape`.
6. **Given** qualquer página pública, **When** o endereço é copiado e aberto em outra aba ou
   compartilhado, **Then** a mesma página abre diretamente, com título de aba próprio. A prévia do
   link mostra o cartão do portfólio (prévia por projeto fora da V1, PF-02).
7. **Given** o visitante clica em "Baixar Currículo", **Then** o arquivo de currículo começa a ser
   baixado e um toast confirma o início do download.
8. **Given** o visitante abre um endereço que não corresponde a nenhuma página, **Then** vê o estado
   "Não encontrado" no padrão do protótipo, com caminho de volta para o Início.
9. **Given** o visitante está sem login, **Then** nenhum controle de edição, envio, geração,
   publicação ou exclusão aparece em nenhuma página.

---

### User Story 2 - Visitante assiste ao projeto, lê a apresentação técnica e ouve o áudio (Priority: P1)

Na página de um projeto publicado, o visitante vê o vídeo de demonstração, as tecnologias, a
especificação técnica e o painel dourado "Narração IA" com a apresentação técnica escrita pela IA e
revisada pelo proprietário. Se houver áudio, pode ouvir a apresentação.

**Why this priority**: é o diferencial do portfólio ("Cada projeto tem um vídeo com narração
sugerida por IA").

**Independent Test**: sem login, abrir um projeto publicado com vídeo, apresentação e áudio, outro
sem áudio e um endereço de rascunho, conferindo cada estado.

**Acceptance Scenarios**:

1. **Given** um projeto publicado, **When** o visitante abre a página dele, **Then** vê o link de
   volta "Projetos", o cabeçalho com título, descrição e badge, o vídeo, o painel "Detalhes do
   projeto" com a stack, o painel "Narração IA" e o painel "Especificação técnica".
2. **Given** o vídeo do projeto, **When** o visitante aperta play, **Then** a reprodução começa sem
   esperar o download completo, e ele pode pausar, avançar para qualquer ponto, ajustar o volume e
   ver em tela cheia, também só pelo teclado. Antes do play, aparece a capa do vídeo e a duração.
3. **Given** a apresentação técnica existe, **Then** o painel "Narração IA" mostra a tag dourada, um
   resumo inicial e a opção de ler o texto completo. O Markdown aparece formatado (títulos, listas,
   ênfase, código, links) e nunca executa HTML.
4. **Given** o projeto tem áudio, **When** o visitante aciona "Ouvir voz", **Then** o áudio da
   apresentação toca com controles de pausar, retomar e avançar. Sem áudio, o botão não aparece.
5. **Given** a especificação técnica existe, **Then** ela aparece formatada a partir do Markdown, com
   as mesmas regras de segurança da apresentação. Sem especificação, a seção não aparece.
6. **Given** o endereço de um projeto inexistente ou em rascunho, **Then** o visitante vê "Não
   encontrado", sem mensagem técnica.
7. **Given** os cards da página Projetos, **Then** cada um mostra o badge de visitante (Narração
   pronta quando há apresentação, Publicado caso contrário), conforme o contrato §2.5.
8. **Given** um link dentro da apresentação ou da especificação, **When** o visitante clica, **Then**
   ele abre em nova aba, e só links `http`/`https` são clicáveis.

---

### User Story 3 - Proprietário entra e sai do estúdio (Priority: P1)

O proprietário clica em "Entrar", informa usuário e senha no diálogo do protótipo e passa a ver os
controles de estúdio nas próprias páginas. Pode sair a qualquer momento. A sessão dura até 120
minutos e não é renovada automaticamente.

**Why this priority**: todo o gerenciamento depende de saber, de forma confiável, se o proprietário
está autenticado.

**Independent Test**: entrar com credenciais válidas e inválidas, recarregar a página, abrir outra
aba, esperar a sessão expirar e sair, conferindo o que fica visível em cada estado.

**Acceptance Scenarios**:

1. **Given** um visitante, **When** clica em "Entrar" no canto superior, **Then** o diálogo "Entrar
   no estúdio" abre com foco no campo **Usuário**, e fecha com `Escape`, com o botão fechar ou com
   clique fora dele, devolvendo o foco ao botão "Entrar".
2. **Given** credenciais válidas, **When** envia o formulário, **Then** o botão mostra o spinner e
   fica desabilitado, o diálogo fecha, aparece o toast "Bem-vindo de volta, Anderson", o canto
   superior passa a mostrar "Novo projeto" e a pílula do usuário, e a sidebar mostra o bloco do
   proprietário com o botão "Sair".
3. **Given** usuário ou senha incorretos, **When** envia, **Then** o campo de senha mostra o estado
   de erro com "Usuário ou senha inválidos.", sem indicar qual dos dois está errado. Os campos vazios
   são apontados antes do envio.
4. **Given** o login foi bloqueado por excesso de tentativas, **Then** o diálogo informa que o
   acesso está temporariamente bloqueado e em quanto tempo pode tentar de novo, e o botão "Entrar"
   fica desabilitado até lá.
5. **Given** uma sessão aberta, **When** o proprietário recarrega a página ou navega, **Then**
   continua autenticado sem novo login, depois de o frontend confirmar com o backend que a sessão
   ainda vale. Enquanto essa confirmação não chega, nenhum controle de estúdio aparece.
6. **Given** uma sessão aberta, **When** clica em "Sair", **Then** a sessão é descartada, todos os
   controles de estúdio somem, aparece o toast "Sessão encerrada" e a página atual volta à visão
   pública (um rascunho aberto vira "Não encontrado").
7. **Given** faltam 5 minutos para a sessão expirar, **Then** o proprietário recebe um aviso
   discreto. **When** a sessão expira e ele tenta uma ação de estúdio, **Then** o diálogo de login
   abre, o que ele estava editando continua na tela e, depois de entrar de novo, ele pode repetir a
   ação.
8. **Given** a aba foi fechada, **When** o site é aberto de novo, **Then** o proprietário precisa
   entrar outra vez (backend P-05: sessão só da aba).

---

### User Story 4 - Proprietário cria, edita, publica, despublica e exclui projetos (Priority: P2)

Logado, o proprietário cria um projeto pelo botão "Novo projeto" (canto superior ou card tracejado
em Projetos), é levado à página dele e edita ícone, título, descrição, tecnologias, direcionamento
técnico para a IA no próprio painel "Detalhes do projeto", e a especificação técnica no painel
"Especificação técnica" da mesma página. Quando tudo está
pronto, publica. Também pode despublicar e excluir.

**Why this priority**: sem gerenciamento pela interface, o conteúdo só muda por fora do sistema.
Depende da US3.

**Independent Test**: logado, criar um projeto, editar cada campo, tentar publicar incompleto,
completar, publicar, despublicar e excluir, conferindo badges, mensagens e o que o visitante vê.

**Acceptance Scenarios**:

1. **Given** sessão aberta, **When** clica em "Novo projeto", **Then** abre o diálogo "Novo
   projeto" (derivado do diálogo de login) com título (obrigatório, 3–80), descrição, ícone e
   tecnologias. **When** confirma, **Then** o rascunho é criado, o proprietário vai para a página
   dele e vê o toast "Projeto criado — envie o vídeo", o badge **Rascunho** e o estado vazio de envio
   de vídeo. Cancelar o diálogo não cria nada.
2. **Given** sessão aberta, **When** abre Projetos, **Then** vê os rascunhos e os publicados, cada
   card com até 2 badges derivados pela regra do proprietário (contrato §2.5), e, ao final da grade,
   o card tracejado "Novo projeto". O Início continua mostrando só projetos publicados.
3. **Given** a página de um projeto, **When** o proprietário edita os campos e salva, **Then** as
   alterações são gravadas, um toast confirma e o cabeçalho reflete o novo título, descrição e
   ícone. Os limites são indicados enquanto digita: título 3–80, descrição até 280, até 8
   tecnologias de 1–40 caracteres sem repetição, direcionamento até 5.000 e especificação técnica até
   50.000 caracteres.
4. **Given** o ícone, **When** o proprietário escolhe outro, **Then** a escolha é feita numa lista
   fechada com os 10 ícones aceitos pelo backend, desenhados no estilo do protótipo.
5. **Given** alterações não salvas, **When** tenta sair da página, **Then** é avisado e pode ficar
   ou descartar.
6. **Given** um rascunho incompleto, **When** clica em "Publicar", **Then** a publicação é recusada
   e aparece a lista do que falta (título, descrição, tecnologias, vídeo pronto, apresentação
   técnica ou processamento em andamento), com cada item levando ao campo ou painel correspondente.
7. **Given** um rascunho completo, **When** publica, **Then** o badge muda para **Publicado**, o
   projeto aparece para visitantes e um toast confirma. Se a apresentação ainda tiver "Pontos a
   confirmar" preenchidos, um aviso informa isso sem impedir a publicação.
8. **Given** um projeto publicado, **When** clica em "Despublicar" e confirma, **Then** ele volta a
   **Rascunho** e deixa de aparecer para visitantes.
9. **Given** um projeto, **When** clica em "Excluir", **Then** um diálogo de confirmação explica que
   a ação é irreversível e apaga o vídeo, a apresentação e o áudio. Ao confirmar, o proprietário
   volta para Projetos com um toast. Ao cancelar, nada muda.
10. **Given** um envio ou geração em andamento, **Then** publicar e excluir ficam indisponíveis,
    com a explicação do motivo.

---

### User Story 5 - Proprietário envia e troca o vídeo do projeto (Priority: P2)

Na página do projeto, o proprietário arrasta ou escolhe um MP4 no estado vazio do protótipo,
acompanha a barra de progresso e, ao final, vê o vídeo pronto com nome, tamanho e duração. Pode
trocar o vídeo depois e repetir um envio que falhou.

**Why this priority**: o vídeo é o centro de cada projeto e pré-requisito da narração.

**Independent Test**: logado, enviar um MP4 válido, um arquivo de outro formato, um maior que 500 MB,
um maior que 10 minutos, um com codec diferente de H.264, cancelar um envio no meio e repetir um
envio que falhou.

**Acceptance Scenarios**:

1. **Given** um projeto sem vídeo, **Then** aparece o estado vazio "Envie o vídeo do projeto", com
   o texto atualizado para os limites reais (MP4 H.264, até 500 MB e até 10 minutos), a área de
   arrastar e soltar e o botão "Escolher arquivo".
2. **Given** um MP4 válido, **When** o proprietário o solta na área ou o escolhe, **Then** o painel
   mostra o nome do arquivo, o tamanho, a porcentagem enviada em Geist Mono, a barra de progresso
   acessível e o badge "Enviando". O cabeçalho mostra o badge **Processando**.
3. **Given** um arquivo que não é MP4, maior que 500 MB ou com mais de 10 minutos, **When** é
   escolhido, **Then** o frontend recusa antes de enviar, explica o motivo e mantém o estado
   anterior.
4. **Given** o backend recusa o arquivo (formato, tamanho, duração, codec ou arquivo corrompido),
   **Then** o proprietário vê o motivo em linguagem clara e o botão para tentar outro arquivo. Sem
   vídeo anterior, o badge vira **Falha no upload**. Com vídeo anterior, o vídeo anterior continua.
5. **Given** o envio termina, **Then** o painel mostra o player do vídeo com nome, tamanho e
   duração, o badge vira **Vídeo pronto** e aparecem "Narrar projeto com IA" e "Trocar vídeo".
6. **Given** um envio em andamento, **When** o proprietário clica em "Cancelar envio" e confirma,
   **Then** o envio é interrompido e o painel volta ao estado anterior. **When** tenta sair da
   página ou fechar a aba, **Then** é avisado de que o envio será perdido.
7. **Given** um projeto com vídeo e apresentação, **When** troca o vídeo, **Then** é avisado de que
   a apresentação atual será mantida e poderá ser regerada depois.
8. **Given** um projeto publicado, **When** troca o vídeo, **Then** é avisado de que o novo vídeo
   passa a valer para visitantes assim que o envio terminar.

---

### User Story 6 - Proprietário gera, revisa e edita a apresentação técnica por IA e o áudio (Priority: P2)

Num projeto com vídeo pronto, o proprietário escreve o direcionamento técnico, aperta
"Narrar projeto com IA" e acompanha a onda dourada de processamento. Quando termina, lê a
apresentação técnica em Markdown, edita, salva ou regera. Se quiser, gera o áudio e o ouve.

**Why this priority**: é a funcionalidade inovadora do portfólio, mas depende das US4 e US5.

**Independent Test**: logado, com vídeo pronto, gerar a apresentação, sair e voltar durante o
processamento, simular falha e timeout, regerar com confirmação, editar e salvar, gerar o áudio e
editar o texto depois do áudio.

**Acceptance Scenarios**:

1. **Given** um projeto com narração nunca gerada e vídeo pronto, **Then** o painel "Narração IA"
   mostra a tag dourada, a explicação de que a IA assiste ao vídeo e escreve uma apresentação
   técnica, o quadro **somente leitura** "Prompt do sistema" e o botão de ação primária
   "Narrar projeto com IA", com o ícone de raio. Sem vídeo pronto, o botão fica indisponível com a explicação "Envie o vídeo
   primeiro".
2. **Given** o painel "Detalhes do projeto", **Then** o campo editável é "Direcionamento técnico para
   a IA", com a dica de que ele orienta a IA sem substituir o prompt do sistema, que é definido pela
   equipe.
3. **Given** o proprietário aperta "Narrar projeto com IA", **Then** o painel mostra a onda dourada, a
   mensagem de progresso anunciada a tecnologias assistivas e os skeletons do protótipo. O
   cabeçalho e o card mostram **Gerando**. O estado se mantém ao sair e voltar à página e se atualiza
   sozinho até terminar.
4. **Given** a geração termina, **Then** o badge vira **Narração pronta** e o painel mostra a
   apresentação formatada, com as ações "Editar", "Regerar" e "Ouvir voz".
5. **Given** já existe uma apresentação, **When** aperta "Regerar", **Then** um diálogo pede
   confirmação, avisando que o texto atual, inclusive edições, será substituído quando a nova geração
   terminar. Sem confirmação, nada muda.
6. **Given** a geração falha (serviço indisponível, tempo máximo de 20 minutos, processo
   interrompido, resultado inválido ou vídeo ilegível), **Then** o badge vira **Falha na narração**,
   o painel explica o motivo em linguagem clara, mostra "Tentar de novo" e mantém visível o texto
   anterior, se houver.
7. **Given** o proprietário clica em "Editar", **Then** a apresentação vira um editor de Markdown com
   contador de até 12.000 caracteres e alternância entre editar e pré-visualizar. "Salvar" grava a
   versão editada, que é a que os visitantes verão. "Cancelar" descarta as alterações com
   confirmação se houver mudanças.
8. **Given** um projeto publicado, **When** tenta regerar a apresentação, **Then** o frontend
   explica que é preciso despublicar antes e oferece a ação "Despublicar".
9. **Given** uma apresentação salva, **When** aperta "Gerar áudio", **Then** o painel mostra o
   processamento do áudio e, ao terminar, um player para ouvir a voz. **When** o texto é editado
   depois, **Then** o painel avisa que o áudio está desatualizado, que ele não aparece para
   visitantes e oferece "Gerar áudio novamente".
10. **Given** o limite diário de gerações foi atingido ou o serviço de voz está indisponível,
    **Then** a mensagem informa isso e quando tentar de novo, sem alterar o que já existe.
11. **Given** o proprietário vê a apresentação, **Then** ela é sempre identificada como gerada por
    IA pela tag dourada "Narração IA", mesmo depois de editada.

---

### Edge Cases

- **Sessão expira durante um envio ou geração**: o processamento iniciado continua no backend. A
  próxima ação de estúdio abre o login, e depois de entrar o proprietário vê o estado atualizado.
- **Sessão inválida ao abrir um projeto**: o frontend descarta a sessão, mostra a versão pública da
  página (ou "Não encontrado", se for rascunho) e avisa que a sessão terminou.
- **Duas abas do proprietário**: se uma aba tenta enviar ou gerar enquanto outra já faz isso, a
  recusa do backend é explicada ("já existe um processamento em andamento") e a tela passa a mostrar
  o estado atual.
- **Envio feito em outra aba ou interrompido por recarga**: a página mostra **Processando** sem
  barra de progresso ("envio em andamento em outra sessão") e se atualiza até o estado final.
- **Links de mídia de rascunho expiram** (valem 120 minutos): ao falhar a carga de vídeo, capa ou
  áudio, o frontend obtém links novos do projeto uma vez antes de mostrar erro.
- **Conexão cai durante o envio**: o envio termina com erro claro e a opção de tentar de novo do
  início (não há retomada na V1).
- **Filtro ativo sem projetos correspondentes** (por exemplo, depois de despublicar ou excluir): o
  filtro volta para "Todos".
- **Dados antigos fora dos limites** (título com mais de 80 caracteres): o valor aparece inteiro,
  sem corte, com a indicação do limite, e o salvamento e a publicação apontam o campo a corrigir.
- **Apresentação com HTML ou links não `http(s)`**: o HTML aparece como texto e o link não é
  clicável.
- **Backend indisponível**: as páginas de conteúdo estático continuam funcionando; as áreas de
  projetos mostram um estado de erro do padrão do protótipo com "Tentar de novo".
- **Erro inesperado**: a mensagem é amigável e mostra, em Geist Mono, o código de referência da
  requisição devolvido pelo backend, para facilitar o diagnóstico.
- **Vídeo publicado trocado enquanto o visitante assiste**: a reprodução em curso não é
  interrompida; a nova versão aparece no próximo carregamento.
- **Projeto sem tecnologias, descrição ou vídeo (rascunho)**: o card e a página mostram o espaço
  vazio sem quebrar o layout.
- **Arquivo arrastado que não é vídeo, ou vários arquivos**: só o primeiro é considerado e é
  validado como qualquer outro.
- **Movimento reduzido**: a onda, os skeletons, o spinner e as entradas `fade`/`reveal` ficam
  estáticos, e o estado continua compreensível pelo texto.

## Requirements *(mandatory)*

### Responsabilidades do frontend

- Reproduzir fielmente o protótipo Nocturne (layout, tokens, tipografia, componentes, estados e
  microinterações) e derivar dele tudo o que ele não cobre (Princípio I).
- Navegação por páginas com URL própria e compartilhável, incluindo uma por projeto
  (identificada pelo UUID, backend D-10).
- Exibir o conteúdo estático (perfil, competências, experiência, habilidades, certificações, sobre,
  canais de contato, links sociais e currículo) a partir de arquivos de conteúdo estruturados
  (backend D-07, Princípio VI).
- Consumir o contrato REST do backend para projetos, autenticação, mídia, narração e áudio.
- Guardar a sessão do proprietário só enquanto a aba estiver aberta e enviá-la nas ações de estúdio
  (backend P-05). Nunca guardar segredos.
- Mostrar ou esconder os controles de estúdio conforme a sessão. Esconder é só experiência de uso:
  a autorização é sempre do backend.
- Derivar os badges a partir dos estados recebidos, com uma regra única (contrato §2.5).
- Validar formulários e arquivos antes do envio, para conforto do usuário. A validação que vale é a
  do backend.
- Renderizar com segurança o Markdown da apresentação e da especificação técnica (HTML desabilitado,
  links só `http(s)`).
- Mostrar progresso de envio, acompanhar processamentos em andamento e apresentar erros acionáveis.

O frontend **MUST NOT** decidir permissões, gerar ou alterar a narração por conta própria, guardar
conteúdo de projetos fora do backend, ter credenciais de serviços ou exibir dados que o contrato
classifica como internos a quem não é o proprietário.

### Desvios intencionais do protótipo

O Princípio I exige que todo desvio seja registrado e aprovado. Estes desvios decorrem de decisões
já aprovadas no backend ou da constituição (v2.0.0 em diante):

| # | Protótipo | Frontend V1 | Origem |
|---|-----------|-------------|--------|
| DV-01 | Login com campo "E-mail" e erro "E-mail ou senha não conferem." | Campo **Usuário** e erro "Usuário ou senha inválidos." | Backend D-01 |
| DV-02 | Estado vazio de envio: "MP4 ou MOV até 2 GB. Ele fica salvo no banco e é remontado…" | "MP4 (H.264) até 500 MB e 10 minutos", sem mencionar banco | Constituição VII, backend D-05 |
| DV-03 | Narração em trechos com tempo (`00:00 → 00:14`), destaque rotativo e badge "Sincronizada" | Apresentação técnica em Markdown num painel expansível, sem trechos nem destaque | Constituição VI v2.0.0, backend D-04 |
| DV-04 | Botão "Aplicar ao vídeo" | Removido. No lugar: "Editar", "Salvar" e o fluxo de publicação | Constituição VI v2.0.0 |
| DV-05 | "Ouvir voz" mostra "Prévia de voz em breve" | Gera e reproduz o áudio real da apresentação | Backend FR-034 |
| DV-06 | Campo editável "Prompt de narração" para o usuário logado | Prompt do sistema **somente leitura**. O campo editável vira "Direcionamento técnico para a IA" | Constituição VII, backend D-11 |
| DV-07 | Regra de badge local (vídeo pronto = "Publicado") | Regra do contrato §2.5: badge de publicação + até um badge de processamento | Constituição VI |
| DV-08 | Formulário de contato que só mostra um toast | Página Contato só com os canais (LinkedIn, GitHub, e-mail) | Backend D-08, Constituição VII |
| DV-09 | Moldura ilustrativa (grade e barras) com play falso | Player real com a capa do vídeo, mantendo a moldura, o nome e a duração nos mesmos lugares | Princípio I (dados simulados não vão para produção) |
| DV-10 | Visitante vê "Entre para editar o projeto…" em "Detalhes do projeto" | Visitante vê a stack em "Detalhes do projeto" e a especificação técnica no painel próprio, sem convite para login | Caráter profissional da página pública |
| DV-11 | Sem controles de editar campos, trocar vídeo, cancelar envio, publicar, despublicar, excluir, gerar áudio | Controles derivados dos componentes existentes (botões, field, chips, dialog, toast, badge) | Princípio I (estados não cobertos são derivados) |
| DV-12 | "Novo projeto N" criado na hora, com dados de exemplo ("Descreva o projeto aqui.", stack "Python") | Diálogo "Novo projeto" com os dados iniciais; o rascunho nasce só com o que o proprietário informou | Backend FR-019, briefing do plano §8 e §15 |
| DV-14 | Botões "Gerar narração" e "Carregar e narrar" | Uma única ação "Narrar projeto com IA", com o ícone de raio dourado; "Regerar" continua para nova geração | Briefing do plano §10 |
| DV-13 | Textos de exemplo ("Empresa atual", "Exemplos — substitua pelas suas.", "linkedin.com/in/…") | Conteúdo real dos arquivos de conteúdo | Constituição I e IV |

### Functional Requirements

**Estrutura, navegação e identidade visual**

- **FR-001**: O frontend MUST reproduzir as páginas do protótipo (Início, Projetos, detalhe de
  Projeto, Experiência, Habilidades, Certificações, Sobre e Contato), a sidebar, a barra móvel, o
  canto superior (Entrar ou Novo projeto + pílula do usuário), o diálogo de login e os toasts, com os
  tokens, a tipografia Lexend/Geist Mono, os raios, as sombras e as transições do protótipo.
- **FR-002**: Cada página e cada projeto MUST ter um endereço próprio, estável, compartilhável e
  aberto diretamente, com título de aba e descrição próprios. O documento inicial MUST trazer título,
  descrição e imagem de prévia do portfólio para robôs que não executam JavaScript. A prévia de link
  por projeto fica fora da V1 (PF-02, Constituição v2.1.0).
- **FR-003**: A sidebar MUST destacar a página atual e marcá-la como atual para tecnologias
  assistivas. Em telas de até 860 px, MUST virar menu sobreposto aberto pela barra móvel, fechando
  ao navegar, ao tocar fora e com `Escape`.
- **FR-004**: Ao trocar de página, o frontend MUST levar a rolagem ao topo, mover o foco para o
  início do conteúdo principal e aplicar a entrada `reveal` do protótipo.
- **FR-005**: Endereços desconhecidos e projetos inexistentes ou indisponíveis MUST mostrar o estado
  "Não encontrado" no padrão do cabeçalho de página, com caminho de volta.
- **FR-006**: Elementos decorativos (ilustração do hero, grade da moldura, brilhos) MUST ser
  ignorados por tecnologias assistivas e MUST NOT ser embutidos como dados inline na página.

**Conteúdo estático**

- **FR-007**: Perfil (nome, cargo, apresentação, idade, cidade, foto), competências, experiência,
  grupos de habilidades, certificações (nome, emissor, ano, link da credencial), resumo do Sobre,
  links sociais, canais de contato e arquivo de currículo MUST vir de arquivos de conteúdo
  estruturados, nunca escritos nos componentes.
- **FR-008**: A timeline de Experiência MUST destacar a posição atual. Certificações MUST abrir o
  link da credencial em nova aba quando existir e omitir "Ver credencial" quando não existir.
- **FR-009**: "Baixar Currículo" MUST baixar o arquivo de currículo e confirmar com toast. Sem
  arquivo de currículo no conteúdo, o botão MUST NOT aparecer.
- **FR-010**: A página Contato MUST mostrar o cabeçalho do protótipo e os canais (LinkedIn, GitHub,
  e-mail) a partir do conteúdo, sem formulário de envio na V1 (DV-08).

**Projetos públicos**

- **FR-011**: O Início MUST mostrar os 3 primeiros projetos publicados na ordem do backend em cards
  sem badge; Projetos MUST mostrar todos os publicados com o badge de visitante.
- **FR-012**: Os filtros de Projetos MUST ser "Todos" mais as tecnologias distintas dos projetos
  exibidos (no máximo 10 chips, incluindo "Todos", como no protótipo), com um único filtro ativo por vez. Um filtro que
  deixa de ter projetos MUST voltar para "Todos".
- **FR-013**: O card de projeto MUST mostrar ícone, título, descrição, chips da stack e, conforme o
  contexto, os badges, e MUST levar à página do projeto pelo card inteiro.
- **FR-014**: A página do projeto MUST mostrar, para o visitante: voltar a Projetos, cabeçalho com
  título, descrição e badge, player de vídeo, "Detalhes do projeto" (stack), o painel "Narração IA" quando houver
  apresentação e o painel "Especificação técnica" quando houver especificação.
- **FR-015**: Enquanto os projetos carregam, o frontend MUST mostrar skeletons com as dimensões
  finais dos cards e da página, sem deslocar o layout. Falha de carga MUST mostrar mensagem e
  "Tentar de novo".

**Reprodução de mídia**

- **FR-016**: O player de vídeo MUST começar a tocar sem baixar o arquivo inteiro, permitir avançar
  para qualquer ponto, pausar, ajustar volume e tela cheia, ser operável por teclado, mostrar a capa
  antes do play e a duração em Geist Mono, e MUST NOT bloquear a renderização da página.
- **FR-017**: "Ouvir voz" MUST aparecer só quando houver áudio disponível e tocar o áudio da
  apresentação com controles acessíveis de tocar, pausar e avançar. Só um entre vídeo e áudio toca
  por vez: iniciar um pausa o outro.
- **FR-018**: Ao falhar a carga de uma mídia de rascunho por link expirado, o frontend MUST obter o
  projeto de novo uma vez para renovar os links antes de mostrar erro.

**Apresentação técnica e especificação técnica**

- **FR-019**: O painel "Narração IA" MUST exibir a tag dourada "Narração IA", um resumo inicial
  (a primeira seção da apresentação) e a ação de expandir para o texto completo e recolher de novo,
  com o estado de expansão anunciado a tecnologias assistivas.
- **FR-020**: A apresentação e a especificação técnica MUST ser renderizadas a partir de Markdown com
  HTML desabilitado, links só `http(s)` abertos em nova aba sem expor a página de origem, e
  tipografia da escala do protótipo (títulos de seção, `body-lg`, `mono` para código).
- **FR-021**: O dourado (`--spark`) MUST ser usado só em elementos de IA (tag, onda, ações de
  geração e estados da narração e do áudio).
- **FR-022**: A seção "Pontos a confirmar" da apresentação MUST ser ocultada na visão do visitante e
  exibida só ao proprietário, sem alterar o texto salvo no backend. A pré-visualização do editor MUST
  indicar que essa seção não aparece para visitantes.

**Autenticação e sessão**

- **FR-023**: "Entrar" MUST abrir o diálogo do protótipo com os campos Usuário e Senha, foco no
  primeiro campo, foco preso no diálogo enquanto aberto e retorno do foco ao fechar.
- **FR-024**: O envio do login MUST mostrar o spinner, impedir envio duplo, mostrar "Usuário ou senha
  inválidos." em qualquer falha de credencial e, em bloqueio por tentativas, o tempo de espera
  informado pelo backend, desabilitando o botão até lá.
- **FR-025**: A sessão MUST durar só enquanto a aba estiver aberta e até a validade informada pelo
  backend (120 minutos), sem renovação automática. Ao abrir ou recarregar, o frontend MUST confirmar
  a sessão com o backend antes de mostrar qualquer controle de estúdio.
- **FR-026**: O frontend MUST avisar o proprietário 5 minutos antes de a sessão expirar. Quando uma
  ação de estúdio for recusada por sessão inválida, MUST descartar a sessão, abrir o login e preservar
  o conteúdo em edição para que a ação possa ser repetida após entrar.
- **FR-027**: "Sair" MUST descartar a sessão, remover os controles de estúdio, mostrar "Sessão
  encerrada" e recarregar a página atual na visão pública.
- **FR-028**: O nome exibido ("Anderson", "Anderson M.", "Bem-vindo de volta, Anderson") e a foto do
  proprietário MUST vir do conteúdo de perfil, já que há um único proprietário.

**Estúdio integrado (proprietário autenticado)**

- **FR-029**: Logado, o proprietário MUST ver "Novo projeto" no canto superior e o card tracejado em
  Projetos. A criação MUST abrir o diálogo "Novo projeto" com título, descrição, ícone e tecnologias, criar o
  rascunho só ao confirmar (bastando um título válido) e levar à página dele.
- **FR-030**: Em Projetos, o proprietário MUST ver rascunhos e publicados juntos, com os rascunhos
  primeiro (alteração mais recente primeiro) e depois os publicados na ordem do backend, e o filtro
  MUST valer para ambos.
- **FR-031**: Os badges do proprietário MUST seguir o contrato §2.5: sempre um badge de publicação
  (Rascunho ou Publicado) e, no máximo, um badge de processamento pela precedência Processando,
  Gerando, Falha no upload, Falha na narração, Narração pronta, Vídeo pronto. Uma única regra MUST
  ser usada em cards, cabeçalho e painéis.
- **FR-032**: Na página do projeto, o painel "Detalhes do projeto" MUST oferecer ao proprietário a
  edição de ícone (lista fechada de 10), título, descrição, tecnologias (chips adicionáveis e
  removíveis) e direcionamento técnico para a IA, e o painel "Especificação técnica" MUST oferecer
  a edição da especificação (Markdown com pré-visualização), ambos com contadores e mensagens de limite no padrão `hint`/`is-err` do protótipo.
- **FR-033**: O salvamento MUST ser explícito ("Salvar alterações"), enviar só os campos alterados,
  mostrar o estado de carregamento no botão, confirmar com toast e apontar, por campo, os erros
  devolvidos pelo backend. Sair com alterações não salvas MUST pedir confirmação.
- **FR-034**: "Publicar" MUST mostrar, quando recusado, a lista de pendências devolvida pelo backend
  em linguagem clara, cada uma levando ao campo ou painel correspondente; e, quando aceito com aviso
  de "Pontos a confirmar", MUST informar o aviso.
- **FR-035**: "Despublicar" e "Excluir" MUST pedir confirmação em diálogo derivado do diálogo de
  login. A exclusão MUST deixar claro que é irreversível e que remove vídeo, apresentação e áudio.
- **FR-036**: Ações indisponíveis no estado atual (publicar ou excluir durante processamento, gerar
  sem vídeo pronto, regerar em projeto publicado, editar a apresentação durante a geração) MUST
  aparecer desabilitadas ou substituídas, com o motivo visível e acessível.

**Envio de vídeo**

- **FR-037**: O estado vazio de envio MUST aceitar arrastar e soltar e escolha de arquivo, com os
  limites reais (DV-02).
- **FR-038**: Antes de enviar, o frontend MUST recusar arquivos que não sejam MP4, maiores que
  500 MB ou com mais de 600 segundos, explicando o motivo. O codec e a integridade são verificados
  pelo backend.
- **FR-039**: Durante o envio, o frontend MUST mostrar nome, tamanho, porcentagem e barra de
  progresso acessível, o badge "Enviando" no painel e **Processando** no cabeçalho, e oferecer
  "Cancelar envio" com confirmação.
- **FR-040**: O frontend MUST avisar antes de fechar a aba, recarregar ou sair da página durante um
  envio.
- **FR-041**: As recusas do backend (formato, tamanho, duração, codec, arquivo ilegível, envio ou
  processamento já em andamento) MUST virar mensagens claras com a ação seguinte (escolher outro
  arquivo, esperar, tentar de novo).
- **FR-042**: Com vídeo pronto, o painel MUST mostrar o player, nome, tamanho e duração, e as ações
  "Narrar projeto com IA" e "Trocar vídeo". Trocar MUST avisar que a apresentação atual é mantida e, em
  projeto publicado, que o novo vídeo vale para visitantes ao terminar.

**Narração por IA e áudio**

- **FR-043**: Com narração nunca gerada, o painel MUST mostrar a explicação, o quadro "Prompt do
  sistema" somente leitura e "Narrar projeto com IA". O quadro MUST mostrar a versão do prompt informada
  pelo backend (em Geist Mono) e a indicação "Definido pela equipe", sem exibir nem permitir editar o
  texto do prompt, já que o contrato não o expõe.
- **FR-044**: Ao iniciar a geração, o painel MUST mostrar a onda dourada, a mensagem de progresso em
  região anunciada e os skeletons, e o frontend MUST acompanhar o estado a cada 3 segundos enquanto
  houver geração de texto ou áudio em andamento, parando ao sair da página e retomando ao voltar.
- **FR-045**: Regerar uma apresentação existente MUST exigir confirmação explícita. Em projeto
  publicado, regerar MUST ser bloqueado com a explicação e a oferta de despublicar.
- **FR-046**: Falhas de geração MUST mostrar o motivo em linguagem clara para cada caso conhecido
  (tempo máximo, interrupção, IA indisponível, resultado inválido, vídeo ilegível, falha de voz,
  limite diário) e "Tentar de novo", mantendo o texto anterior visível.
- **FR-047**: A edição da apresentação MUST oferecer editor de Markdown com contador de 12.000
  caracteres, pré-visualização com a mesma renderização pública, "Salvar" e "Cancelar". Editar com
  áudio existente MUST avisar que o áudio ficará desatualizado.
- **FR-048**: O painel MUST mostrar o estado do áudio: sem áudio ("Gerar áudio"), gerando, pronto
  (player), desatualizado (aviso de que não aparece para visitantes + "Gerar áudio novamente") e com
  falha (motivo + "Tentar de novo").
- **FR-049**: Ao proprietário, o painel MUST mostrar a data da última geração em Geist Mono.

**Feedback e erros**

- **FR-050**: Toasts MUST seguir o protótipo (pílula inferior central, ícone, cerca de 2,6 s,
  anunciados a tecnologias assistivas), com variante de erro usando o token de perigo. Um toast novo
  substitui o anterior. A única exceção à duração é o toast de aviso **com ação** (por exemplo, o
  aviso de expiração da sessão com "Entrar de novo"), que fica até ser dispensado ou a ação ser usada.
- **FR-051**: Mensagens de erro MUST usar o texto em pt-BR devolvido pelo backend quando houver,
  nunca detalhes técnicos. Em erro inesperado, MUST mostrar o código de referência da requisição.
- **FR-052**: Respostas de recusa por processamento concorrente MUST atualizar a tela para o estado
  real do projeto.

### Mapa de estados do contrato → comportamento da interface

| Situação no contrato | Comportamento |
|----------------------|---------------|
| `upload_status = empty` | Estado vazio de envio |
| `upload_status = uploading` | Barra de progresso (na aba que envia) ou "envio em andamento" (demais) |
| `upload_status = ready` | Player + "Narrar projeto com IA" + "Trocar vídeo" |
| `upload_status = failed` | Estado vazio com o motivo da falha e "Escolher outro arquivo" |
| `narration_status = pending` | Explicação, prompt somente leitura e "Narrar projeto com IA" |
| `narration_status = processing` | Onda dourada, mensagem e skeletons; acompanhamento a cada 3 s |
| `narration_status = completed` | Apresentação formatada + Editar, Regerar, áudio |
| `narration_status = failed` | Motivo, "Tentar de novo" e texto anterior, se houver |
| `audio_status = none / processing / completed / outdated / failed` | Conforme FR-048 |
| Sessão inválida em qualquer ação | FR-026 |
| Projeto inexistente ou rascunho sem sessão | "Não encontrado" |

### Requisitos não funcionais

- **NFR-001 (Fidelidade)**: cada tela passa no portão visual da constituição (1440, 1024 e 375 px,
  todos os estados), sem divergência fora da tabela de desvios.
- **NFR-002 (Tokens e componentes)**: nenhuma cor, fonte, raio ou sombra fora dos tokens; cada
  padrão visual existe como um único componente reutilizável, com variantes novas acrescentadas a
  ele (Princípio II).
- **NFR-003 (Movimento)**: transições de estado de 150–200 ms, entradas até 500 ms, animações em loop
  só em indicadores de processamento, e tudo desativado com movimento reduzido (Princípio III).
- **NFR-004 (Acessibilidade)**: WCAG 2.2 AA, navegação completa por teclado, foco visível com o token
  de foco, landmarks, rótulos em botões só com ícone, diálogos modais com foco preso e `Escape`,
  progresso e toasts anunciados, sem violações sérias ou críticas na verificação automatizada
  (Princípio IV).
- **NFR-005 (Responsividade)**: layout correto nos breakpoints do protótipo (≤1200, ≤1024, ≤860 px) e
  em 320 px sem rolagem horizontal, inclusive editores, player e diálogos.
- **NFR-006 (Performance)**: páginas públicas com LCP ≤ 2,5 s, CLS ≤ 0,1 e INP ≤ 200 ms em mobile 4G
  simulado, e notas de Performance e Accessibility ≥ 90; fontes sem bloquear o texto; imagens com
  dimensões declaradas e formatos modernos; mídia sob demanda (Princípio V).
- **NFR-007 (Indexação)**: páginas públicas com URL própria, título e descrição por rota, sitemap
  das rotas fixas e prévia de link do portfólio sem depender de login. A interface é renderizada só
  no navegador (PF-02); a renderização no servidor é opcional pela Constituição v2.1.0.
- **NFR-008 (Segurança)**: nenhum segredo no cliente; sessão só da aba; conteúdo Markdown nunca
  executado como HTML; política restritiva de conteúdo da página (backend P-05); dados internos do
  projeto nunca exibidos fora do modo proprietário.
- **NFR-009 (Idioma)**: interface em pt-BR, textos revisados, sem placeholders ou dados de exemplo
  em produção.
- **NFR-010 (Resiliência)**: falha do backend ou do serviço de IA nunca derruba as páginas de
  conteúdo estático; cada área dependente mostra seu próprio estado de erro.
- **NFR-011 (Testabilidade)**: regras de badge, autorização visual, validação de arquivo e de
  formulários com testes automatizados, e fluxos ponta a ponta para navegar, abrir projeto, login,
  envio, gerar narração e publicar (portão funcional).

### Key Entities

- **Projeto (visão pública)**: ícone, título, descrição, stack, especificação técnica, duração, links
  de vídeo e capa, apresentação técnica (texto e link de áudio, opcionais) e data de publicação.
- **Projeto (visão do proprietário)**: a visão pública mais estado de publicação, estado de envio,
  dados do arquivo de vídeo (nome e tamanho), direcionamento técnico, estados e erros da narração e
  do áudio, datas de criação, atualização e geração.
- **Sessão**: credencial temporária do proprietário, validade e nome exibido; vive só na aba.
- **Badge**: valor derivado dos estados do projeto pela regra única; nunca recebido nem guardado.
- **Conteúdo estático**: perfil, competências, experiências, grupos de habilidades, certificações,
  resumo, links sociais, canais de contato e currículo, em arquivos de conteúdo do frontend.
- **Ícone de projeto**: um de 10 valores fixos (`layers`, `network`, `bar`, `database`, `cloud`,
  `code`, `parking`, `book`, `rocket`, `film`), desenhado no estilo de ícones do protótipo.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Em 95% das visitas em mobile 4G, o conteúdo principal de qualquer página pública
  aparece em até 2,5 s, sem deslocamento perceptível do layout.
- **SC-002**: Um visitante chega da página inicial ao play do vídeo de um projeto em até 3 cliques.
- **SC-003**: O vídeo começa a tocar em menos de 3 s após o play em 95% das reproduções.
- **SC-004**: 100% das telas e estados passam na comparação lado a lado com o protótipo nas 3
  larguras, sem divergência fora da tabela de desvios.
- **SC-005**: 0 violações sérias ou críticas de acessibilidade nas páginas públicas e no estúdio, e
  100% dos fluxos críticos concluídos só com teclado.
- **SC-006**: Em teste com o proprietário, criar um projeto, preencher os dados, enviar um vídeo de
  200 MB numa conexão de 10 Mbps e iniciar a geração leva até 8 minutos, sem consultar instruções.
- **SC-007**: 100% das recusas do backend previstas no contrato aparecem como mensagem em pt-BR com
  uma ação seguinte clara, sem texto técnico.
- **SC-008**: Nenhum controle de estúdio aparece em 100% das páginas sem sessão, e nenhum dado
  interno do projeto aparece na visão pública.
- **SC-009**: Nenhuma apresentação publicada mostra HTML executado ou link não `http(s)` clicável.
- **SC-010**: Com o backend indisponível, 100% das páginas de conteúdo estático continuam navegáveis.
- **SC-011**: Nenhuma página tem rolagem horizontal em 320 px.

## Assumptions

- O backend da feature `001-portfolio-backend` está implementado conforme o contrato REST, e o
  frontend o consome sem alterações.
- Há um único proprietário; o nome e a foto exibidos vêm do conteúdo de perfil.
- O conteúdo real (perfil, experiência, habilidades, certificações, links, currículo e foto) é
  fornecido pelo proprietário antes da publicação. Sem ele, a V1 não vai para produção (DV-13).
- Os limites de envio (MP4, 500 MB, 600 s) do frontend acompanham os valores iniciais do backend. Se
  o backend mudar os limites por configuração, o frontend deve ser atualizado; a validação que vale é
  sempre a do backend.
- A ordem dos projetos publicados é a do backend (publicação mais recente primeiro). Se a decisão
  D-14 mudar para ordem manual, o frontend só reflete a nova ordem.
- Para mostrar os badges do proprietário em projetos publicados, o frontend usa a leitura autenticada
  do projeto já prevista no contrato, aceitável para o volume esperado (até 50 projetos).
- A apresentação técnica serve como alternativa textual ao vídeo para acessibilidade; legendas do
  vídeo ficam fora da V1.
- O aviso de expiração da sessão aparece 5 minutos antes do fim.

## Dependências e riscos

- **Prompt do sistema**: o contrato expõe só a versão; o frontend mostra a versão e "Definido pela
  equipe" (FR-043). Exibir o texto exigiria uma emenda ao contrato.
- **Badges de publicados na lista do proprietário**: a lista pública não traz os estados internos,
  o que exige uma leitura autenticada por projeto publicado. Se o volume crescer, pode ser preciso
  uma emenda ao contrato.
- **Limites de envio**: não há rota que informe os limites configurados no backend, então eles são
  repetidos no frontend.
- **Decisões em aberto do backend**: D-14 (ordem dos projetos) pode mudar a ordem exibida.
