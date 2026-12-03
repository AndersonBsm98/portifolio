# Implementation Plan: Narração explicativa a partir do conteúdo do vídeo

**Branch**: `008-video-explainer-narration` (o projeto não é um repositório git) | **Date**: 2026-12-02 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/008-video-explainer-narration/spec.md`

## Summary

A IA passa a explicar o que o vídeo mostra, conduzida pelo direcionamento do proprietário. A mudança fica em três arquivos de `backend/app/integrations/ai/`, sem banco, API ou frontend:

1. **Prompt `gemini-v2`**: o vídeo é a fonte principal, a narração é explicativa e o direcionamento tem efeito definido.
2. **Análise antes da narração, na mesma chamada**: a resposta traz primeiro as cenas (`scenes`) e depois os trechos (`segments`). As cenas são descartadas.
3. **Percepção melhor do vídeo**: raciocínio `medium` (hoje `minimal`, o padrão do modelo) e mais detalhe por quadro em vídeos de até 300 s.

A comparação com a narração atual usa um script manual e avaliação humana.

## Technical Context

**Language/Version**: Python 3.13 (venv em `backend/.venv`)

**Primary Dependencies**: FastAPI, SQLAlchemy e google-genai (>=3.6,<4), já instaladas. Nenhuma dependência nova.

**Storage**: PostgreSQL existente, sem migração. Vídeos no storage local.

**Testing**: pytest. Chamadas reais só com `-m gemini_live` ou pelo script manual.

**Target Platform**: backend FastAPI (Windows local hoje)

**Project Type**: web application (backend + frontend); só o backend muda

**Performance Goals**: terminar dentro de `AI_JOB_TIMEOUT_SECONDS` (900 s) e `GEMINI_TIMEOUT_SECONDS` (300 s). Referência atual: 16,9 s para um vídeo de 41,6 s.

**Constraints**: plano gratuito; uma geração por solicitação; MP4 até 600 s; mesmo documento de narração

**Scale/Scope**: 3 arquivos de produção, 1 script, testes existentes ajustados. Um vídeo real de referência.

## Constitution Check

*GATE: avaliado antes da Phase 0 e de novo depois da Phase 1.*

| Princípio | Como é atendido | Status |
|---|---|---|
| I. Fidelidade ao design | Nenhuma tela muda | ✅ |
| II. Tokens e componentes | Nenhum componente muda | ✅ |
| III. Luxo com propósito | Não se aplica | ✅ |
| IV. Acessibilidade | Interface inalterada; narração segue em pt-BR | ✅ |
| V. Performance | Páginas públicas inalteradas; a geração segue em segundo plano, com etapas reais | ✅ |
| VI. Conteúdo separado | Segmentos seguem como fonte única; a análise não é salva; narrações existentes intactas até regerar e aprovar; cliques não são narrados | ✅ |
| VII. Estúdio seguro e IA supervisionada | Prompt fixo e versionado; direcionamento delimitado como dado, com o fechamento neutralizado; regras fixas por último; aprovação obrigatória; chave só no servidor | ✅ |
| Dependências | Nenhuma nova | ✅ |

**Reavaliação pós-design**: sem violações.

## Project Structure

### Documentation (this feature)

```text
specs/008-video-explainer-narration/
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/
│   └── narration-prompt.md   # prompt v2, pedido e resposta
├── checklists/requirements.md
├── validation/               # criada na execução: direcionamentos e relatórios
└── tasks.md                  # /speckit-tasks
```

### Source Code (repository root)

```text
backend/
├── app/integrations/ai/
│   ├── prompts.py            # prompt v2, bloco de direcionamento, versão
│   ├── narration.py          # esquema com scenes, format_instruction com ritmo
│   └── gemini.py             # configuração por modelo, limite de saída
├── scripts/
│   ├── narration_ab.py       # inalterado; funções reutilizadas
│   └── narration_compare.py  # NOVO: 3 condições, antes/depois, avaliação às cegas
└── tests/
    ├── test_prompts.py       # v2
    ├── test_gemini.py        # configuração e troca de modelo
    └── test_narration_rules.py  # scenes toleradas e descartadas
```

**Structure Decision**: alterar os módulos existentes. `jobs.py`, `base.py`, `repository.py`, rotas, schemas, migrações e frontend não mudam.

## Ordem de implementação

1. **Linha de base primeiro**: criar `narration_compare.py` e rodá-lo com o código atual. Depois da mudança, o `gemini-v1` deixa de existir no código.
2. **US1 + US3**: prompt v2, `scenes`, ritmo e configuração por modelo.
3. **US2**: bloco de direcionamento.
4. **Validação**: rodar o script de novo e fazer a avaliação humana.

Se o passo 1 não puder rodar (banco ou chave indisponível), parar antes do passo 2 ou obter o aval do proprietário para comparar só com `specs/006-gemini-narration-integration/validation/live-run.md`, que cobre apenas a condição sem direcionamento.

## Riscos

| Risco | Tratamento |
|---|---|
| A API recusar `media_resolution` ou `thinking_level` | Conferir na primeira chamada real. Se recusar, remover só o ajuste recusado |
| Cota de tokens por minuto em vídeos longos | Detalhe alto só até 300 s; `RATE_LIMITED` já é tratado |
| Raciocínio e cenas truncarem a saída | Limite de 32.768 tokens; `TRUNCATED` já é tratado |
| O modelo devolver os trechos antes das cenas | Ordem pedida no esquema e no texto; a resposta é aceita de qualquer modo |
| Invenção ou dado sensível narrado | Regras no prompt e aprovação humana; não há detecção automática |

## Complexity Tracking

Sem violações.
