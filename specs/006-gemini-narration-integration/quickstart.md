# Quickstart: validar a narração Gemini (feature 006)

Este é um roteiro de validação, não de implementação. Os comandos rodam a partir de `D:\portifolio`, no PowerShell. Os detalhes de rotas e formatos estão nos [contratos](./contracts/) e no [data-model](./data-model.md).

## 0. Pré-requisitos

1. **Arquivo do Ollama**: `archive/ollama/` foi criado antes de qualquer remoção (research R14; sem git por decisão do proprietário).
2. **`backend/.env`**: as variáveis abaixo já estão definidas. As `GEMINI_*` foram reaproveitadas da POC, sem reescrever os valores.

   ```env
   AI_PROVIDER=gemini
   GEMINI_API_KEY=<chave do AI Studio>
   GEMINI_MODEL=gemini-3.5-flash-lite
   GEMINI_TIMEOUT_SECONDS=300
   GEMINI_FREE_TIER_CONFIRMED=true
   GEMINI_VIDEO_UPLOAD_AUTHORIZED=true
   AI_JOB_TIMEOUT_SECONDS=900
   ```

3. **Dependências**: `cd backend; .\.venv\Scripts\python -m pip install -r requirements.txt -r requirements-dev.txt` e conferir `python -c "from google import genai"`.
4. **Migração**: `cd backend; .\.venv\Scripts\alembic upgrade head`. O resultado esperado é `0003_gemini_narration` aplicada, sem perda de dados.
5. **Ollama desligado**: o processo `ollama` não pode estar rodando (`Get-Process ollama` não deve encontrar nada) durante as seções 3 a 5.
6. **Docker do banco de testes**: ligado para a seção 1.

## 1. Testes automáticos (sem rede)

```powershell
cd backend;  .\.venv\Scripts\python -m pytest -q          # suíte padrão (com o Docker do banco de testes)
cd frontend; npm run test; npm run e2e                     # Vitest + Playwright (modo mock)
```

**Resultado esperado**:
- tudo passa;
- `gemini_live`, `gemini` e `openrouter` aparecem como *deselected*;
- não existe mais o marcador `ai_local` (SC-010).

## 2. Conexão real (manual, 1 chamada)

```powershell
cd backend; .\.venv\Scripts\python -m pytest tests/live -m gemini_live -k connection -s
```

**Resultado esperado**: o modelo `gemini-3.5-flash-lite` responde, e a chave não aparece na saída.

## 3. Testes de qualidade A e B (FR-043; 2 gerações)

```powershell
cd backend; .\.venv\Scripts\python -m scripts.narration_ab --project <id do projeto do vídeo da POC> --direction-file ..\specs\006-gemini-narration-integration\validation\direcionamento-B.txt
```

O script gera **sem** direcionamento (A) e **com** o direcionamento do arquivo (B), mas **não** grava nada no projeto. Ele produz `specs/006-gemini-narration-integration/validation/ab-report.md` com:
- os segmentos;
- as validações;
- o tempo e os tokens;
- a lista dos itens do direcionamento encontrados em A e em B.

O proprietário preenche a avaliação humana no próprio relatório.

**Resultado esperado**:
- **SC-003**: cada critério recebe nota ≥ 4, e "invenções" recebe 5;
- **SC-004**: todos os itens de B aparecem, e pelo menos um não aparece em A.

## 4. Fluxo do estúdio (interface real, `VITE_API_MODE=http`)

```powershell
cd backend;  .\.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000
cd frontend; npm run dev
```

| # | Ação | Resultado esperado |
|---|---|---|
| 1 | Login e abrir o projeto do vídeo da POC | O painel "Narração IA" aparece com o aviso de privacidade |
| 2 | Preencher o direcionamento e clicar em "Narrar projeto com IA" | Resposta imediata, botão desabilitado e etapas mudando, sem percentual |
| 3 | Clicar de novo em outra aba | Recusado (geração em andamento) |
| 4 | Aguardar | "Em revisão" com segmentos e avisos de ritmo, se houver, em até 3 min (SC-001) |
| 5 | Editar o horário de fim de um trecho para depois do fim do vídeo e salvar | Erro no campo, nada é salvo |
| 6 | Corrigir o texto de um trecho e salvar | Salvo, com o rascunho em `source = edited` |
| 7 | Aprovar | "Aprovada em …". `GET /projects/{id}` sem token traz `format = "segments"` |
| 8 | Com o projeto publicado, gerar de novo e simular falha (`GEMINI_API_KEY` inválida, reiniciar) | Mensagem "Chave do Gemini ausente ou inválida…". O visitante continua vendo a versão aprovada (SC-005) |
| 9 | Reiniciar o backend durante uma geração | Depois do boot: "A geração foi interrompida…", e não fica preso em "gerando" (SC-006) |

## 5. Ponta a ponta com o visitante (FR-044; os 12 passos da spec)

Repetir os passos 1 a 7 da seção 4 com o Ollama desligado. Depois, numa janela anônima, abrir `/projetos/<id>`:

| # | Ação | Resultado esperado |
|---|---|---|
| 10 | Abrir a página | Narração **desligada** e botão "Ouvir narração" visível |
| 11 | Ligar a narração e dar play | Cada trecho começa até 0,5 s depois do seu horário, e o áudio do vídeo não muda (SC-007) |
| 12 | Pausar, retomar, avançar para o meio de um trecho, voltar ao início de outro, reiniciar e mudar o volume | A fala para e volta de forma coerente, nunca há duas falas juntas, e o volume é aplicado |
| 13 | Desligar a narração | A fala para na hora, e o vídeo segue |
| 14 | Conferir o log do backend durante as visitas | **Nenhuma** linha `narration_started` e nenhuma chamada ao Gemini (SC-008) |

As evidências (capturas, trechos de log com a chave mascarada e tempos) vão para `specs/006-gemini-narration-integration/validation/e2e-real.md`, sem resultados inventados.

## 6. Segurança e encerramento

```powershell
rg -n "AIza[0-9A-Za-z_-]{20,}" D:\portifolio --glob "!backend/.env" --glob "!**/node_modules/**"
```

**Resultado esperado**: nenhuma ocorrência (SC-009). Depois, conferir:
- `deployment.md`;
- o relatório de alterações;
- o relatório de validação final.
