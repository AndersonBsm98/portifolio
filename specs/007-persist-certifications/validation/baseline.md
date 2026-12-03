# Linha de base (2026-12-02, antes da implementação da 007)

Medida na entrega anterior do mesmo dia; nenhum código mudou entre ela e o início da 007.

**Backend** (Postgres descartável, sem `live`, `gemini`, `openrouter`): 5 falhas, todas da narração (006):
`test_contract.py::test_openapi_matches_contract`, `test_narration_review.py::test_save_draft_ok`,
`::test_edit_uses_approved_when_there_is_no_draft`, `::test_edit_during_generation_discards_late_result`,
`test_projects.py::test_create_draft_with_only_title`.

**Frontend**: tsc, check:tokens e check:content ok (1 aviso: currículo de exemplo); Vitest 224/224;
Playwright `us1` e `us7` no Chromium 36/36. Firefox e WebKit não medidos.
