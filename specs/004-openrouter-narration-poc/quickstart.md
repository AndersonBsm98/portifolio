# Quickstart: reproduzir a POC OpenRouter + Gemma 4

**Feature**: `004-openrouter-narration-poc` | Tempo estimado de configuração: menos de 15 minutos (SC-009)

## Pré-requisitos

- Backend já configurado (`backend/.venv` com `requirements-dev.txt` instalado). **Nenhuma dependência nova.**
- FFmpeg e ffprobe no PATH (`ffmpeg -version`). O backend já usa os dois.
- Uma chave do OpenRouter fornecida pelo proprietário. Uma conta gratuita basta, e **não** é preciso cadastrar créditos.
- Vídeo de referência em `D:\portifolio\video\projects\0e07309e-7a90-4c16-9d2a-59151ce67ae1\video.mp4` (ou outro, via `OPENROUTER_VIDEO_PATH`).

## 1. Configurar

Acrescente ao **final** de `backend/.env`, sem alterar as linhas que já existem:

```env
OPENROUTER_API_KEY=<sua chave>
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_MODEL=google/gemma-4-26b-a4b-it:free
```

Variáveis opcionais e seus padrões estão em [data-model.md › PocSettings](./data-model.md#pocsettings-configuração). As mais úteis são `OPENROUTER_STRATEGY=frames`, para forçar a estratégia B, e `OPENROUTER_VIDEO_PATH`.

Para ajustar o prompt de narração, edite `backend/tests/openrouter/prompts/narration.md`. Não é preciso mexer no código.

## 2. Validar sem rede (deve passar sem chave)

```powershell
cd D:\portifolio\backend
.\.venv\Scripts\python -m pytest tests/openrouter -q
```

Esperado: os unit tests de validação e de seleção de frames passam, e os testes `openrouter` aparecem como *deselected*. A suíte completa (`pytest`) continua passando como antes (SC-008).

## 3. Etapa 1: conectividade

```powershell
.\.venv\Scripts\python -m pytest tests/openrouter -m openrouter -k connection -s
```

Esperado no terminal: chave válida, modelo disponível e gratuito, modalidades `image, text, video`, resposta em pt-BR, tempo, modelo usado, tokens e custo 0 (ou "indisponível"). Gera `tests/openrouter/results/connection.json` com `"ok": true`.

| Cenário de verificação | Como provocar | Resultado esperado |
|---|---|---|
| Chave ausente | Deixar `OPENROUTER_API_KEY=` vazio | `KEY_MISSING`, nenhuma requisição |
| Chave inválida | Colocar um valor qualquer | `KEY_INVALID` vindo de `GET /key`, sem gastar geração |
| Modelo que não é gratuito | `OPENROUTER_MODEL=google/gemma-4-26b-a4b-it` | `MODEL_NOT_FREE` antes de qualquer chamada |

## 4. Etapas 2 e 3: narração do vídeo

```powershell
.\.venv\Scripts\python -m pytest tests/openrouter -m openrouter -k narration -s
```

Esperado: dados do vídeo (cerca de 41,6 s, cerca de 6 MB, 576×1280, com áudio), estratégia usada (`video` ou `frames`, com o número de frames), tempo, tokens, resultado das validações e os segmentos da narração. Arquivos gerados em `tests/openrouter/results/`: `raw_response.json`, `narracao.json`, `relatorio.md` e `avaliacao_humana.json` (modelo vazio). Formatos em [contracts/results-files.md](./contracts/results-files.md).

Se `connection.json` não existir ou não estiver `ok`, o teste é **pulado** com uma mensagem que manda rodar a etapa 1.

| Cenário de verificação | Como provocar | Resultado esperado |
|---|---|---|
| Vídeo inexistente | `OPENROUTER_VIDEO_PATH=D:\nao\existe.mp4` | `VIDEO_NOT_FOUND` com o caminho, nenhuma requisição |
| Forçar frames | `OPENROUTER_STRATEGY=frames` | Até 20 frames, sem quase iguais, com timestamps em ordem |

## 5. Avaliação humana e relatório final

1. Assista ao vídeo original e leia `results/narracao.json` (ou a seção 6 do relatório).
2. Preencha as notas de 1 a 5 e os comentários em `results/avaliacao_humana.json` (critérios da FR-016).
3. Gere o relatório de novo, **sem chamar a API**:

```powershell
.\.venv\Scripts\python -m tests.openrouter.report
```

Esperado: a seção "Avaliação humana" mostra a média e `aprovada` ou `reprovada` (aprovada com média ≥ 4 e nota 5 em ausência de invenções), e a "Recomendação final" deixa de estar pendente.

## 6. Checagem final (critérios de aceite)

- [ ] `relatorio.md` › "Critérios de aceite da spec" com todos os itens marcados (✅ ou ❌, com motivo).
- [ ] No máximo 5 requisições de geração no total (seção de métricas).
- [ ] Custo 0 ou "indisponível" em todas as chamadas, e o modelo usado é o pedido.
- [ ] `Select-String -Path tests\openrouter\results\* -Pattern '<início da chave>'` não encontra nada.
- [ ] `git status` (quando houver repositório) não lista `results/`, `assets/` nem `.env`.
- [ ] Nenhuma mudança em `frontend/`, `backend/app/`, `backend/alembic/` nem nas rotas.
