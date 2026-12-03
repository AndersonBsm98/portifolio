"""Gravação segura dos resultados e geração do relatório da POC 004.

Regerar o relatório sem chamar a API:  python -m tests.openrouter.report   (em backend/)
"""

import json
import sys
from datetime import datetime
from pathlib import Path

from tests.openrouter import settings as poc_settings

UNAVAILABLE = "indisponível"
CRITERIA = ("fidelidade_ao_video", "ausencia_de_invencoes", "precisao_dos_timestamps", "qualidade_texto_pt_br")
CRITERIA_LABELS = {
    "fidelidade_ao_video": "Fidelidade ao conteúdo do vídeo",
    "ausencia_de_invencoes": "Ausência de invenções",
    "precisao_dos_timestamps": "Precisão dos timestamps",
    "qualidade_texto_pt_br": "Qualidade do texto em pt-BR",
}
RECOMMENDATIONS = {
    "viavel": "Viável — recomenda-se abrir uma nova especificação para integrar o OpenRouter oficialmente.",
    "viavel_com_ressalvas": "Viável com ressalvas — integrar somente após tratar as limitações listadas.",
    "nao_viavel": "Não viável — manter o Ollama local como provedor de IA.",
}
SECTION_TITLES = (
    "## 1. Resumo", "## 2. Configuração", "## 3. Vídeo", "## 4. Métricas por requisição",
    "## 5. Validações automáticas", "## 6. Narração gerada", "## 7. Avaliação humana",
    "## 8. Erros encontrados", "## 9. Limitações identificadas", "## 10. Pontos positivos e negativos",
    "## 11. Critérios de aceite da spec", "## 12. Recomendação final",
)


# ------------------------------------------------------------------ gravação

def say(text: str = "") -> None:
    """print() tolerante ao console do Windows (cp1252): caracteres sem representação viram '?'."""
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    print(str(text).encode(encoding, errors="replace").decode(encoding, errors="replace"), flush=True)


def fmt(value, suffix: str = "") -> str:
    if value is None or value == "":
        return UNAVAILABLE
    if isinstance(value, float):
        return f"{value:.3f}".rstrip("0").rstrip(".") + suffix
    return f"{value}{suffix}"


def assert_no_secret(text: str, secret: str) -> None:
    if secret and secret in text:
        raise RuntimeError("conteúdo contém a chave; arquivo não gravado")


def _secret() -> str:
    try:
        return poc_settings.load_settings().api_key
    except Exception:  # configuração inválida não pode impedir a checagem de quem chama com secret explícito
        return ""


def write_text(name: str, text: str, secret: str | None = None) -> Path:
    assert_no_secret(text, _secret() if secret is None else secret)
    path = poc_settings.results_dir() / name
    path.write_text(text, encoding="utf-8")
    return path


def write_json(name: str, data, secret: str | None = None) -> Path:
    return write_text(name, json.dumps(data, ensure_ascii=False, indent=2, default=str) + "\n", secret)


def read_json(name: str) -> dict | None:
    path = poc_settings.results_dir() / name
    if not path.is_file():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None


# ---------------------------------------------------------- avaliação humana

def human_template() -> dict:
    return {
        "avaliador": "proprietário",
        "data": None,
        "criterios": {name: {"nota": None, "comentario": ""} for name in CRITERIA},
        "recomendacao": None,
        "observacoes": "",
    }


def ensure_human_template() -> Path:
    path = poc_settings.results_dir() / "avaliacao_humana.json"
    if not path.exists():
        write_json("avaliacao_humana.json", human_template(), secret="")
    return path


