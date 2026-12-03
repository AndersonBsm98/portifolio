# Feature Specification: Certificações persistidas e gerenciadas pelo portfólio

**Feature Branch**: `007-persist-certifications`

**Created**: 2026-12-02

**Status**: Draft

**Input**: User description: "criacao de uima nova forma de mexer dentro do app do portifolio, 1mudanca adiconar dentro do supabase um campo de certificacoes, essa tabela consiste em colocar o nome da certificacao, a data de criacao e o link da certificacao como ja e feito hoje, porem agora persistido dentro do banco de dados."

## Contexto

Hoje as certificações fazem parte do conteúdo fixo do site: incluir uma nova exige alterar arquivos e publicar
outra versão. Esta feature guarda as certificações em um cadastro próprio no banco de dados do portfólio
(Supabase), para que o proprietário as gerencie no próprio app e o visitante veja sempre a lista atual.

Um trabalho anterior, feito sem spec, já implementou no código um cadastro único para experiência, formação e
certificação, ainda não aplicado ao banco real. Esta spec pede um cadastro **próprio** de certificações e
prevalece sobre aquele trabalho no que trata delas.

## Clarifications

### Session 2026-12-02

- Q: O proprietário também edita certificações? → A: Sim; adicionar, editar e excluir (CRUD completo).
- Q: Onde as certificações aparecem e são gerenciadas? → A: Só na página Certificações; o bloco de certificações
  em Experiência sai.
- Q: As interpretações adotadas (data = emissão, emissor e tipo opcionais, aviso quando o cadastro está
  indisponível, experiência e formação fora do escopo) estão corretas? → A: Sim.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Visitante vê as certificações guardadas no banco (Priority: P1)

O visitante abre Certificações e vê nome, data e acesso à credencial, como hoje, vindos do cadastro persistido.

**Why this priority**: sem leitura do cadastro, nada do que for guardado aparece no portfólio.

**Independent Test**: com as duas certificações atuais no cadastro, abrir a página sem login e comparar com a
página de hoje.

**Acceptance Scenarios**:

1. **Given** as duas certificações atuais foram migradas, **When** o visitante abre Certificações, **Then** vê as
   duas com os mesmos nomes, datas e links de hoje.
2. **Given** uma certificação com link, **When** o visitante aciona "Ver credencial", **Then** ela abre em nova aba.
3. **Given** uma certificação sem link, **When** a lista aparece, **Then** "Ver credencial" não é exibido nela.
4. **Given** um visitante sem login, **When** navega pelo portfólio, **Then** não vê nenhuma ação de gerenciamento.

---

### User Story 2 - Proprietário adiciona uma certificação (Priority: P1)

Logado, o proprietário informa nome, data e link, e a certificação passa a aparecer sem nova publicação do site.

**Why this priority**: é o motivo do pedido: registrar certificações ao longo do tempo.

**Independent Test**: entrar, adicionar uma certificação, recarregar e conferi-la também como visitante.

**Acceptance Scenarios**:

1. **Given** o proprietário logado, **When** salva nome, data e link válidos, **Then** recebe confirmação e a
   certificação aparece na posição correspondente à sua data.
2. **Given** uma certificação salva, **When** a página é recarregada ou aberta em outro dispositivo, **Then** ela
   continua lá.
3. **Given** nome ou data vazios, **When** tenta salvar, **Then** nada é gravado e cada campo inválido é indicado.
4. **Given** um link que não é `https`, **When** tenta salvar, **Then** nada é gravado e o erro indica o link.
5. **Given** a sessão expirou, **When** tenta salvar, **Then** o login é pedido e o preenchimento é mantido.

---

### User Story 3 - Proprietário edita uma certificação (Priority: P2)

Logado, o proprietário corrige os dados de uma certificação já cadastrada.

**Why this priority**: evita excluir e recriar para corrigir um nome, data ou link.

**Independent Test**: alterar o link de uma certificação e conferir o novo destino como visitante.

**Acceptance Scenarios**:

1. **Given** uma certificação existente, **When** abre a edição, **Then** o formulário traz os dados atuais.
2. **Given** a edição aberta, **When** salva dados válidos, **Then** a lista mostra os novos dados, na posição
   correspondente à data, e eles permanecem ao recarregar.
3. **Given** a edição aberta, **When** cancela, **Then** nada muda.
4. **Given** nome ou data vazios ou link que não é `https`, **When** tenta salvar, **Then** nada é gravado e cada
   campo inválido é indicado.
5. **Given** a certificação foi excluída em outra aba, **When** salva a edição, **Then** é avisado, a lista é
   atualizada e a certificação não é recriada.
6. **Given** um campo opcional preenchido, **When** o esvazia e salva, **Then** ele deixa de ser exibido.

