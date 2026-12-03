# Validação (2026-12-02)

| Item | Resultado |
|------|-----------|
| Backend, Postgres descartável | 341 passam, 5 falham: as mesmas da linha de base |
| Migração 0005 | todos os cenários do quickstart passam |
| Vitest / tsc / tokens / content | 240 passam / ok / ok / ok |
| Playwright + axe, Chromium, build mock | 106 passam, 1 falha (abaixo) |
| Firefox e WebKit | **não executados**: navegadores não instalados |
| Navegador contra backend real | **não executado** |
| Sem rolagem horizontal | 1440, 1024, 375 e 320 px |
| Lighthouse móvel `/certificacoes` | Performance 92–93, A11y 94, CLS 0; **LCP 3,1–3,2 s (meta 2,5 s não atingida)**; `/habilidades`, sem API, mede 2,8 s |
| Portão visual (T038) | **parcial**: capturas em img/, sem comparação completa com o protótipo |

Falha: `us4-gerenciar` "3 e 4" é corrida do teste (recarrega antes do segundo salvamento terminar). Com espera de
1,5 s antes de recarregar, passa 4/4. Teste não alterado: fora do escopo da 007.

Lighthouse também aponta `button-name` no botão do topo, em toda página (anterior à 007).
