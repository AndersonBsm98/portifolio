# Quickstart: Frontend Nocturne V1

**Feature**: `002-portfolio-frontend` | **Date**: 2026-11-28

Guia de execução local e de validação. Os comandos valem depois da implementação (`/speckit-tasks`
→ `/speckit-implement`); nesta etapa nada foi implementado.

## 1. Pré-requisitos

- Node.js 24 LTS e npm 11 (instalados na máquina de desenvolvimento: Node v24.21.0, npm 11.19.0).
- Para o modo integrado: backend rodando conforme
  [../001-portfolio-backend/quickstart.md](../001-portfolio-backend/quickstart.md), em
  `http://localhost:8000`, com um usuário criado pelo script do backend e `CORS_ORIGINS` incluindo
  `http://localhost:5173`.
- Navegadores do Playwright: `npx playwright install` (uma vez).

## 2. Instalação

```powershell
cd D:\portifolio\frontend
npm install
Copy-Item .env.example .env
```

Variáveis em [contracts/routes.md §4](./contracts/routes.md#4-variáveis-de-ambiente).

## 3. Executar

| Modo | Comando | Uso |
|------|---------|-----|
| Mock (sem backend) | `$env:VITE_API_MODE="mock"; npm run dev` | Desenvolvimento paralelo. Login de desenvolvimento: usuário `dev`, senha `dev-nocturne` (só no mock) |
| Integrado | `npm run dev` (com `VITE_API_MODE=http`) | Contra o backend local |
| Build de produção local | `npm run build; npm run preview` | Arquivos estáticos servidos com *SPA fallback*, para medir performance |

Abrir `http://localhost:5173`.

## 4. Validação manual (roteiro)

1. Sem login, percorrer as 7 páginas pela sidebar e por URL direta; filtrar Projetos por uma
   tecnologia; abrir um projeto; tocar o vídeo; expandir a apresentação; ouvir o áudio
   (US1, US2).
2. Abrir uma URL de rascunho sem login → "Não encontrado" (com `noindex`).
3. Abrir `/projetos/{id}` direto pela barra de endereços (*SPA fallback*) e conferir o título da
   aba. No código-fonte do `index.html`, conferir título, descrição e Open Graph do site.
4. Entrar com credencial errada (mensagem única), com a certa (toast "Bem-vindo de volta,
   Anderson"), recarregar (continua logado), fechar a aba e reabrir (precisa entrar) (US3).
5. Criar um projeto pelo diálogo, editar campos, enviar um MP4 válido (progresso real), um `.mov`,
   um arquivo acima do limite, cancelar um envio, repetir um envio que falhou (US4, US5).
6. Escrever o direcionamento técnico, "Narrar projeto com IA", sair e voltar durante o
   processamento, ver o resultado, regerar (confirmação), editar e salvar, gerar o áudio, editar o
   texto (áudio desatualizado) (US6).
7. Publicar incompleto (lista de pendências), completar, publicar (aviso de "Pontos a confirmar", se
   houver), conferir na janela anônima, despublicar e excluir (US4).
8. No modo mock, com `VITE_MOCK_SESSION_SECONDS=360`, conferir o aviso de expiração e o login
   ao expirar sem perder a edição.

## 5. Testes automatizados

| Comando | O que cobre |
|---------|-------------|
| `npm run test` | Vitest: badges (todas as combinações), ações disponíveis, validação de arquivo e formulários, erros, Markdown seguro, sessão, polling, componentes |
| `npm run test:e2e` | Playwright em modo mock: fluxos de US1–US6 em Chromium, Firefox e WebKit, nas larguras 1440, 1024, 375 e 320 |
| `npm run test:e2e:real` | Playwright contra o backend local (`E2E_API=real`): navegar, abrir projeto, login, upload, gerar narração, publicar |
| `npm run test:contract` | Respostas reais do backend validadas contra os tipos do frontend (campos, enums, ausência de dados privados na visão pública) |
| `npm run test:a11y` | `@axe-core/playwright` em todas as páginas e estados principais: zero violações sérias ou críticas |
| `npm run test:visual` | Capturas lado a lado do protótipo (somente leitura) e da aplicação em 1440, 1024 e 375 px; relatório em `frontend/test-results/visual/` |

## 6. Portões da constituição

| Portão | Como verificar | Resultado esperado |
|--------|----------------|--------------------|
| Visual | `npm run test:visual` + revisão humana do relatório | Só as divergências da tabela de desvios da spec |
| Tokens | `npm run check:tokens` (busca hex, `rgb(`, raio e sombra literais fora de `tokens.css`, `dangerouslySetInnerHTML` e fontes fora de Lexend/Geist Mono) | Zero ocorrências |
| Acessibilidade | `npm run test:a11y` + roteiro de teclado (Tab por todas as ações, `Escape` em diálogos e menu) | Zero sérias/críticas; roteiro completo |
| Performance | `npm run build; npm run preview` + Lighthouse mobile 4G em `/`, `/projetos` e `/projetos/{id}` | LCP ≤ 2,5 s, CLS ≤ 0,1, INP ≤ 200 ms, Performance e Accessibility ≥ 90 |
| Funcional | `npm run test`, `npm run test:e2e`, `npm run test:e2e:real` | Tudo verde |

**Início do vídeo < 3 s (SC-003)**: o teste `video-start` do Playwright mede do clique no play ao
evento `playing` com um vídeo de 200 MB servido pelo backend local, 20 repetições, e registra p95,
navegador, hardware e perfil de rede no relatório. Repetir com rede limitada (4G simulado).
