# Data Model: Certificações

## 1. `public.certifications`

| Coluna | Tipo | Regra | Requisito |
|--------|------|-------|-----------|
| `id` | UUID | PK, `gen_random_uuid()` | — |
| `name` | VARCHAR(120) | NOT NULL; 1–120 após trim | FR-002 |
| `issued_on` | DATE | NOT NULL; CHECK dia = 1; ano 1950–2100 na API | FR-002, FR-005 |
| `credential_url` | VARCHAR(500) | NULL; `https` com host | FR-002 |
| `issuer` | VARCHAR(120) | NULL; 1–120 após trim | FR-003 |
| `type` | VARCHAR(120) | NULL; 1–120 após trim | FR-003 |
| `created_at` | TIMESTAMPTZ | NOT NULL, `now()`; não exposto | FR-005 (desempate) |
| `updated_at` | TIMESTAMPTZ | NOT NULL, `now()`; não exposto | — |

**Ordem**: `issued_on DESC, created_at DESC, id`.
**Segurança**: research R8. Sem relacionamentos e sem estados; exclusão física.

## 2. Migração `0005_certifications`

`down_revision = 0004_experiences`. Numa única transação:

1. Cria a tabela, RLS, GRANT e policy.
2. Valida as linhas `kind = 'certification'`; se alguma não for conversível, aborta listando `id` e motivo.
3. Copia preservando `id` e `created_at`; confere a contagem; apaga da origem.
4. Troca `experiences_kind_check` para `('work', 'education')` e remove `experiences.credential_url`.

| `experiences` | `certifications` |
|---------------|------------------|
| `id`, `created_at` | iguais |
| `title` | `name` |
| `period` ("jul. 2026") | `issued_on` (2026-07-01) |
| `organization` | `issuer` |
| `summary` | `type` |
| `credential_url` | `credential_url` |

**Downgrade**: recria a coluna e o CHECK, devolve as linhas (opcionais nulos viram "—", pois a origem exige texto)
e remove a tabela.

## 3. Consequência em `experiences`

`kind` ∈ {`work`, `education`}; sem `credential_url` no modelo, nos schemas e nos tipos do frontend.