---

### User Story 4 - Proprietário exclui uma certificação (Priority: P2)

Logado, o proprietário remove uma certificação cadastrada por engano ou que não quer mais exibir.

**Why this priority**: corrige o cadastro, mas depende de já haver itens nele.

**Independent Test**: excluir uma certificação e conferir, como visitante, que ela não aparece mais.

**Acceptance Scenarios**:

1. **Given** uma certificação existente, **When** pede a exclusão e confirma, **Then** ela sai da lista e não volta
   ao recarregar.
2. **Given** a confirmação aberta, **When** cancela, **Then** nada muda.
3. **Given** a certificação já foi excluída em outra aba, **When** tenta excluí-la, **Then** é avisado e a lista é
   atualizada.

### Edge Cases

- **Edição simultânea em duas abas**: vale a última gravação.
- **Nenhuma certificação**: a página mostra um estado vazio, não uma área em branco.
- **Cadastro indisponível**: o visitante vê um aviso com "Tentar de novo"; o conteúdo antigo fixo não é usado, para
  que uma certificação excluída não reapareça.
- **Envio repetido**: acionar "Salvar" várias vezes durante o envio cria uma única certificação.
- **Mesma data**: certificações da mesma data aparecem da cadastrada mais recentemente para a mais antiga.
- **Nome longo**: o texto quebra linha, sem rolagem horizontal em 320 px.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: O sistema MUST guardar as certificações no banco de dados do portfólio, em cadastro próprio, separado
  de experiência e formação.
- **FR-002**: Cada certificação MUST ter nome (1 a 120 caracteres) e data de emissão (mês e ano), e MAY ter link da
  credencial (até 500 caracteres, somente `https`).
- **FR-003**: Cada certificação MAY ter emissor e tipo (até 120 caracteres cada), para preservar o que é exibido
  hoje; quando vazios, não são exibidos.
- **FR-004**: Qualquer visitante MUST poder ver as certificações sem login.
- **FR-005**: A lista MUST ser ordenada da data de emissão mais recente para a mais antiga e exibir a data no
  formato atual (ex.: "jul. 2026").
- **FR-006**: O proprietário logado MUST poder adicionar certificações pelo app.
- **FR-007**: O proprietário logado MUST poder excluir certificações, com confirmação prévia.
- **FR-008**: O proprietário logado MUST poder editar todos os campos de uma certificação, com as mesmas
  validações da criação, inclusive esvaziar os opcionais.
- **FR-009**: As certificações e as ações de gerenciamento MUST aparecer só na página Certificações; a página
  Experiência MUST NOT listar certificações.
- **FR-010**: O sistema MUST recusar criação, alteração e exclusão sem login válido, mesmo que a tentativa não
  parta da interface.
- **FR-011**: O sistema MUST validar os dados ao salvar e indicar o erro junto de cada campo, sem perder o que foi
  digitado.
- **FR-012**: As duas certificações atuais MUST ser migradas uma única vez, sem perda nem duplicação de nome, data,
  link, emissor ou tipo.
- **FR-013**: Depois da migração, o cadastro MUST ser a única fonte das certificações exibidas.
- **FR-014**: A interface MUST usar os componentes, a identidade visual e as regras de acessibilidade existentes,
  com estados de carregamento, vazio, erro e sucesso.

### Key Entities

- **Certificação**: credencial obtida pelo proprietário. Atributos: nome, data de emissão, link da credencial
  (opcional), emissor (opcional), tipo (opcional) e momento do cadastro (uso interno, não exibido).

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: O proprietário cadastra uma certificação em menos de 1 minuto, sem alterar arquivos nem publicar o site.
- **SC-002**: Uma certificação adicionada, editada ou excluída se reflete para o visitante na próxima abertura da página, em 100%
  dos casos.
- **SC-003**: 100% das certificações atuais aparecem após a migração com os mesmos dados de antes.
- **SC-004**: 100% das tentativas de alteração sem login são recusadas.
- **SC-005**: As páginas afetadas não têm violações sérias ou críticas de acessibilidade nem rolagem horizontal em
  320 px.

## Assumptions

- "Data de criação" é a **data de emissão** já exibida hoje, não o momento do cadastro.
- "Como já é feito hoje" significa manter a apresentação atual; por isso emissor e tipo foram preservados como
  opcionais, embora o pedido cite só nome, data e link. O link continua opcional.
- O login do proprietário existente é reutilizado; não há novos usuários nem cadastro público.
- Experiência e formação ficam fora do escopo: esta feature não define como são guardadas.
- Arquivo ou imagem do certificado, importação automática e reordenação manual ficam fora do escopo.
- Aplicar a mudança no banco real depende da aprovação do proprietário.
