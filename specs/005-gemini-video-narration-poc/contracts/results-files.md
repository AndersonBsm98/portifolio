# Contrato: comandos e arquivos de resultado (POC 005)

A pasta `backend/tests/gemini/results/` fica fora do versionamento. Os arquivos são UTF-8 e cada um é conferido para não conter a chave antes de ser gravado.

## Comandos (em `backend/`, com o venv ativo)

| Comando | O que faz | Gerações |
|---|---|---|
| `pytest tests/gemini -q` | Unit tests sem rede (configuração, seleção de modelo, mapeamento de erros, consulta do arquivo com SDK falso, regras novas, relatório) | 0 |
| `pytest tests/gemini -m gemini -k connection -s` | Etapa 1: M1, (M2), G1. Grava `connection.json` e `relatorio.md` | 1 a 2 (+1 retentativa) |
| `pytest tests/gemini -m gemini -k narration -s` | Etapas 2 e 3: validação local, F1, F2, G2, F3. Grava `raw_response.json`, `narracao.json`, `relatorio.md` e `avaliacao_humana.json` (se não existir). **Pula** se `connection.json` não tiver `ok: true` | 1 |
| `python -m tests.gemini.report` | Regera `relatorio.md` sem chamar a API | 0 |
| `pytest` (suíte padrão) | Não roda os testes `gemini` | 0 |

## connection.json

```json
{
  "ok": true, "executed_at": "…",
  "free_tier": {"declared_by_owner": true, "detected_by_api": false},
  "model": { /* ModelSelection */ },
  "text_test": {"response": "…", "model_version": "…", "elapsed_seconds": 1.4,
                "prompt_tokens": 25, "output_tokens": 80, "total_tokens": 105},
  "calls": [ /* GeminiCall[] */ ],
  "error": null
}
```

## raw_response.json

```json
{
  "executed_at": "…", "strategy": "video_direct",
  "model": { /* ModelSelection (lida de connection.json e conferida de novo com M1) */ },
  "video": { /* VideoInfo */ }, "remote_file": { /* RemoteFile */ },
  "responses": [{"purpose": "narration", "elapsed_seconds": 9.8, "body": { /* response.model_dump */ }}],
  "calls": [ /* GeminiCall[] */ ], "findings": [], "error": null,
  "timings": {"upload_seconds": 2.1, "processing_seconds": 6.0, "generation_seconds": 9.8, "total_seconds": 19.4}
}
```

## narracao.json

Mesmo formato da POC 004 (`source`, `extraction`, `narration`, `segments_enriched`, `validation`). Em `source` entram `model_used` e `finish_reason`.

## avaliacao_humana.json

Mesmo modelo da POC 004 (4 critérios, `nota` de 1 a 5 ou `null`, `comentario`, `recomendacao`, `observacoes`).

## relatorio.md (seções, nesta ordem)

1. **Resumo**: resultado e situação da avaliação humana.
2. **Configuração e modelo**: provedor "Google Gemini API (direto)", modelo solicitado, **modelo usado** e versão, troca (sim ou não e motivo), limites de tokens, estratégia.
3. **Plano gratuito e custo**: "declarado pelo proprietário (`GEMINI_FREE_TIER_CONFIRMED=true`)" / "não detectável pela API"; custo **"indisponível (a API não informa)"**; aviso de que o conteúdo pode ser usado pelo Google (FR-033).
4. **Vídeo**: caminho, duração real, tamanho, resolução, áudio enviado.
5. **Arquivo remoto**: nome, estados, upload, processamento, exclusão.
6. **Métricas**: tabela de `GeminiCall`; tempos de upload, processamento, geração e total; tokens de entrada (por modalidade), de saída, de raciocínio e total; número de requisições por tipo.
7. **Validações automáticas**.
8. **Narração gerada**.
9. **Avaliação humana**.
10. **Erros encontrados**.
11. **Limitações identificadas**.
12. **Pontos positivos e negativos**.
13. **Comparação com a POC 004 (OpenRouter)**: situação da etapa 1 e da narração na 004, lida de `tests/openrouter/results/`, ou "não executada".
14. **Critérios de aceite da spec**: os 20 itens da seção 17, cada um ✅, ❌ ou ⏳, com evidência.
15. **Recomendação final**: "pendente de avaliação humana" até as 4 notas existirem.

Qualquer métrica ausente aparece como **"indisponível"**.
