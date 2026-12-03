# Execução real — T035 (feature 006)

- **Data**: 2026-12-02
- **Comando**: `.\.venv\Scripts\python -m pytest tests/live -m gemini_live -s`
- **Configuração** (sem a chave): `GEMINI_MODEL=gemini-2.5-flash-lite`, `GEMINI_FREE_TIER_CONFIRMED=true`, `GEMINI_VIDEO_UPLOAD_AUTHORIZED=true` (valores que já estavam no `.env` desde a POC 005)
- **Vídeo**: `video/projects/0e07309e-7a90-4c16-9d2a-59151ce67ae1/video.mp4` (41,6 s)
- **Resultado**: `2 passed in 20.81s`

## Troca de modelo

O modelo configurado (`gemini-2.5-flash-lite`) respondeu `MODEL_UNAVAILABLE` para esta chave. O cliente trocou **uma vez** para o próximo da lista de permissão gratuita (`gemini-3.5-flash-lite`), como previsto no research R1. Uma checagem à parte confirmou: `config: gemini-2.5-flash-lite` → `usado: gemini-3.5-flash-lite`, `trocou: True`.

Depois desta execução, a troca passou a ficar registrada em log (`gemini_model_switched from=… to=… reason=…`).

**Recomendação**: no `.env`, trocar para `GEMINI_MODEL=gemini-3.5-flash-lite` (o padrão do `.env.example`), para evitar uma chamada que falha em toda geração.

## test_connection

```
[conexão] modelo=gemini-3.5-flash-lite finish=STOP tempo=1.5s resposta='ok'
```

## test_narrate_reference_video

```
[narração] modelo=gemini-3.5-flash-lite
  etapas=['uploading', 'processing_remote', 'generating', 'validating_response']
  segmentos=6  avisos=['SPEECH_RATE_HIGH' ×3]
  tokens_in=4199  tokens_out=401  tempo=16.9s
  arquivo_remoto_excluido=True  validacao=passed
   0.0–  6.0  Apresentação do aplicativo Midas Park, uma solução para gestão de estacionamento com tela de autenticação para funcionários.
   6.0– 18.0  O usuário realiza o login inserindo suas credenciais cadastradas pelo administrador para acessar o sistema.
  18.0– 21.0  Na tela inicial, o operador visualiza o resumo financeiro e os atalhos de acesso rápido para as principais funcionalidades.
  21.0– 32.0  A seção de histórico permite consultar entradas e saídas registradas por período, detalhando placa, veículo, valores e formas de pagamento.
  32.0– 35.0  O módulo de nova entrada possibilita o registro rápido de veículos informando placa, modelo e tipo de veículo.
  35.0– 41.0  Por fim, o pátio exibe a listagem de veículos estacionados e o painel centraliza os dados atualizados do estacionamento.
```

## Observações

- A validação bloqueante passou. Os 3 avisos de ritmo (trechos de 3 s com 15 a 20 palavras) não bloqueiam e aparecem para o proprietário na revisão (FR-032).
- A etapa `saving` não aparece aqui porque é gravada pelo job, não pelo narrador.
- Esta execução **não** passou pelo banco nem pela interface, porque o Docker estava desligado. O teste de ponta a ponta pela interface (quickstart §4) continua pendente.
