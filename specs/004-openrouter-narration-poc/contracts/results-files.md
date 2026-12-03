# Contrato: arquivos de resultado e comandos (POC 004)

Pasta: `backend/tests/openrouter/results/`, fora do versionamento (FR-026). Todos os arquivos usam UTF-8. Nenhum deles pode conter o valor de `OPENROUTER_API_KEY`, e isso é conferido antes de gravar.

## Comandos (executados em `backend/`, com o venv ativo)

| Comando | O que faz | Requisições de geração |
|---|---|---|
| `pytest tests/openrouter -m openrouter -k connection -s` | Etapa 1: M1, M2 e G1. Grava `connection.json` | 1 (+1 retentativa) |
| `pytest tests/openrouter -m openrouter -k narration -s` | Etapas 2 e 3: G2 (e G3, se necessário). Grava `raw_response.json`, `narracao.json`, `relatorio.md` e `avaliacao_humana.json` (só se não existir). **Pula** se `connection.json` não tiver `"ok": true` | 1–2 (+1 retentativa no ciclo) |
| `pytest tests/openrouter -m openrouter -s` | As duas etapas, em ordem (conexão antes da narração) | ≤ 5 |
| `python -m tests.openrouter.report` | Regera `relatorio.md` a partir dos arquivos já gravados e da avaliação humana. **Não chama a API** | 0 |
| `pytest` (suíte padrão) | **Não** roda os testes `openrouter`. Roda os unit tests da validação e da seleção de frames | 0 |

## connection.json

```json
{
  "ok": true,
  "executed_at": "2026-12-01T21:00:00-03:00",
  "requested_model": "google/gemma-4-26b-a4b-it:free",
  "key": { "is_free_tier": true, "limit": null, "usage": 0, "rate_limit": null },
  "model": { "available": true, "input_modalities": ["image","text","video"], "free": true,
             "provider": "Google AI Studio", "context_length": 262144, "max_completion_tokens": 32768 },
  "text_test": { "response": "…", "used_model": "…", "elapsed_seconds": 2.4,
                 "prompt_tokens": 40, "completion_tokens": 120, "cost": 0 },
  "calls": [ /* ApiCall[] */ ],
  "error": null
}
```

## raw_response.json

```json
{
  "executed_at": "2026-12-01T21:05:00-03:00",
  "strategy": "video",
  "video": { /* VideoInfo, incluindo has_audio e audio_sent */ },
  "frames": null,
  "responses": [
    { "purpose": "video", "attempt": 1, "http_status": 200, "elapsed_seconds": 18.2, "body": { /* corpo original */ } }
  ],
  "calls": [ /* ApiCall[] das etapas 2/3, incluindo as que falharam */ ],
  "findings": [ "Estratégia A não utilizável: [VIDEO_REJECTED] …" ],
  "error": null,
  "total_elapsed_seconds": 21.7
}
```

- `responses` guarda só as respostas HTTP 200, com o corpo original. As falhas aparecem em `calls[].error`.
- Na estratégia B, `frames` = `{candidates, kept, discarded, items: Frame[]}`.
- Quando a estratégia A falha e a B roda, o motivo vai para `findings` e as duas chamadas aparecem em `calls`, em ordem.
- `narracao.json` é removido no início de cada execução da etapa 2, para que o relatório nunca misture execuções diferentes.

## narracao.json

```json
{
  "source": { "video_path": "…/video.mp4", "duration_seconds": 41.57, "strategy": "video", "frames_sent": null },
  "extraction": "direct | fenced_block | brace_slice | failed",
  "narration": { /* objeto devolvido pelo modelo, sem mudanças; null se o JSON for inválido */ },
  "segments_enriched": [
    { "index": 0, "start": "00:00", "end": "00:06", "start_seconds": 0, "end_seconds": 6,
      "text": "…", "word_count": 14, "words_per_second": 2.33 }
  ],
  "validation": { "status": "passed | failed | not_run", "checks": [ /* ValidationResult.checks */ ] }
}
```

## avaliacao_humana.json (modelo criado com valores nulos)

```json
{
  "avaliador": "proprietário",
  "data": null,
  "criterios": {
    "fidelidade_ao_video":      { "nota": null, "comentario": "" },
    "ausencia_de_invencoes":    { "nota": null, "comentario": "" },
    "precisao_dos_timestamps":  { "nota": null, "comentario": "" },
    "qualidade_texto_pt_br":    { "nota": null, "comentario": "" }
  },
  "recomendacao": null,
  "observacoes": ""
}
```

## relatorio.md (seções obrigatórias, nesta ordem)

1. **Resumo**: resultado em uma linha (sucesso técnico, falha e em que etapa) e status da avaliação humana.
2. **Configuração**: modelo solicitado, modelo usado, provedor, endpoint base, estratégia, limites aplicados.
3. **Vídeo**: caminho, duração, tamanho, resolução, áudio presente ou enviado, número de frames (quando houver) e frames descartados.
4. **Métricas por requisição**: tabela com `ApiCall` (finalidade, tentativa, status, tempo, tokens de entrada, saída e raciocínio, custo, modelo usado). Total de requisições de geração e de metadados. Tempo total de processamento.
5. **Validações automáticas**: tabela de regras (aprovada ou reprovada, bloqueante ou aviso, mensagem).
6. **Narração gerada**: tabela de segmentos (início, fim, texto, palavras por segundo).
7. **Avaliação humana**: as 4 notas, os comentários, a média e o estado (`aprovada`, `reprovada` ou `pendente`).
8. **Erros encontrados**.
9. **Limitações identificadas**: por exemplo, limites da cota informados, áudio, resolução ou tamanho.
10. **Pontos positivos** e **Pontos negativos**.
11. **Critérios de aceite da spec**: a lista da seção 16 da descrição original, com ✅, ❌ ou ⏳ em cada item.
12. **Recomendação final**: "pendente de avaliação humana" enquanto houver notas `null`. Depois, a conclusão com base na aprovação, nas métricas e na `recomendacao` do avaliador.

Qualquer valor ausente aparece como **"indisponível"**.
