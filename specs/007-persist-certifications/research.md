# Research: Certificações persistidas e gerenciadas pelo portfólio

Todas as decisões vêm do código atual e das respostas do proprietário; não resta NEEDS CLARIFICATION.

## R1. Tabela própria, criada por uma migração nova (`0005`)

- **Decision**: manter `0004_experiences` intacta e criar `0005_certifications`, que cria
  `public.certifications`, **move** as linhas `kind = 'certification'` de `public.experiences`, restringe
  `kind` a `work`/`education` e remove `experiences.credential_url`.
- **Rationale**: o resultado é o mesmo se a `0004` já foi aplicada ou não, sem reescrever histórico. Mover em vez
  de semear de novo evita duplicação (FR-012) e preserva o que tenha sido cadastrado.
- **Alternatives considered**: reescrever a `0004` (quebra se já aplicada); manter a tabela única (contraria
  FR-001); semear do JSON (duplicaria dados).

## R2. Data de emissão como `DATE` no dia 1

- **Decision**: coluna `issued_on DATE`, com CHECK de dia 1; na API, texto `AAAA-MM`; na tela, "jul. 2026".
- **Rationale**: permite ordenar corretamente (FR-005), o que o texto livre "jul. 2026" não permite.
- **Alternatives considered**: texto livre (não ordena); colunas mês e ano (mais validação, sem ganho).
- **Migração**: os textos são convertidos por mapa de meses pt-BR. Texto não conversível ou tipo acima de 120
  caracteres **interrompe** a migração, com a lista de itens; nada é gravado (DDL transacional).

## R3. Entrada de mês e ano

- **Decision**: `select` de mês e campo numérico de ano, num grupo rotulado "Data de emissão".
- **Rationale**: `input type="month"` não tem seletor em todos os navegadores testados (Firefox, WebKit desktop).
- **Alternatives considered**: `type="month"`; biblioteca de calendário (dependência desnecessária).

## R4. Edição com `PUT`

- **Decision**: `PUT /certifications/{id}` recebe o recurso completo, com o mesmo corpo do `POST`.
- **Rationale**: o formulário sempre tem todos os campos; esvaziar um opcional é enviar `null`. Última gravação vence.
- **Alternatives considered**: `PATCH` (regras extras de ausente x `null`); versão otimista (um só usuário).

## R5. Envio repetido

- **Decision**: trava síncrona no formulário (ref) e botão desabilitado durante o envio.
- **Rationale**: atende ao caso previsto (cliques repetidos). Sem restrição de unicidade: nomes iguais são válidos
  (renovação).
- **Alternatives considered**: chave de idempotência (excessivo para um único usuário).

## R6. Fonte única, sem conteúdo fixo de reserva

- **Decision**: remover `content/certifications.json`, seu tipo e sua regra em `check-content.mjs`. Em falha, a
  página mostra erro com "Tentar de novo".
- **Rationale**: FR-013 e o caso "cadastro indisponível". O seed do mock passa a viver em `api/mock/`.

## R7. Destino do trabalho anterior (`experiences`)

- **Decision**: manter a edição de experiência e formação, já sem certificações, com mudanças mínimas.
- **Rationale**: foi pedida pelo proprietário antes desta spec; removê-la seria desfazer um pedido. O formato dela
  não é redefinido aqui.
- **Consequência**: aplicar `alembic upgrade head` também aplica a `0004`. O proprietário deve aprovar ambas.

## R8. Segurança no banco

- **Decision**: igual à de `public.projects`: RLS ligado, nada para `anon`/`authenticated`, GRANT e policy só para
  `nocturne_api`. Escritas passam pelo backend, com `get_current_user`.
- **Alternatives considered**: acesso direto do navegador à Data API do Supabase (contraria a arquitetura 001).
