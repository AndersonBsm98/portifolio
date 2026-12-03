# Research: Narração explicativa (feature 008)

Fontes externas, consultadas em 2026-12-02 (com redirecionamento de ai.google.dev para aistudio.google.com/docs):
[vídeo](https://aistudio.google.com/docs/video-understanding?generate-content=true) ·
[saída estruturada](https://aistudio.google.com/docs/structured-output) ·
[resolução de mídia](https://aistudio.google.com/docs/media-resolution) ·
[raciocínio](https://aistudio.google.com/docs/thinking).

## R1. Como analisar o vídeo antes de narrar

- **Decision**: uma chamada. O JSON traz `scenes` (início, fim, o que aparece) e depois `segments`. As cenas não são salvas, exibidas nem registradas em log.
- **Rationale**: obriga o modelo a observar antes de escrever (FR-001 a FR-004), gasta uma geração por pedido (FR-020) e mantém as etapas atuais.
- **Alternatives considered**: duas chamadas (o dobro da cota, mais um ponto de falha); só instrução no prompt (não garante a análise); modo `AGENTIC` de vídeo, que o `gemini-3.5-flash-lite` suporta (amostragem e custo menos previsíveis; fica como opção se a qualidade não bastar).
- **Limite conhecido**: a documentação lida não garante que a ordem das chaves siga o esquema. Por isso a ordem também é pedida no texto, e `scenes` não é exigida na validação.

## R2. Raciocínio do modelo

- **Decision**: `thinking_level = MEDIUM`, só no `gemini-3.5-flash-lite`.
- **Rationale**: o padrão desse modelo é `minimal`, quase desligado; `medium` é aceito. Ligar cena, contexto e direcionamento exige raciocínio.
- **Alternatives considered**: `high` (mais demora e tokens, a avaliar se preciso); aplicar a todos os modelos da lista (suporte não confirmado nos demais).

## R3. Detalhe da imagem e quadros por segundo

- **Decision**: `media_resolution = HIGH` para vídeos de até 300 s no `gemini-3.5-flash-lite`; padrão nos demais casos. Manter 1 quadro por segundo.
- **Rationale**: o padrão usa 70 tokens por quadro e `HIGH` usa 280, o que ajuda a ler telas. Com 25 tokens/s de áudio, 300 s dão cerca de 92 mil tokens e 600 s dariam 183 mil. O limite evita arriscar a cota por minuto, cujo valor não foi confirmado.
- **Evidência**: a execução da 006 usou 4.199 tokens de entrada em 41,6 s, coerente com 95 tokens/s mais o texto.
- **Observação**: a página de vídeo traz outros números (66 e 258 por quadro). O consumo real será registrado na validação.
- **Alternatives considered**: mais quadros por segundo (as cenas do vídeo de referência duram 2 s ou mais).

## R4. Direcionamento

- **Decision**: o texto continua entre marcadores e depois do contexto. A frase de fechamento passa a dizer o que ele controla (foco, público, tom, profundidade, vocabulário, destaque, omissão) e o que não altera. Marcadores dentro do texto do proprietário são neutralizados.
- **Rationale**: hoje ele é só "informação", sem efeito definido, e um `DIRECIONAMENTO>>>` no texto poderia fechar o bloco.
- **Alternatives considered**: colocá-lo na instrução de sistema (viola o Princípio VII).

## R5. Precedência entre as fontes

- **Decision**: regras fixas > vídeo (o que aparece) > direcionamento (o que enfatizar e fatos complementares) > contexto cadastrado.
- **Rationale**: resolve os conflitos previstos na US2 e na US3 com uma ordem única.

## R6. Ritmo da fala

- **Decision**: pedir no máximo 2,5 palavras por segundo, com exemplos de orçamento (4 s → 10 palavras; 6 s → 15; 10 s → 25), trechos de pelo menos 4 s e junção de cenas rápidas.
- **Rationale**: na execução real da 006, 3 de 6 trechos passaram do limite, todos por trechos curtos com texto longo. A meta é 90% dentro do ritmo (SC-007).
- **Alternatives considered**: bloquear trechos densos (contraria o FR-021 da 006); segunda chamada de reescrita (gasta cota).

## R7. Limite de saída

- **Decision**: subir `MAX_OUTPUT_TOKENS` de 8.192 para 32.768.
- **Rationale**: raciocínio e cenas usam o mesmo limite da narração.

## R8. Troca de modelo

- **Decision**: montar a configuração a partir do modelo em uso a cada tentativa. `GeminiClient.generate` passa a aceitar uma função `modelo → configuração`, além do objeto atual.
- **Rationale**: a troca por `MODEL_UNAVAILABLE` acontece dentro do cliente, e o substituto pode não aceitar R2 e R3.

## R9. Como comparar (FR-023)

- **Decision**: `narration_compare.py --label antes|depois` gera três condições sem gravar no projeto, 6 gerações no total. Escreve um relatório com as condições embaralhadas e o gabarito em arquivo separado. Reutiliza funções de `narration_ab.py`.
- **Rationale**: permite a avaliação às cegas (SC-004) e mede a linha de base com o código real, sem manter o prompt antigo.
- **Alternatives considered**: manter o `gemini-v1` no código (código morto); estender o relatório A/B da 006 (mistura registros de features).
