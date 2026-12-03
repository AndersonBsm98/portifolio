"""Gravação segura dos resultados e relatório da POC 005 (Gemini direto).

Regerar o relatório sem chamar a API:  python -m tests.gemini.report   (em backend/)
"""

from __future__ import annotations

import json
from pathlib import Path

from tests.gemini import settings as gem_settings
from tests.openrouter import settings as or_settings
from tests.openrouter.report import (CRITERIA, CRITERIA_LABELS, UNAVAILABLE, assert_no_secret,  # noqa: F401
                                     evaluate_human, fmt, human_template, say)

COST_UNAVAILABLE = "indisponível (a API não informa)"
RECOMMENDATIONS = {
    "viavel": "Viável — recomenda-se abrir uma nova especificação para integrar o Gemini oficialmente.",
    "viavel_com_ressalvas": "Viável com ressalvas — integrar somente após tratar as limitações listadas.",
    "nao_viavel": "Não viável — manter o Ollama local como provedor de IA.",
}
SECTION_TITLES = (
    "## 1. Resumo", "## 2. Configuração e modelo", "## 3. Plano gratuito e custo", "## 4. Vídeo",
    "## 5. Arquivo remoto", "## 6. Métricas", "## 7. Validações automáticas", "## 8. Narração gerada",
    "## 9. Avaliação humana", "## 10. Erros encontrados", "## 11. Limitações identificadas",
    "## 12. Pontos positivos e negativos", "## 13. Comparação com a POC 004 (OpenRouter)",
    "## 14. Critérios de aceite da spec", "## 15. Recomendação final",
)
PRIVACY_NOTICE = ("⚠️ No plano gratuito, o Google pode usar o conteúdo enviado (prompts, vídeo e respostas) para "
                  "melhorar os produtos dele. Só envie vídeos sem dados confidenciais, pessoais sensíveis ou "
                  "credenciais.")


# ------------------------------------------------------------------ gravação

def _secret() -> str:
    try:
        return gem_settings.load_settings().api_key
    except Exception:  # configuração inválida não pode impedir a gravação de quem passa secret explícito
        return ""


def write_text(name: str, text: str, secret: str | None = None) -> Path:
    assert_no_secret(text, _secret() if secret is None else secret)
    path = gem_settings.results_dir() / name
    path.write_text(text, encoding="utf-8")
    return path


def write_json(name: str, data, secret: str | None = None) -> Path:
    return write_text(name, json.dumps(data, ensure_ascii=False, indent=2, default=str) + "\n", secret)


def read_json(name: str, directory: Path | None = None) -> dict | None:
    path = (directory or gem_settings.results_dir()) / name
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None


def ensure_human_template() -> Path:
    path = gem_settings.results_dir() / "avaliacao_humana.json"
    if not path.exists():
        write_json("avaliacao_humana.json", human_template(), secret="")
    return path


# ------------------------------------------------------------------ helpers

def _table(headers: list[str], rows: list[list]) -> str:
    def cell(value) -> str:
        return fmt(value).replace("|", "\\|").replace("\n", " ")
    lines = ["| " + " | ".join(headers) + " |", "|" + "|".join("---" for _ in headers) + "|"]
    lines += ["| " + " | ".join(cell(v) for v in row) + " |" for row in rows]
    return "\n".join(lines)


def _sum(calls: list[dict], key: str) -> str:
    answered = [c for c in calls if c.get("status_code") == 200]
    if not answered or any(c.get(key) is None for c in answered):
        return UNAVAILABLE
    return fmt(sum(c[key] for c in answered))


def _all_calls(connection: dict | None, raw: dict | None) -> list[dict]:
    return list((connection or {}).get("calls") or []) + list((raw or {}).get("calls") or [])


def _errors(connection, raw, narracao) -> list[str]:
    found = []
    for origin, data in (("Etapa 1", connection), ("Etapas 2/3", raw)):
        error = (data or {}).get("error")
        if error:
            found.append(f"{origin}: `{error.get('code')}` — {error.get('message')}"
                         + (f" ({error.get('detail')})" if error.get("detail") else ""))
        for finding in (data or {}).get("findings") or []:
            found.append(f"{origin} (achado): {finding}")
    for call in _all_calls(connection, raw):
        err = call.get("error")
        if err:
            found.append(f"Requisição `{call.get('purpose')}` (tentativa {call.get('attempt')}): `{err.get('code')}`"
                         + (f" — {err.get('detail')}" if err.get("detail") else ""))
    remote = (raw or {}).get("remote_file") or {}
    if remote.get("delete_error"):
        found.append(f"Arquivo remoto `{remote.get('name')}`: {remote['delete_error']}")
    for check in ((narracao or {}).get("validation") or {}).get("checks") or []:
        if not check.get("passed") and check.get("severity") == "blocking":
            found.append(f"Validação `{check.get('rule')}`: {check.get('message')}")
    return found


