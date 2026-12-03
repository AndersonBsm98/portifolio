# Contrato: API de certificações

Convenções e envelope de erro: [001/rest-api](../../001-portfolio-backend/contracts/rest-api.md) §1.

## Recurso

```json
{
  "id": "uuid",
  "name": "Databricks Certified Data Engineer Associate",
  "issued": "2026-07",
  "credential_url": "https://…",
  "issuer": "Databricks",
  "type": "Certificação profissional"
}
```

`credential_url`, `issuer` e `type` podem ser `null`. Entrada (`POST` e `PUT`): os mesmos campos, sem `id`; campo
desconhecido é recusado. Opcional ausente equivale a `null`. Limites: [data-model](../data-model.md) §1.

## Rotas

| Rota | Acesso | Sucesso | Erros |
|------|--------|---------|-------|
| `GET /certifications` | público | 200, lista ordenada | — |
| `POST /certifications` | Bearer | 201, recurso | 401, 422 |
| `PUT /certifications/{id}` | Bearer | 200, recurso | 401, 404, 422 |
| `DELETE /certifications/{id}` | Bearer | 204 | 401, 404, 422 (id inválido) |

- 401 `UNAUTHORIZED`; 404 `CERTIFICATION_NOT_FOUND`; 422 `VALIDATION_ERROR` com `details[].field` igual ao campo.
- `PUT` nunca cria: id inexistente responde 404.

## Mudança em `/experiences`

`kind` aceita só `work` e `education`; `credential_url` deixa de existir (entrada com ele → 422).

## Interface (`/certificacoes`)

| Situação | Visitante | Proprietário |
|----------|-----------|--------------|
| carregando | skeleton, `aria-busy` | igual |
| lista | cards; "Ver credencial" se houver link | + "Adicionar", "Editar {nome}", "Excluir {nome}" |
| vazia | "Nenhuma certificação cadastrada." | + "Adicionar" |
| erro | aviso e "Tentar de novo" | igual, sem ações |

- Um único diálogo serve para adicionar e editar; a exclusão usa `ConfirmDialog` destrutivo.
- 401 ao salvar: o login abre e o formulário continua preenchido. 404: avisa, fecha e relê a lista.
- Os valores vindos do servidor após gravar são reordenados pela regra do data-model.
- `/experiencia` não exibe certificações nem a categoria no formulário.
