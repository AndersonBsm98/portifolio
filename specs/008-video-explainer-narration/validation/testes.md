# Registro de testes (feature 008)

| Momento | Suíte completa |
|---|---|
| Antes de mudar `backend/app/` (já com `test_narration_compare.py`) | 441 passaram, 5 falharam |
| Depois da mudança | 459 passaram, 5 falharam (as mesmas) |

Antes da feature, os três arquivos de narração somavam 69 testes, todos passando.

Falhas anteriores à mudança:

- `test_contract.py::test_openapi_matches_contract`
- `test_narration_review.py`: `test_save_draft_ok`, `test_edit_uses_approved_when_there_is_no_draft`, `test_edit_during_generation_discards_late_result`
- `test_projects.py::test_create_draft_with_only_title`

`app/projects/`, migrações e `frontend/` não mudaram.

## Desvio: linha de base (T006)

Não rodada: o proprietário não confirmou as chamadas ao Gemini. A mudança em `backend/app/` foi feita mesmo assim, porque o
`gemini-v1` está no commit `02ebf01` e pode ser gerado a partir dele, num worktree com este script.

## Direcionamentos (T002)

B é o texto salvo no projeto. O rascunho C (público leigo) foi recusado pelo proprietário e apagado; falta um C.

## Validação do proprietário

Em 2026-12-02 o proprietário informou que validou o vídeo e que está funcionando, e autorizou o envio ao GitHub com as 5 falhas
acima. A comparação (T006, T023, T024) e o registro do teste real (T014) não foram feitos.
