"""Apresentador técnico com modelo multimodal local via Ollama (HTTP), em 2 etapas:
1) descrição factual dos frames em lotes; 2) síntese só com texto."""

import base64
import logging
from pathlib import Path

import httpx

from app.core.config import NARRATION_TEXT_MAX_CHARS
from app.integrations.ai import prompts
from app.integrations.ai.base import Presenter, PresenterError, PresenterUnavailable, ProjectContext, sanitize_output

logger = logging.getLogger("nocturne.ai")

BATCH_SIZE = 3


def _mmss(seconds: float) -> str:
    seconds = int(seconds)
    return f"{seconds // 60:02d}:{seconds % 60:02d}"


class OllamaPresenter(Presenter):
    def __init__(self, base_url: str, model: str, num_ctx: int, target_chars: int,
                 request_timeout: float = 600.0, client: httpx.Client | None = None) -> None:
        self.base_url = base_url.rstrip("/")
        self.model = model
        self.num_ctx = num_ctx
        self.target_chars = target_chars
        self.client = client or httpx.Client(timeout=httpx.Timeout(request_timeout, connect=5.0))

    def health_check(self) -> None:
        if not self.model:
            raise PresenterUnavailable("AI_MODEL não configurado")
        try:
            response = self.client.get(f"{self.base_url}/api/tags", timeout=5.0)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            raise PresenterUnavailable(f"Ollama inacessível ({type(exc).__name__})") from None
        names = {m.get("name") for m in response.json().get("models", [])} | {
            m.get("model") for m in response.json().get("models", [])}
        if self.model not in names and f"{self.model}:latest" not in names:
            raise PresenterUnavailable(f"modelo {self.model} não encontrado no Ollama")

    def _chat(self, messages: list[dict]) -> str:
        # think=False: modelos com raciocínio (ex.: qwen3-vl:4b) gastam o contexto no campo "thinking"
        # e podem devolver content vazio. Prefira as variantes instruct (ex.: qwen3-vl:4b-instruct).
        payload = {"model": self.model, "messages": messages, "stream": False, "think": False,
                   "options": {"temperature": 0.3, "num_ctx": self.num_ctx}}
        try:
            response = self.client.post(f"{self.base_url}/api/chat", json=payload)
            response.raise_for_status()
        except httpx.HTTPError as exc:
            raise PresenterUnavailable(f"falha na chamada ao Ollama ({type(exc).__name__})") from None
        data = response.json()
        content = data.get("message", {}).get("content", "")
        if not content.strip():
            reason = data.get("done_reason") or "desconhecido"
            raise PresenterError("INVALID_OUTPUT", f"resposta vazia do modelo (done_reason={reason})")
        return content

    def describe_frames(self, frames: list[tuple[float, Path]]) -> list[str]:
        descriptions = []
        for start in range(0, len(frames), BATCH_SIZE):
            batch = frames[start:start + BATCH_SIZE]
            images = [base64.b64encode(path.read_bytes()).decode() for _, path in batch]
            stamps = ", ".join(_mmss(second) for second, _ in batch)
            messages = [
                {"role": "system", "content": prompts.FRAME_DESCRIPTION_PROMPT},
                {"role": "user", "content": f"As imagens correspondem, em ordem, aos tempos: {stamps}.",
                 "images": images},
            ]
            descriptions.append(self._chat(messages).strip())
        return descriptions

    def present(self, frames: list[tuple[float, Path]], context: ProjectContext) -> str:
        descriptions = self.describe_frames(frames)
        user = prompts.SYNTHESIS_USER_TEMPLATE.format(
            title=context.title,
            description=context.description or "(sem descrição)",
            technologies=", ".join(context.technologies) or "(nenhuma informada)",
            ai_context=(context.ai_context or "(sem direcionamento)").strip(),
            frame_descriptions="\n".join(descriptions),
        )
        messages = [
            {"role": "system", "content": prompts.SYNTHESIS_PROMPT.format(target_chars=self.target_chars)},
            {"role": "user", "content": user},
        ]
        return sanitize_output(self._chat(messages), NARRATION_TEXT_MAX_CHARS)
