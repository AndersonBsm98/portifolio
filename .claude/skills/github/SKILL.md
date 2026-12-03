---
name: git-push-apos-implementacao
description: Ao final de toda implementação no repositório configurado abaixo, revisa as alterações, faz commit com mensagem clara e envia (push) para o GitHub.
---

# Subir alterações no Git após cada implementação

## Repositório
- **URL (HTTPS):** https://github.com/AndersonBsm98/portifolio.git
- **Branch principal:** main

Antes de qualquer push, confirme que o remoto aponta para essa URL:

```bash
git remote -v
```

- Se não houver remoto `origin`: `git remote add origin https://github.com/COLE_AQUI_A_URL.git`
- Se o `origin` apontar para outra URL: avise o usuário e não faça o push.

## Quando executar
- Somente depois que a implementação estiver concluída e verificada (testes, build ou lint do projeto, quando existirem, passando).
- Se algo falhou ou ficou pela metade, não faça o push: avise o usuário o que falta.

## Passo a passo
1. **Conferir o estado**: `git status` e `git diff --stat`. Confirme a branch atual com `git branch --show-current`.
2. **Proteger segredos**: nunca adicione `.env`, chaves de API, tokens, credenciais ou arquivos grandes/gerados (`node_modules`, builds, dumps). Se aparecerem como alterados, verifique o `.gitignore` e deixe-os de fora. Em caso de dúvida, pergunte antes.
3. **Adicionar só o que pertence à implementação**: use `git add` com caminhos específicos quando houver arquivos não relacionados.
4. **Commit com mensagem clara** (Conventional Commits, em português):
   - `feat:` nova funcionalidade
   - `fix:` correção
   - `refactor:` refatoração
   - `docs:` documentação ou specs (SDD)
   - `chore:` configuração e manutenção

   Assunto com até ~72 caracteres, no imperativo. Se a mudança for grande, adicione um corpo explicando o porquê.
5. **Push**: `git push` para a branch atual (use `git push -u origin <branch>` se ainda não houver upstream).
   - Se estiver na branch principal e o projeto usar fluxo de branches, crie uma branch (`feat/...`, `fix/...`) antes do commit e faça o push dela.
   - Se o push for rejeitado por divergência, faça `git pull --rebase`, resolva conflitos com cuidado e tente de novo.
6. **Confirmar**: rode `git status` e `git log -1` e informe a branch, o hash e a mensagem do commit enviado.

## Regras
- Um commit por implementação coesa; não misture assuntos diferentes.
- Nunca reescreva o histórico já publicado nem use `--force` sem pedido explícito.
- Se o remoto não estiver configurado ou a autenticação falhar, diga isso claramente e não tente contornar.
- Ao final, resuma em uma ou duas linhas o que foi enviado.