def evaluate_human(data: dict | None) -> dict:
    criterios = (data or {}).get("criterios") or {}
    notas = {}
    for name in CRITERIA:
        nota = (criterios.get(name) or {}).get("nota")
        if nota is not None:
            if not isinstance(nota, int) or isinstance(nota, bool) or not 1 <= nota <= 5:
                raise ValueError(f"nota inválida em {name}: {nota!r} (use inteiro de 1 a 5)")
        notas[name] = nota
    if any(nota is None for nota in notas.values()):
        return {"media": None, "estado": "pendente", "notas": notas}
    media = round(sum(notas.values()) / len(notas), 2)
    aprovada = media >= 4 and notas["ausencia_de_invencoes"] == 5
    return {"media": media, "estado": "aprovada" if aprovada else "reprovada", "notas": notas}


# ------------------------------------------------------------------ relatório

def _table(headers: list[str], rows: list[list]) -> str:
    def cell(value) -> str:
        return fmt(value).replace("|", "\\|").replace("\n", " ")
    lines = ["| " + " | ".join(headers) + " |", "|" + "|".join("---" for _ in headers) + "|"]
    lines += ["| " + " | ".join(cell(v) for v in row) + " |" for row in rows]
    return "\n".join(lines)


def _total(calls: list[dict], key: str) -> str:
    """Soma de uma métrica; 'indisponível' se não houver chamadas ou se alguma não informou o valor."""
    if not calls or any(c.get(key) is None for c in calls):
        return UNAVAILABLE
    return fmt(sum(c[key] for c in calls))


def _all_calls(connection: dict | None, raw: dict | None) -> list[dict]:
    calls = list((connection or {}).get("calls") or [])
    calls += list((raw or {}).get("calls") or [])
    return calls


def _errors(connection: dict | None, raw: dict | None, narracao: dict | None) -> list[str]:
    found = []
    for origin, data in (("Etapa 1", connection), ("Etapas 2/3", raw)):
        error = (data or {}).get("error")
        if error:
            found.append(f"{origin}: `{error.get('code')}` — {error.get('message')}"
                         + (f" ({error.get('detail')})" if error.get("detail") else ""))
        for finding in (data or {}).get("findings") or []:
            found.append(f"{origin} (achado): {finding}")
    for call in _all_calls(connection, raw):
        if call.get("error"):
            err = call["error"]
            found.append(f"Requisição `{call.get('purpose')}` (tentativa {call.get('attempt')}): `{err.get('code')}`"
                         + (f" — {err.get('detail')}" if err.get("detail") else ""))
    validation = (narracao or {}).get("validation") or {}
    for check in validation.get("checks") or []:
        if not check.get("passed") and check.get("severity") == "blocking":
            found.append(f"Validação `{check.get('rule')}`: {check.get('message')}")
    return found