def comparison_004(directory: Path | None = None) -> dict:
    """Situação da POC 004, lida (só leitura) de tests/openrouter/results/."""
    directory = directory or (or_settings.POC_DIR / "results")
    conn = read_json("connection.json", directory)
    narr = read_json("narracao.json", directory)
    if conn is None:
        return {"executed": False}
    error = conn.get("error") or {}
    return {
        "executed": True,
        "ok": bool(conn.get("ok")),
        "model": (conn.get("model") or {}).get("id") or conn.get("requested_model"),
        "error_code": error.get("code"),
        "error_detail": (error.get("detail") or "")[:300] or None,
        "narration": narr is not None and (narr.get("narration") is not None),
        "validation": ((narr or {}).get("validation") or {}).get("status"),
    }


def _acceptance(connection, raw, narracao, human_eval, calls) -> list[tuple[str, str, str]]:
    def mark(value):
        return "⏳" if value is None else ("✅" if value else "❌")

    model = (connection or {}).get("model") or {}
    text = (connection or {}).get("text_test") or {}
    gen_calls = [c for c in calls if c.get("kind") == "generation"]
    auth = None if not connection else any(c.get("status_code") == 200 for c in _all_calls(connection, None))
    if connection and not auth and ((connection.get("error") or {}).get("code") in ("KEY_INVALID", "KEY_MISSING")):
        auth = False
    model_ok = None if not connection else bool(connection.get("ok") and model.get("used"))
    text_ok = None if not connection else bool(text.get("response"))
    video = (raw or {}).get("video") or {}
    remote = (raw or {}).get("remote_file") or {}
    responded = bool((raw or {}).get("responses"))
    validation = (narracao or {}).get("validation") or {}
    checks: dict = {}
    for c in validation.get("checks") or []:
        if c.get("severity") == "blocking":
            checks[c.get("rule")] = checks.get(c.get("rule"), True) and bool(c.get("passed"))
    narr = (narracao or {}).get("narration")
    coherent = None if human_eval["estado"] == "pendente" else human_eval["estado"] == "aprovada"
    raw_exists = (gem_settings.results_dir() / "raw_response.json").is_file() if raw else None
    narr_exists = (gem_settings.results_dir() / "narracao.json").is_file() if narracao else None
    has_time = None if not gen_calls else all(c.get("elapsed_seconds") is not None for c in gen_calls)
    has_tokens = None if not gen_calls else any(c.get("prompt_tokens") is not None for c in gen_calls)
    error_codes = {c["error"].get("code") for c in calls if c.get("error")}
    error_codes |= {d["error"].get("code") for d in (connection, raw) if d and d.get("error")}
    declared = bool(((connection or {}).get("free_tier") or {}).get("declared_by_owner"))
    free = None if not gen_calls else (declared and "BILLING_REQUIRED" not in error_codes)
    used_models = {c.get("model") for c in gen_calls if c.get("model")}
    allow = set(model.get("free_video_allowlist") or [])
    from tests.gemini.client import _model_base  # import local para evitar ciclo
    no_paid = None if not gen_calls else all(_model_base(m) in allow for m in used_models) and declared
    deleted = None if not raw else (True if remote.get("name") is None and not responded else remote.get("deleted"))
    return [
        ("A autenticação com o Gemini funcionar.", mark(auth), "connection.json › calls[].status_code"),
        ("Um modelo multimodal gratuito estiver disponível.", mark(model_ok),
         f"connection.json › model.used = {model.get('used') or UNAVAILABLE}"),
        ("O teste textual retornar uma resposta válida.", mark(text_ok), "connection.json › text_test.response"),
        ("O vídeo real for localizado e utilizado.", mark(bool(video.get("exists")) if raw else None),
         f"raw_response.json › video.path = {video.get('path') or UNAVAILABLE}"),
        ("O upload do vídeo for realizado com sucesso.", mark(bool(remote.get("name")) if raw else None),
         f"raw_response.json › remote_file.name = {remote.get('name') or UNAVAILABLE}"),
        ("O processamento do vídeo for concluído.", mark(remote.get("final_state") == "ACTIVE" if raw else None),
         f"raw_response.json › remote_file.final_state = {remote.get('final_state') or UNAVAILABLE}"),
        ("A inteligência artificial interpretar o conteúdo visual.",
         mark(coherent if coherent is not None else (None if responded or not raw else False)),
         "avaliacao_humana.json (a resposta automática sozinha não prova interpretação visual)"),
        ("A narração for gerada em português do Brasil.",
         mark(checks.get("language_pt_br") if narracao else None), "narracao.json › validation › language_pt_br"),
        ("A resposta possuir um JSON válido.", mark(checks.get("json_valid") if narracao else None),
         "narracao.json › validation › json_valid"),
        ("Os timestamps estiverem dentro da duração real do vídeo.",
         mark(checks.get("within_duration") if narracao and narr else (False if narracao else None)),
         "narracao.json › validation › within_duration"),
        ("A narração apresentar coerência com o conteúdo visual.", mark(coherent), "avaliacao_humana.json"),
        ("O resultado original da API for armazenado.", mark(raw_exists), "results/raw_response.json"),
        ("A narração estruturada for armazenada.", mark(narr_exists), "results/narracao.json"),
        ("O tempo de processamento for registrado.", mark(has_time), "calls[].elapsed_seconds e raw › timings"),
        ("O consumo de tokens for registrado quando disponível.", mark(has_tokens), "calls[].prompt_tokens"),
        ("A utilização ocorrer dentro do plano gratuito.", mark(free),
         "declarado pelo proprietário (GEMINI_FREE_TIER_CONFIRMED), não verificado pela API; sem BILLING_REQUIRED"),
        ("Nenhum modelo pago for utilizado.", mark(no_paid),
         f"modelos usados {sorted(used_models) or UNAVAILABLE} ⊂ lista de Flash-Lite gratuitos"),
        ("O arquivo remoto for removido após o teste, quando aplicável.", mark(deleted),
         "raw_response.json › remote_file.deleted"),
        ("O relatório técnico for gerado.", "✅", "results/relatorio.md"),
        ("Nenhuma funcionalidade existente for impactada.", "⏳",
         "confirmar com a suíte padrão do backend (Docker do banco de testes ligado)"),
    ]


