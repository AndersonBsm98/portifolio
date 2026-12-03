# Quickstart: reproduzir a POC Gemini (vídeo direto)

**Feature**: `005-gemini-video-narration-poc` | Configuração em menos de 15 minutos (SC-009)

## Pré-requisitos

- `backend/.venv` atualizado: `.\.venv\Scripts\python -m pip install -r requirements-dev.txt`, que agora inclui `google-genai`.
- `ffprobe` no PATH.
- Uma chave do **Google AI Studio** (`aistudio.google.com/apikey`) de um projeto **sem faturamento**.
- Conferir em `aistudio.google.com/rate-limit` os limites do projeto para o modelo.

## 1. Configurar `backend/.env` (no fim do arquivo; não alterar as outras linhas)

```env
GEMINI_API_KEY=<sua chave>   # ou reaproveite GOOGLE_API_STUDIO, se já existir
GEMINI_MODEL=gemini-2.5-flash-lite
GEMINI_TIMEOUT_SECONDS=300
# Confirmações obrigatórias (começam desligadas)
GEMINI_FREE_TIER_CONFIRMED=false     # true depois de conferir no AI Studio que o projeto está sem faturamento
GEMINI_VIDEO_UPLOAD_AUTHORIZED=false # true se o vídeo não tem dados confidenciais, pessoais sensíveis ou credenciais
```

⚠️ No plano gratuito, o Google **pode usar o conteúdo enviado** para melhorar os produtos dele (página *pricing* e termos). Só autorize vídeos que podem ser compartilhados.

O `gemini-2.5-flash-lite` está com **acesso restrito a quem já usava o modelo**. Numa chave nova, a POC deve trocar automaticamente para `gemini-3.5-flash-lite` (troca única, registrada). Ver [research.md › R1](./research.md).

## 2. Validar sem rede

```powershell
cd D:\portifolio\backend
.\.venv\Scripts\python -m pytest tests/gemini -q
```

Esperado: todos os unit tests passam, e os testes `gemini` aparecem como *deselected*.

## 3. Etapa 1: conectividade

```powershell
.\.venv\Scripts\python -m pytest tests/gemini -m gemini -k connection -s
```

| Cenário | Como provocar | Esperado |
|---|---|---|
| Sem chave | `GEMINI_API_KEY=` | `KEY_MISSING`, nenhuma chamada |
| Gratuidade não confirmada | `GEMINI_FREE_TIER_CONFIRMED=false` | `FREE_TIER_NOT_CONFIRMED` antes de qualquer geração |
| Sucesso | Chave e confirmação | Resposta em pt-BR, modelo e versão, tokens, tempo. `connection.json` com `ok: true` |
| Modelo restrito | Chave nova com `gemini-2.5-flash-lite` | Troca única registrada para um Flash-Lite gratuito, e o teste de texto repetido |

## 4. Etapas 2 e 3: vídeo e narração

```powershell
.\.venv\Scripts\python -m pytest tests/gemini -m gemini -k narration -s
```

| Cenário | Como provocar | Esperado |
|---|---|---|
| Envio não autorizado | `GEMINI_VIDEO_UPLOAD_AUTHORIZED=false` | `UPLOAD_NOT_AUTHORIZED`, nenhum upload |
| Vídeo inexistente | `GEMINI_VIDEO_PATH=D:\nao\existe.mp4` | `VIDEO_NOT_FOUND`, nenhuma chamada |
| Sucesso | As duas confirmações ligadas | Upload, estados até `ACTIVE`, narração, validações, **arquivo remoto excluído**. Tempos de upload, processamento e geração mostrados |

## 5. Avaliação humana e relatório final

1. Assista ao vídeo e leia `results/narracao.json`.
2. Preencha `results/avaliacao_humana.json` (notas de 1 a 5, comentários, `recomendacao`).
3. Rode `.\.venv\Scripts\python -m tests.gemini.report`. Isso não chama a API.

## 6. Checagem final

- [ ] Seção 14 do relatório com os 20 critérios avaliados.
- [ ] No máximo 3 gerações. Custo "indisponível (a API não informa)", nunca "0".
- [ ] Seção 5: arquivo remoto `deleted: true`, ou o erro registrado com o `name`.
- [ ] Nenhum arquivo em `tests/gemini/results/` contém a chave.
- [ ] Nenhuma mudança em `backend/app/`, `backend/alembic/`, `frontend/`, `backend/tests/openrouter/` ou no vídeo original (comparar data de modificação e tamanho).
- [ ] Suíte padrão do backend verde, com o Docker do banco de testes ligado.
