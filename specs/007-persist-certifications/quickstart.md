# Quickstart: validar a feature 007

## Pré-requisitos

- Dependências instaladas em `backend/.venv` e `frontend/node_modules`.
- Testes do backend: Postgres **descartável** em `TEST_DATABASE_URL` (nunca o Supabase).
- Banco real: só com aprovação do proprietário e backup. Pare o backend antes de migrar.

## Automatizado

```powershell
cd D:\portifolio\backend
.venv\Scripts\python -m pytest tests/test_certifications.py tests/test_experiences.py tests/test_database.py
cd ..\frontend
npx tsc --noEmit; npm run check:tokens; npm run check:content; npx vitest run
npx playwright test tests/e2e/us7 tests/e2e/us1 --project=chromium --project=firefox --project=webkit
```

Esperado: tudo passa. Em `test_contract.py`, as rotas novas constam; as divergências da 006 já existiam.

## Migração (banco descartável)

| Cenário | Esperado |
|---------|----------|
| `0003` → head | 2 certificações migradas; 4 itens em `experiences` |
| `0004` → head com certificação extra "dez. 2026" | 3 certificações, mesmos `id` |
| `0004` → head com período "2026?" | aborta; banco continua na `0004`, sem perda |
| head → `0004` → head | mesmos dados |
| role `nocturne_api` / `anon` | lê e grava / acesso negado |

## Banco real (após aprovação)

```powershell
cd D:\portifolio\backend
.venv\Scripts\alembic current        # somente leitura: confira o ponto de partida
.venv\Scripts\alembic upgrade head   # aplica o que faltar, inclusive a 0004 (research R7)
```

## Manual

1. Visitante em `/certificacoes`: 2 cards iguais aos de hoje; nenhuma ação. `/experiencia` sem certificações.
2. Logado: adicionar (cronometrar, < 1 min), editar, esvaziar um opcional, excluir; recarregar após cada um.
3. Link `http://`: erro no campo, nada gravado. Clique duplo em salvar: um só item.
4. Duas abas: excluir em uma e salvar a edição na outra → aviso, lista relida, nada recriado.
5. Backend parado: aviso e "Tentar de novo". Sem login, `POST`, `PUT` e `DELETE` diretos → 401.
6. Teclado, axe e 320/375/1024/1440 px; LCP ≤ 2,5 s e CLS ≤ 0,1 em `/certificacoes`.