# ------------------------------------------------------------------ relatório

def render_report(connection: dict | None, raw: dict | None, narracao: dict | None, human: dict | None,
                  config: dict, cmp004: dict | None = None) -> str:
    human_eval = evaluate_human(human)
    cmp004 = cmp004 if cmp004 is not None else {"executed": False}
    calls = _all_calls(connection, raw)
    gen_calls = [c for c in calls if c.get("kind") == "generation"]
    model = (connection or {}).get("model") or {}
    text = (connection or {}).get("text_test") or {}
    video = (raw or {}).get("video") or {}
    remote = (raw or {}).get("remote_file") or {}
    timings = (raw or {}).get("timings") or {}
    validation = (narracao or {}).get("validation") or {}
    narr = (narracao or {}).get("narration") or {}
    errors = _errors(connection, raw, narracao)
    free_tier = (connection or {}).get("free_tier") or {}
    out: list[str] = ["# Relatório — POC 005: narração de vídeo com a API do Google Gemini (direto)", ""]

    # 1
    if not connection:
        result = "Etapa 1 não executada."
    elif not connection.get("ok"):
        result = f"Etapa 1 falhou: `{(connection.get('error') or {}).get('code')}`."
    elif not raw:
        result = "Etapa 1 concluída; etapas 2 e 3 não executadas."
    elif raw.get("error"):
        result = f"Etapas 2/3 com erro: `{raw['error'].get('code')}`."
    else:
        result = f"Narração gerada; validação automática: **{validation.get('status', UNAVAILABLE)}**."
    out += [SECTION_TITLES[0], "", f"- Resultado: {result}",
            f"- Modelo usado: `{model.get('used') or UNAVAILABLE}`" + (" (após troca automática)" if model.get("switched") else ""),
            f"- Avaliação humana: **{human_eval['estado']}**" + (f" (média {human_eval['media']})" if human_eval["media"] else ""),
            f"- Custo: {COST_UNAVAILABLE}", ""]

    # 2
    out += [SECTION_TITLES[1], "",
            "- Provedor: Google Gemini API (direto, SDK `google-genai`, sem OpenRouter)",
            f"- Modelo solicitado: `{model.get('requested') or config.get('GEMINI_MODEL')}`",
            f"- **Modelo usado**: `{model.get('used') or UNAVAILABLE}` — versão {fmt(model.get('version'))}; "
            f"`model_version` da resposta: {fmt(text.get('model_version'))}"]
    if model.get("switched"):
        out.append(f"- **⚠️ Troca automática de modelo (única)**: motivo `{model.get('switch_reason')}`; "
                   f"candidatos encontrados: {model.get('candidates') or UNAVAILABLE}")
    else:
        out.append("- Troca de modelo: não")
    out += [f"- Limites: entrada {fmt(model.get('input_token_limit'))} tokens, saída "
            f"{fmt(model.get('output_token_limit'))} tokens; vídeo máximo estimado "
            f"{fmt(model.get('max_video_seconds'), ' s')} (≈ 300 tokens/s, 80% do limite)",
            f"- Estratégia: {(raw or {}).get('strategy') or UNAVAILABLE} (vídeo direto pela Files API; sem frames)",
            f"- Saída estruturada (`response_json_schema`): {config.get('GEMINI_STRUCTURED_OUTPUT')}",
            f"- Tempo limite: {config.get('GEMINI_TIMEOUT_SECONDS')} s; máximo de tokens de saída: "
            f"{config.get('GEMINI_MAX_OUTPUT_TOKENS')}; chave: {config.get('GEMINI_API_KEY')}", ""]

    # 3
    declared = free_tier.get("declared_by_owner")
    out += [SECTION_TITLES[2], "",
            "- Plano gratuito: " + ("declarado pelo proprietário (`GEMINI_FREE_TIER_CONFIRMED=true`)" if declared
                                    else "**não declarado** (`GEMINI_FREE_TIER_CONFIRMED` ≠ true)"),
            "- Verificação pela API: não detectável pela API (o Gemini não informa faturamento nem custo; "
            "`traffic_type` não distingue gratuito de pago)",
            f"- Custo: **{COST_UNAVAILABLE}**",
            "- `traffic_type` registrado: " + fmt(", ".join(sorted({c.get('traffic_type') for c in gen_calls
                                                                       if c.get('traffic_type')})) or None),
            f"- {PRIVACY_NOTICE}", ""]

    # 4
    out += [SECTION_TITLES[3], ""]
    if video:
        out += [f"- Caminho: `{video.get('path')}`", f"- Duração real: {fmt(video.get('duration_seconds'), ' s')}",
                f"- Tamanho: {fmt(video.get('size_bytes'), ' bytes')}",
                f"- Resolução: {fmt(video.get('width'))}×{fmt(video.get('height'))}; codec {fmt(video.get('codec'))}",
                f"- Áudio no arquivo: {fmt(video.get('has_audio'))}; áudio enviado: {fmt(video.get('audio_sent'))}",
                f"- Vídeo original preservado (data e tamanho): {fmt((raw or {}).get('original_untouched'))}", ""]
    else:
        out += ["Etapa 2 não executada.", ""]

    # 5
    out += [SECTION_TITLES[4], ""]
    if remote:
        states = " → ".join(f"{s.get('state')}@{s.get('at_seconds')}s" for s in remote.get("states") or [])
        out += [f"- Nome: `{fmt(remote.get('name'))}` (display `{fmt(remote.get('display_name'))}`)",
                f"- Estados: {states or UNAVAILABLE}; final: {fmt(remote.get('final_state'))}",
                f"- Upload: {fmt(remote.get('upload_seconds'), ' s')}; processamento: "
                f"{fmt(remote.get('processing_seconds'), ' s')}; expira em {fmt(remote.get('expiration_time'))}",
                f"- Excluído: {fmt(remote.get('deleted'))}" + (f" — {remote['delete_error']}" if remote.get("delete_error") else ""),
                ""]
    else:
        out += ["Nenhum arquivo remoto criado.", ""]

    # 6
    rows = [[c.get("kind"), c.get("purpose"), c.get("attempt"), c.get("model"), c.get("status_code"),
             c.get("elapsed_seconds"), c.get("prompt_tokens"), c.get("output_tokens"), c.get("thoughts_tokens"),
             c.get("total_tokens"), c.get("finish_reason"), (c.get("error") or {}).get("code")] for c in calls]
    by_mod: dict[str, int] = {}
    for c in gen_calls:
        for k, v in (c.get("prompt_tokens_by_modality") or {}).items():
            if v is not None:
                by_mod[k] = by_mod.get(k, 0) + v
    kinds = {k: sum(1 for c in calls if c.get("kind") == k) for k in ("metadata", "file", "generation")}
    out += [SECTION_TITLES[5], "",
            _table(["tipo", "finalidade", "tent.", "modelo", "HTTP", "tempo (s)", "entrada", "saída", "raciocínio",
                    "total", "finish", "erro"], rows) if rows else "Nenhuma requisição registrada.", "",
            f"- Tempos: teste de texto {fmt(text.get('elapsed_seconds'), ' s')}; upload "
            f"{fmt(timings.get('upload_seconds'), ' s')}; processamento {fmt(timings.get('processing_seconds'), ' s')}; "
            f"geração {fmt(timings.get('generation_seconds'), ' s')}; total da etapa 2/3 {fmt(timings.get('total_seconds'), ' s')}",
            f"- Tokens das gerações respondidas: entrada {_sum(gen_calls, 'prompt_tokens')}, saída "
            f"{_sum(gen_calls, 'output_tokens')}, raciocínio {_sum(gen_calls, 'thoughts_tokens')}, total "
            f"{_sum(gen_calls, 'total_tokens')}",
            f"- Entrada por modalidade: {', '.join(f'{k} {v}' for k, v in by_mod.items()) or UNAVAILABLE}",
            f"- Requisições por tipo: metadados {kinds['metadata']}, arquivos {kinds['file']}, "
            f"gerações {kinds['generation']} (máximo 3)",
            f"- Custo: {COST_UNAVAILABLE}", ""]

    # 7
    out += [SECTION_TITLES[6], ""]
    if validation.get("checks"):
        out += [f"Status: **{validation.get('status')}** (extração do JSON: "
                f"`{(narracao or {}).get('extraction', UNAVAILABLE)}`)", "",
                _table(["regra", "ok", "severidade", "detalhe"],
                       [[c.get("rule"), "✅" if c.get("passed") else ("⚠️" if c.get("severity") == "warning" else "❌"),
                         c.get("severity"), c.get("message")] for c in validation["checks"]]), ""]
    else:
        out += ["Não executadas.", ""]

    # 8
    out += [SECTION_TITLES[7], ""]
    segs = (narracao or {}).get("segments_enriched") or []
    if segs:
        out += [f"Duração declarada: {fmt(narr.get('duration_seconds'), ' s')}; idioma: {fmt(narr.get('language'))}",
                "", _table(["#", "início", "fim", "palavras", "palavras/s", "texto"],
                           [[s.get("index"), s.get("start"), s.get("end"), s.get("word_count"),
                             s.get("words_per_second"), s.get("text")] for s in segs]), ""]
    else:
        out += ["Nenhuma narração gerada.", ""]

    # 9
    out += [SECTION_TITLES[8], ""]
    out += [f"- {CRITERIA_LABELS[k]}: {fmt(human_eval['notas'].get(k))}"
            + (f" — {((human or {}).get('criterios') or {}).get(k, {}).get('comentario')}"
               if ((human or {}).get("criterios") or {}).get(k, {}).get("comentario") else "") for k in CRITERIA]
    out += [f"- Estado: **{human_eval['estado']}** (aprovada se média ≥ 4 e ausência de invenções = 5)",
            "- Preencha `results/avaliacao_humana.json` e rode `python -m tests.gemini.report`." if
            human_eval["estado"] == "pendente" else f"- Observações: {fmt((human or {}).get('observacoes'))}", ""]

    # 10
    out += [SECTION_TITLES[9], ""] + ([f"- {e}" for e in errors] or ["Nenhum."]) + [""]

    # 11
    limits = [
        "Gratuidade e custo não são verificáveis pela API; dependem da declaração do proprietário.",
        "`gemini-2.5-flash-lite` tem acesso restrito a quem já usava o modelo; chaves novas exigem troca.",
        "Cotas por projeto (RPM/TPM/RPD) só aparecem em aistudio.google.com/rate-limit.",
        "Vídeo amostrado a 1 frame/s: ações rápidas entre frames podem não ser percebidas.",
        "Timestamps em MM:SS (resolução de 1 s).",
        "No plano gratuito o conteúdo enviado pode ser usado pelo Google.",
        "A POC importa módulos da POC 004 (acoplamento entre pastas experimentais).",
    ]
    if model.get("max_video_seconds"):
        limits.append(f"Duração máxima estimada por chamada: ~{model['max_video_seconds']:g} s de vídeo.")
    out += [SECTION_TITLES[10], ""] + [f"- {x}" for x in limits] + [""]

    # 12
    pos, neg = [], []
    if connection and connection.get("ok"):
        pos.append("Conexão direta com o Gemini sem intermediário; erros com códigos e mensagens claras.")
    if remote.get("final_state") == "ACTIVE":
        pos.append("Vídeo inteiro (imagem + áudio) aceito pela Files API, sem extração manual de frames.")
    if validation.get("status") == "passed":
        pos.append("Narração estruturada passou nas validações automáticas bloqueantes.")
    if (narracao or {}).get("extraction") == "direct":
        pos.append("JSON veio direto da saída estruturada, sem limpeza.")
    if model.get("switched"):
        neg.append("O modelo configurado não estava disponível; foi preciso trocar automaticamente.")
    if validation.get("status") == "failed":
        neg.append("A narração reprovou em validações automáticas bloqueantes.")
    if errors:
        neg.append(f"{len(errors)} erro(s)/achado(s) registrados (seção 10).")
    neg.append("Custo e gratuidade não são informados pela API.")
    out += [SECTION_TITLES[11], "", "**Positivos**", ""] + ([f"- {p}" for p in pos] or ["- Nenhum observado."]) + \
           ["", "**Negativos**", ""] + [f"- {n}" for n in neg] + [""]

    # 13
    out += [SECTION_TITLES[12], ""]
    if not cmp004.get("executed"):
        out += ["POC 004: não executada (sem `tests/openrouter/results/connection.json`).", ""]
    else:
        stage1 = "ok" if cmp004.get("ok") else f"falhou (`{cmp004.get('error_code')}`)"
        out += [_table(["", "POC 004 (OpenRouter + Gemma :free)", "POC 005 (Gemini direto)"], [
            ["Modelo", cmp004.get("model"), model.get("used")],
            ["Etapa 1 (texto)", stage1, "ok" if (connection or {}).get("ok") else
             (f"falhou (`{((connection or {}).get('error') or {}).get('code')}`)" if connection else "não executada")],
            ["Narração gerada", "sim" if cmp004.get("narration") else "não", "sim" if narr else "não"],
            ["Validação automática", cmp004.get("validation"), validation.get("status")],
        ]), ""]
        if cmp004.get("error_detail"):
            out += [f"Detalhe do erro da 004: {cmp004['error_detail']}", ""]

    # 14
    out += [SECTION_TITLES[13], "", _table(["#", "critério", "status", "evidência"],
                                           [[i + 1, c, s, e] for i, (c, s, e) in
                                            enumerate(_acceptance(connection, raw, narracao, human_eval, calls))]), ""]

    # 15
    out += [SECTION_TITLES[14], ""]
    if human_eval["estado"] == "pendente":
        out += ["**Pendente de avaliação humana** — a recomendação só é emitida depois das 4 notas.", ""]
    else:
        rec = (human or {}).get("recomendacao")
        out += [f"**{RECOMMENDATIONS.get(rec, 'Recomendação do avaliador não informada.')}**", "", "Fundamentação:",
                f"- Avaliação humana {human_eval['estado']} (média {human_eval['media']}; ausência de invenções = "
                f"{human_eval['notas']['ausencia_de_invencoes']}).",
                f"- Validação automática: {validation.get('status', UNAVAILABLE)}.",
                f"- Gerações: {len(gen_calls)}; custo: {COST_UNAVAILABLE}; plano gratuito declarado pelo proprietário.",
                f"- Erros/achados: {len(errors)}.",
                "- A migração definitiva depende de aprovação do proprietário e de uma nova especificação.", ""]
    return "\n".join(out)


def generate() -> Path:
    settings = gem_settings.load_settings()
    text = render_report(read_json("connection.json"), read_json("raw_response.json"), read_json("narracao.json"),
                         read_json("avaliacao_humana.json"), gem_settings.public_config(settings), comparison_004())
    return write_text("relatorio.md", text, secret=settings.api_key)


if __name__ == "__main__":
    say(f"Relatório gerado: {generate()}")
