# Relatório de validação final — Feature 006 (T076)

**Data**: 2026-12-02. **Regra**: só entra como "OK" o que foi executado e tem evidência. O que não pôde
ser executado aparece como **Pendente**, com o motivo.

## Testes executados

| Suíte | Resultado | Observação |
|-------|-----------|------------|
| Backend sem banco: `test_narration_rules`, `test_gemini`, `test_prompts`, `test_gemini_security` (os 4 sem banco), contrato OpenAPI 006, `test_redact_*`, POCs `tests/gemini` e `tests/openrouter` | **166 passaram**, 8 não selecionados (precisam de banco) | Docker desligado |
| Backend com banco (`pytest` completo, inclui `test_narration_review`, `test_ai`, `test_flow`, os testes de API de `test_gemini_security` e `test_logging`) | **Pendente** | Docker do banco de testes desligado; os testes foram escritos, mas **não executados** |
| Gemini real: `pytest tests/live -m gemini_live -s` | **2 passaram** | `validation/live-run.md` |
| Frontend: `tsc --noEmit` | OK | |
| Frontend: `vitest run` | **223 passaram** (14 arquivos) | |
| Frontend: `check:tokens` e `build` (inclui `check-tokens --dist`) | OK | |
| E2E Chromium (`tests/e2e`) | **93 passaram** | |
| E2E Firefox e WebKit | **Pendente** | Navegadores do Playwright não instalados (`npx playwright install firefox webkit`) |
| `test:a11y` | **Pendente** | A pasta `tests/a11y` está vazia desde antes da 006: não há testes axe para rodar |
| `test:visual` (`tests/visual/narration-006.spec.ts`) | **3 passaram** e geraram 21 capturas | `validation/visual/`; revisão visual feita por amostragem nas 3 larguras |
| Varredura de segredo `rg "AIza[0-9A-Za-z_-]{20,}"` | **0 ocorrências** | |
| Varredura do Ollama (T067) | **0 ocorrências** | |
| A/B real (T040) e avaliação humana (T041) | **Pendente** | O proprietário precisa revisar `direcionamento-B.txt`, e o script lê o banco real, que ainda não tem a migração 0003 |
| E2E real do quickstart, 14 passos (T072) | **Pendente** | Manual; precisa da migração 0003 aplicada e do backend e frontend reais |

## Critérios de aceite (seção 27 da descrição)

A seção 27 da descrição original tem **25** itens (a T076 falava em 27).

