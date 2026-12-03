# Arquivo da implementação anterior (Ollama) — feature 006

- **Data**: 2026-12-02
- **Motivo**: o projeto não tem controle de versão, e o proprietário decidiu não criar o repositório git por enquanto. A seção 20 da descrição da feature 006 pede para "preservar o histórico da implementação anterior no controle de versão". Esta pasta e o backup completo abaixo substituem esse histórico.
- **Conteúdo**: cópia byte a byte, feita **antes** de qualquer alteração da feature 006, dos arquivos de `backend/` e `frontend/` que ela altera ou remove. Os caminhos são relativos a cada pasta. O `backend/.env` **não** foi copiado, porque contém segredos.
- **Backup completo**: `D:\portifolio\_backup\pre-006-2026-12-02.zip` (0,6 MB, 302 entradas). Ele contém `backend/` sem `.venv`, `__pycache__`, `.pytest_cache`, `results` e `.env`, e `frontend/` sem `node_modules`, `dist`, `playwright-report` e `test-results`.

## Como restaurar

1. Para o backend, copie os arquivos de `archive/ollama/backend/` de volta para `backend/`, nos mesmos caminhos. Faça o mesmo com o frontend.
2. Volte o banco: `cd backend; .\.venv\Scripts\alembic downgrade 0002`. Isso remove só as colunas da 0003.
3. No `backend/.env`, volte `AI_PROVIDER=local` e confira as variáveis `AI_BASE_URL`, `AI_MODEL` e as demais do Ollama.
4. Se preferir, extraia o zip completo por cima das pastas. **Não** sobrescreva o `.env`.