def _acceptance(connection, raw, narracao, human_eval, calls) -> list[tuple[str, str]]:
    def mark(value):
        return "⏳" if value is None else ("✅" if value else "❌")

    conn_ok = bool((connection or {}).get("ok")) if connection else None
    key_ok = None if not connection else bool((connection or {}).get("key"))
    model_ok = None if not connection else bool(((connection or {}).get("model") or {}).get("free"))
    text_ok = None if not connection else bool(((connection or {}).get("text_test") or {}).get("response"))
    strategy = (raw or {}).get("strategy")
    responded = bool((raw or {}).get("responses")) and any(
        r.get("http_status") == 200 for r in (raw or {}).get("responses") or [])
    validation = ((narracao or {}).get("validation") or {})
    checks = {c.get("rule"): c.get("passed") for c in validation.get("checks") or []}
    narr = (narracao or {}).get("narration")
    gen_calls = [c for c in calls if c.get("kind") == "generation"]
    costs = [c.get("cost") for c in gen_calls]
    used = {c.get("used_model") for c in gen_calls if c.get("used_model")}
    free_only = None if not gen_calls else all((c or 0) == 0 for c in costs) and all(
        u.lower().removesuffix(":free") == (calls[0].get("requested_model") or "").lower().removesuffix(":free")
        for u in used)
    has_tokens = None if not gen_calls else any(c.get("prompt_tokens") is not None for c in gen_calls)
    has_time = None if not gen_calls else all(c.get("elapsed_seconds") is not None for c in gen_calls)
    coherent = None if human_eval["estado"] == "pendente" else human_eval["estado"] == "aprovada"
    raw_exists = (poc_settings.results_dir() / "raw_response.json").is_file() if raw else None
    narr_exists = (poc_settings.results_dir() / "narracao.json").is_file() if narracao else None
    return [
        ("A autenticação com o OpenRouter funcionar.", mark(key_ok)),
        ("O modelo gratuito estiver disponível.", mark(model_ok)),
        ("O teste textual retornar uma resposta válida.", mark(text_ok if conn_ok is not None else None)),
        ("O vídeo real for utilizado como entrada visual.", mark(responded if raw else None)),
        ("A interpretação ocorrer por vídeo direto ou frames.",
         mark((strategy in ("video", "frames") and responded) if raw else None)),
        ("A narração for gerada em português do Brasil.", mark(checks.get("language_pt_br") if narracao else None)),
        ("A resposta possuir um JSON válido.", mark(checks.get("json_valid") if narracao else None)),
        ("Os timestamps estiverem dentro da duração do vídeo.",
         mark(checks.get("within_duration") if narracao and narr else (False if narracao else None))),
        ("A narração apresentar coerência com o conteúdo visual.", mark(coherent)),
        ("O resultado original da API for armazenado.", mark(raw_exists)),
        ("A narração estruturada for armazenada.", mark(narr_exists)),
        ("O tempo de processamento for registrado.", mark(has_time)),
        ("O consumo de tokens for registrado quando disponível.", mark(has_tokens)),
        ("Nenhum modelo pago for utilizado.", mark(free_only)),
        ("O relatório técnico for gerado.", "✅"),
        ("Nenhuma funcionalidade existente for impactada.",
         "⏳ (confirmar com a suíte padrão do backend — ver README)"),
    ]