| # | Critério | Status | Evidência |
|---|----------|--------|-----------|
| 1 | O Gemini está integrado ao backend | OK | `app/integrations/ai/gemini.py`, `tests/test_gemini.py`, `live-run.md` |
| 2 | O código validado na POC foi reaproveitado | OK | Fluxo Files API → ACTIVE → `generate_content` com schema → delete, igual ao da POC 005; regras em `narration.py` testadas com o `narracao.json` da POC (`test_narration_rules.py`) |
| 3 | O usuário solicita a narração pela interface existente | OK (mock) / Pendente (real) | `us6-narracao.spec.ts`; E2E real pendente (T072) |
| 4 | O vídeo real é enviado e interpretado pelo Gemini | OK | `live-run.md` (vídeo de 41,6 s, 6 trechos) |
| 5 | A narração explica o funcionamento da aplicação | Parcial | O texto do `live-run.md` descreve funções (login, histórico, entrada, pátio); a avaliação humana está pendente (T041) |
| 6 | A narração não se limita a descrever cliques | Parcial | Idem; avaliação humana pendente |
| 7 | O direcionamento existente foi preservado | OK | O `ai_context` continua o mesmo campo; `test_prompts.py` e `test_ai.py::test_context_sent_to_narrator` (este último precisa de banco) |
| 8 | O direcionamento influencia a narração | **Pendente** | A/B real (T040/T041) |
| 9 | As informações técnicas são usadas corretamente | **Pendente** | A/B real |
| 10 | Nenhuma funcionalidade ou tecnologia é inventada | **Pendente** | Avaliação humana (SC-003) |
| 11 | Narração em pt-BR | OK | Prompt fixo (`test_prompts.py`); `live-run.md` |
| 12 | Timestamps válidos | OK | Regras bloqueantes em `test_narration_rules.py`; `live-run.md` (`validacao=passed`) |
| 13 | Estados de processamento apresentados corretamente | OK (mock) | `us6-narracao.spec.ts` (etapas, `aria-live`); capturas `processando-*.png` |
| 14 | Narração persistida no Supabase | **Pendente** | Migração 0003 escrita e não aplicada; `test_narration_review.py` não executado |
| 15 | Revisar, editar e aprovar | OK (mock) / Pendente (backend com banco) | `us6-narracao.spec.ts` (US3), `segment-time.test.ts`; capturas `em-revisao`, `edicao`, `aprovada` |
| 16 | Uma falha não apaga a última narração válida | OK (mock) / Pendente (banco) | E2E "falha depois mantém a aprovada"; `complete_narration` não toca na aprovada nem em `narration_text`; testes de banco pendentes |
| 17 | Reprodução sonora sincronizada | OK (automatizado) / Pendente (observação real) | `synced-narration.test.ts` (13), E2E da US4 em `us2-projeto-publico.spec.ts`; a escuta real (SC-007) está pendente |
| 18 | Visitantes não chamam o Gemini | OK (mock) / Pendente (log real) | E2E sem requisição a `/narration` na visita; `test_flow.py` (`narrator.calls == 0`) precisa de banco |
| 19 | API key protegida | OK | `test_gemini_security.py` (sem banco), `test_redact_google_key`, `scrub`, varredura zerada |
| 20 | Funciona sem Ollama | OK | Código, config e testes do Ollama removidos; `rg` zerado; `live-run.md` rodou sem Ollama |
| 21 | Nenhum modelo pago automático | OK | Lista de permissão validada em `Settings` (`test_model_outside_allowlist_is_refused`); troca só para Flash-Lite gratuito (`test_gemini.py`) |
| 22 | Identidade visual preservada | OK | `check:tokens` sem literais; 21 capturas; peças novas aprovadas pelo proprietário |
| 23 | Funcionalidades existentes continuam funcionando | Parcial | Vitest e E2E Chromium completos passaram; suíte do backend com banco pendente |
| 24 | Teste real de ponta a ponta concluído | **Pendente** | T072 |
| 25 | Documentação de implantação entregue | OK | `deployment.md` |

## Critérios de sucesso (spec.md)

| SC | Status | Evidência / motivo |
|----|--------|--------------------|
| SC-001 (≤ 3 min pela interface) | Pendente | A chamada direta levou 16,9 s (`live-run.md`); falta medir pela interface (T072) |
| SC-002 (100% "pronta" passa nas validações) | OK | O `validate_all` roda antes de salvar (`gemini.py`), coberto em `test_gemini.py` |
| SC-003 (notas ≥ 4, invenções = 5) | Pendente | T041 |
| SC-004 (direcionamento visível no B) | Pendente | T040 |
| SC-005 (falha preserva a última válida) | Parcial | Mock E2E OK; testes de banco pendentes |
| SC-006 (sem "gerando" eterno, inclusive depois de reiniciar) | Pendente | Watchdog e `recover_interrupted` escritos; testes de banco e reinício real pendentes |
| SC-007 (sincronia ≤ 0,5 s, sem sobreposição; desligada = sem fala) | Parcial | Unitários: nunca dois `speak` sem `cancel`, desligado não fala, pausa e busca cancelam; falta a observação real |
| SC-008 (zero Gemini nas visitas) | Parcial | E2E mock sem requisição; falta conferir o log real |
| SC-009 (zero chave em logs, respostas e arquivos) | OK | Varredura zerada; `test_gemini_security.py`; filtro de log. A parte do banco depende da 0003 |
| SC-010 (suítes 100% e portões) | Parcial | Frontend OK no Chromium; backend com banco, Firefox e WebKit pendentes; a11y sem testes |
| SC-011 (duas solicitações = uma geração) | Pendente | Claim atômico já existente (feature 002); teste de banco não executado nesta sessão |

## Ações do proprietário para fechar as pendências

1. Ligar o Docker do banco de testes e rodar `.\.venv\Scripts\python -m pytest` no `backend`.
2. Autorizar e aplicar a migração 0003 no Supabase (`alembic upgrade head`).
3. Revisar `validation/direcionamento-B.txt` e rodar o A/B (`scripts/narration_ab.py`), depois dar as notas (T040/T041).
4. Executar o quickstart real (T072) e registrar em `validation/e2e-real.md`.
5. Opcional: `npx playwright install firefox webkit` para o E2E nos três navegadores.
6. Recomendado: `GEMINI_MODEL=gemini-3.5-flash-lite` no `.env`; apagar as variáveis antigas do Ollama.