def render_report(connection: dict | None, raw: dict | None, narracao: dict | None, human: dict | None,
                  config: dict) -> str:
    human_eval = evaluate_human(human)
    calls = _all_calls(connection, raw)
    gen_calls = [c for c in calls if c.get("kind") == "generation"]
    meta_calls = [c for c in calls if c.get("kind") == "metadata"]
    answered = [c for c in gen_calls if c.get("http_status") == 200]
    total_time = sum(c.get("elapsed_seconds") or 0 for c in calls) if calls else None
    validation = (narracao or {}).get("validation") or {"status": "not_run", "checks": []}
    video = (raw or {}).get("video") or {}
    frames = (raw or {}).get("frames") or {}
    strategy = (raw or {}).get("strategy")
    model_info = (connection or {}).get("model") or {}
    key_info = (connection or {}).get("key") or {}
    errors = _errors(connection, raw, narracao)
    used_models = sorted({c.get("used_model") for c in gen_calls if c.get("used_model")})

    out: list[str] = [
        "# Relatório técnico — POC OpenRouter + Gemma 4 (narração de vídeo)",
        "",
        f"_Gerado em {datetime.now().astimezone().isoformat(timespec='seconds')} · feature "
        "`004-openrouter-narration-poc` · regerar com `python -m tests.openrouter.report` (sem chamar a API)._",
        "",
    ]

    # 1
    if not connection:
        summary = "Etapa 1 (conectividade) ainda não executada."
    elif not connection.get("ok"):
        summary = f"Falha na etapa 1: `{(connection.get('error') or {}).get('code')}`."
    elif not raw:
        summary = "Conectividade confirmada; etapas 2/3 (vídeo e narração) ainda não executadas."
    elif raw.get("error") and not narracao:
        summary = f"Conectividade confirmada; falha nas etapas 2/3: `{raw['error'].get('code')}`."
    else:
        summary = (f"Conectividade confirmada; narração gerada pela estratégia `{fmt(strategy)}`; "
                   f"validação automática: **{validation.get('status')}**.")
    out += [SECTION_TITLES[0], "", f"- {summary}",
            f"- Avaliação humana: **{human_eval['estado']}**"
            + (f" (média {human_eval['media']})" if human_eval["media"] is not None else ""), ""]

    # 2
    out += [SECTION_TITLES[1], "", _table(["Item", "Valor"], [
        ["Provedor", "OpenRouter"],
        ["Endpoint base", config.get("OPENROUTER_BASE_URL")],
        ["Modelo solicitado", config.get("OPENROUTER_MODEL")],
        ["Modelo efetivamente usado", ", ".join(used_models) if used_models else None],
        ["Provedor do modelo (upstream)", model_info.get("provider")],
        ["Modalidades de entrada declaradas", ", ".join(model_info.get("input_modalities") or []) or None],
        ["Contexto / máx. tokens de saída", f"{fmt(model_info.get('context_length'))} / "
                                            f"{fmt(model_info.get('max_completion_tokens'))}"],
        ["Chave (tipo de conta)", "free tier" if key_info.get("is_free_tier") else
         (None if not key_info else "com créditos")],
        ["Estratégia configurada / usada", f"{config.get('OPENROUTER_STRATEGY')} / {fmt(strategy)}"],
        ["Limites da POC", f"vídeo direto ≤ {config.get('OPENROUTER_MAX_VIDEO_MB')} MB e "
                           f"≤ {config.get('OPENROUTER_MAX_VIDEO_SECONDS')} s; frames ≤ "
                           f"{config.get('OPENROUTER_MAX_FRAMES')} a cada "
                           f"{config.get('OPENROUTER_FRAME_INTERVAL_SECONDS')} s; limiar de diferença "
                           f"{config.get('OPENROUTER_FRAME_DIFF_THRESHOLD')}"],
        ["Tempo limite / retentativas", f"{config.get('OPENROUTER_TIMEOUT_SECONDS')} s / "
                                        f"{config.get('OPENROUTER_MAX_RETRIES')}"],
        ["Prompt", config.get("OPENROUTER_PROMPT_PATH")],
    ]), ""]

    # 3
    out += [SECTION_TITLES[2], ""]
    if video:
        out.append(_table(["Item", "Valor"], [
            ["Arquivo", video.get("path")],
            ["Formato / codec", f"{fmt(video.get('format'))} / {fmt(video.get('codec'))}"],
            ["Duração", fmt(video.get("duration_seconds"), " s")],
            ["Tamanho", None if video.get("size_bytes") is None else
             f"{video['size_bytes'] / 1_048_576:.2f} MB ({video['size_bytes']} bytes)"],
            ["Resolução", f"{fmt(video.get('width'))}×{fmt(video.get('height'))}"],
            ["Faixa de áudio presente", "sim" if video.get("has_audio") else "não"],
            ["Áudio enviado ao modelo", "sim (dentro do MP4, estratégia A)" if video.get("audio_sent") else "não"],
            ["Frames candidatos / enviados / descartados",
             f"{fmt(frames.get('candidates'))} / {fmt(frames.get('kept'))} / {fmt(frames.get('discarded'))}"
             if frames else "não aplicável (estratégia de vídeo direto)"],
        ]))
    else:
        out.append(UNAVAILABLE + " — etapa 2 não executada.")
    out.append("")

    # 4
    rows = [[c.get("purpose"), c.get("kind"), c.get("attempt"), c.get("http_status"), c.get("elapsed_seconds"),
             c.get("prompt_tokens"), c.get("completion_tokens"), c.get("reasoning_tokens"), c.get("cost"),
             c.get("used_model"), (c.get("error") or {}).get("code") or "ok"] for c in calls]
    out += [SECTION_TITLES[3], "",
            _table(["Finalidade", "Tipo", "Tent.", "HTTP", "Tempo (s)", "Tokens entrada", "Tokens saída",
                    "Tokens raciocínio", "Custo (US$)", "Modelo usado", "Resultado"], rows) if rows else UNAVAILABLE,
            "",
            f"- Requisições de geração: **{len(gen_calls)}** (orçamento: 5) · de metadados: **{len(meta_calls)}**",
            f"- Tempo total de rede (soma das requisições): **{fmt(total_time, ' s')}**",
            f"- Tempo total da etapa de narração (incl. preparo local): "
            f"**{fmt((raw or {}).get('total_elapsed_seconds'), ' s')}**",
            f"- Tokens totais das gerações respondidas (entrada / saída): {_total(answered, 'prompt_tokens')}"
            f" / {_total(answered, 'completion_tokens')}",
            f"- Custo total informado: {_total(answered, 'cost')}",
            ""]

    # 5
    checks = validation.get("checks") or []
    out += [SECTION_TITLES[4], "", f"Status: **{validation.get('status')}** · extração do JSON: "
            f"`{fmt((narracao or {}).get('extraction'))}`", ""]
    if checks:
        out.append(_table(["Regra", "Tipo", "Resultado", "Mensagem"], [
            [c.get("rule"), "bloqueante" if c.get("severity") == "blocking" else "aviso",
             "✅" if c.get("passed") else ("❌" if c.get("severity") == "blocking" else "⚠️"), c.get("message")]
            for c in checks]))
    else:
        out.append("Nenhuma validação executada.")
    out.append("")

    # 6
    segments = (narracao or {}).get("segments_enriched") or []
    out += [SECTION_TITLES[5], ""]
    out.append(_table(["#", "Início", "Fim", "Palavras/s", "Texto"],
                      [[s.get("index"), s.get("start"), s.get("end"), s.get("words_per_second"), s.get("text")]
                       for s in segments]) if segments else "Nenhuma narração válida disponível.")
    out.append("")

    # 7
    criterios = (human or {}).get("criterios") or {}
    out += [SECTION_TITLES[6], "", _table(["Critério", "Nota (1–5)", "Comentário"], [
        [CRITERIA_LABELS[name], human_eval["notas"].get(name) if human_eval["notas"].get(name) is not None
         else "pendente", (criterios.get(name) or {}).get("comentario") or "—"] for name in CRITERIA]), "",
        f"- Média: **{fmt(human_eval['media'])}** · Estado: **{human_eval['estado']}** "
        "(aprovada com média ≥ 4 e nota 5 em ausência de invenções)",
        f"- Avaliador: {fmt((human or {}).get('avaliador'))} · Data: {fmt((human or {}).get('data'))}",
        f"- Observações: {(human or {}).get('observacoes') or '—'}", ""]

    # 8
    out += [SECTION_TITLES[7], ""] + ([f"- {e}" for e in errors] if errors else ["- Nenhum erro registrado."]) + [""]

    # 9
    limits = [
        f"Limites da cota informados por `GET /key`: {json.dumps(key_info, ensure_ascii=False) if key_info else UNAVAILABLE}.",
        "Limites de tamanho/duração de vídeo por modelo não são publicados pelo OpenRouter; a POC aplicou "
        f"limites próprios ({config.get('OPENROUTER_MAX_VIDEO_MB')} MB, {config.get('OPENROUTER_MAX_VIDEO_SECONDS')} s).",
        "Envio por data URL base64 aumenta o payload em ~33%; vídeos longos exigiriam upload/URL pública.",
    ]
    if video.get("has_audio"):
        limits.append("O vídeo tem faixa de áudio. " + (
            "Na estratégia A o MP4 vai inteiro, então o provedor pode ter considerado o áudio; "
            "para isolar o visual, usar `OPENROUTER_STRATEGY=frames`." if video.get("audio_sent")
            else "Na estratégia B só imagens são enviadas; o áudio foi ignorado."))
    if strategy == "frames":
        limits.append(f"Na estratégia B a resolução temporal é de ~{config.get('OPENROUTER_FRAME_INTERVAL_SECONDS')} s "
                      "entre frames; mudanças rápidas de tela podem não aparecer.")
    for check in checks:
        if check.get("severity") == "warning" and not check.get("passed"):
            limits.append(f"Aviso de validação `{check.get('rule')}`: {check.get('message')}")
    out += [SECTION_TITLES[8], ""] + [f"- {item}" for item in limits] + [""]

    # 10
    positives, negatives = [], []
    if connection and connection.get("ok"):
        positives.append("Autenticação e acesso ao modelo gratuito funcionaram sem cadastro de créditos.")
    if "video" in (model_info.get("input_modalities") or []):
        positives.append("O modelo declara suporte nativo a vídeo, dispensando extração local de frames.")
    if validation.get("status") == "passed":
        positives.append("A narração passou em todas as validações automáticas bloqueantes.")
    if gen_calls and all((c.get("cost") or 0) == 0 for c in gen_calls):
        positives.append("Custo zero em todas as requisições de geração.")
    if not any(c.get("prompt_tokens") is not None for c in gen_calls) and gen_calls:
        negatives.append("A API não informou consumo de tokens.")
    if validation.get("status") == "failed":
        negatives.append("A narração reprovou em validações automáticas (ver seção 5).")
    if errors:
        negatives.append(f"{len(errors)} erro(s)/achado(s) registrados (ver seção 8).")
    slow = [c for c in gen_calls if (c.get("elapsed_seconds") or 0) > 60]
    if slow:
        negatives.append(f"{len(slow)} requisição(ões) de geração levaram mais de 60 s.")
    obs = (human or {}).get("observacoes")
    if human_eval["estado"] == "pendente":
        pending = "qualidade narrativa a definir após avaliação humana"
        positives.append(pending)
        negatives.append(pending)
    elif obs:
        (positives if human_eval["estado"] == "aprovada" else negatives).append(f"Avaliação humana: {obs}")
    out += [SECTION_TITLES[9], "", "**Pontos positivos**", ""] + [f"- {p}" for p in positives or ["—"]]
    out += ["", "**Pontos negativos**", ""] + [f"- {n}" for n in negatives or ["—"]] + [""]

    # 11
    out += [SECTION_TITLES[10], "", _table(["Critério", "Situação"],
                                          [[c, s] for c, s in _acceptance(connection, raw, narracao, human_eval, calls)]),
            "", "Legenda: ✅ atendido · ❌ não atendido · ⏳ pendente/não executado", ""]

    # 12
    out += [SECTION_TITLES[11], ""]
    if human_eval["estado"] == "pendente":
        out.append("**Pendente de avaliação humana.** Preencha `results/avaliacao_humana.json` e rode "
                   "`python -m tests.openrouter.report`.")
    else:
        rec = (human or {}).get("recomendacao")
        out.append(f"**{RECOMMENDATIONS.get(rec, 'Recomendação do avaliador não informada.')}**")
        out += ["", "Fundamentação:",
                f"- Avaliação humana {human_eval['estado']} (média {human_eval['media']}; ausência de invenções "
                f"= {human_eval['notas']['ausencia_de_invencoes']}).",
                f"- Validação automática: {validation.get('status')}.",
                f"- Requisições de geração: {len(gen_calls)}; tempo de rede total: {fmt(total_time, ' s')}; "
                f"custo total: {fmt(sum((c.get('cost') or 0) for c in gen_calls) if gen_calls else None)}.",
                f"- Erros/achados: {len(errors)}.",
                "- A migração definitiva depende de aprovação do proprietário e de uma nova especificação."]
    out.append("")
    return "\n".join(out)


def generate() -> Path:
    settings = poc_settings.load_settings()
    text = render_report(read_json("connection.json"), read_json("raw_response.json"), read_json("narracao.json"),
                         read_json("avaliacao_humana.json"), poc_settings.public_config(settings))
    return write_text("relatorio.md", text, secret=settings.api_key)


if __name__ == "__main__":
    say(f"Relatório gerado: {generate()}")
