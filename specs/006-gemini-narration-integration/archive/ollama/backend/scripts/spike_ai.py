"""Spike técnico da IA local (quickstart §5 / tasks T058).

Compara modelos no MESMO conjunto de vídeos, frames e contexto, um modelo por vez
(o anterior é descarregado com keep_alive=0 antes do próximo).

Uso (na pasta backend):
    python scripts/spike_ai.py --base-url http://127.0.0.1:11435 \
        --models qwen3-vl:4b gemma3:4b --videos v1.mp4 v2.mp4 --context contexto.json --out D:/ollama-spike/results

contexto.json: {"title": "...", "description": "...", "technologies": [...], "ai_context": "...",
                "known_terms": [...]}   # known_terms: tecnologias que podem aparecer (gabarito)
"""

import argparse
import ctypes
import json
import re
import shutil
import sys
import threading
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import httpx  # noqa: E402

from app.integrations.ai import media_processor  # noqa: E402
from app.integrations.ai.base import ProjectContext  # noqa: E402
from app.integrations.ai.local import OllamaPresenter  # noqa: E402
from app.integrations.ai.prompts import SECTIONS  # noqa: E402

# Termos técnicos comuns usados para detectar "tecnologia inventada" (fora do gabarito).
TECH_VOCAB = ["Airflow", "dbt", "Spark", "Kafka", "Postgres", "PostgreSQL", "MySQL", "MongoDB", "Redis", "Metabase",
              "Grafana", "Power BI", "Tableau", "Looker", "Snowflake", "BigQuery", "Redshift", "Databricks", "AWS",
              "GCP", "Azure", "S3", "Glue", "Lambda", "Kubernetes", "Docker", "Terraform", "Python", "Pandas",
              "SQL", "Superset", "Flink", "Hadoop", "Hive", "Elasticsearch", "FastAPI", "Django", "React"]


class _MemStatus(ctypes.Structure):
    _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong),
                ("ullTotalPhys", ctypes.c_ulonglong), ("ullAvailPhys", ctypes.c_ulonglong),
                ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong),
                ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]


def used_ram_gb() -> float:
    status = _MemStatus()
    status.dwLength = ctypes.sizeof(_MemStatus)
    ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(status))
    return (status.ullTotalPhys - status.ullAvailPhys) / 1024 ** 3


class RamSampler(threading.Thread):
    def __init__(self) -> None:
        super().__init__(daemon=True)
        self.peak = used_ram_gb()
        self.baseline = self.peak
        self._stop = threading.Event()

    def run(self) -> None:
        while not self._stop.wait(0.5):
            self.peak = max(self.peak, used_ram_gb())

    def stop(self) -> float:
        self._stop.set()
        return self.peak


def unload(client: httpx.Client, base: str, model: str) -> None:
    client.post(f"{base}/api/generate", json={"model": model, "keep_alive": 0}, timeout=120)


def loaded(client: httpx.Client, base: str) -> list[dict]:
    return client.get(f"{base}/api/ps", timeout=30).json().get("models", [])


def invented_terms(text: str, allowed: list[str]) -> list[str]:
    allowed_l = {a.lower() for a in allowed}
    body = re.split(r"(?im)^##\s*pontos a confirmar", text)[0]  # incertezas declaradas não contam
    found = []
    for term in TECH_VOCAB:
        if term.lower() in allowed_l:
            continue
        if re.search(rf"(?i)\b{re.escape(term)}\b", body):
            found.append(term)
    return found


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--base-url", default="http://127.0.0.1:11434")
    parser.add_argument("--models", nargs="+", required=True)
    parser.add_argument("--videos", nargs="+", required=True)
    parser.add_argument("--context", required=True)
    parser.add_argument("--out", required=True)
    parser.add_argument("--max-frames", type=int, default=16)
    parser.add_argument("--num-ctx", type=int, default=8192)
    parser.add_argument("--target-chars", type=int, default=6000)
    parser.add_argument("--timeout", type=int, default=1200)
    args = parser.parse_args()

    ctx_data = json.loads(Path(args.context).read_text(encoding="utf-8"))
    context = ProjectContext(ctx_data["title"], ctx_data["description"], ctx_data["technologies"],
                             ctx_data.get("ai_context"))
    allowed = ctx_data["technologies"] + ctx_data.get("known_terms", [])
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    ffmpeg, ffprobe = shutil.which("ffmpeg"), shutil.which("ffprobe")
    client = httpx.Client(timeout=httpx.Timeout(args.timeout, connect=10))

    # Frames extraídos UMA vez por vídeo e reutilizados por todos os modelos.
    frame_sets = {}
    for video in args.videos:
        info = media_processor.probe(Path(video), ffprobe, 100_000)
        frame_dir = out / "frames" / Path(video).stem
        frame_dir.mkdir(parents=True, exist_ok=True)
        frame_sets[video] = (info.duration, media_processor.extract_frames(Path(video), info.duration, frame_dir,
                                                                           ffmpeg, args.max_frames))

    results = []
    for model in args.models:
        for other in args.models:  # garante 1 modelo carregado por vez
            unload(client, args.base_url, other)
        for video, (duration, frames) in frame_sets.items():
            presenter = OllamaPresenter(args.base_url, model, args.num_ctx, args.target_chars, args.timeout, client)
            presenter.health_check()
            sampler = RamSampler()
            sampler.start()
            row = {"model": model, "video": Path(video).name, "duration_s": round(duration), "frames": len(frames)}
            begin = time.monotonic()
            try:
                descriptions = presenter.describe_frames(frames)
                row["describe_s"] = round(time.monotonic() - begin, 1)
                ps = loaded(client, args.base_url)
                row["loaded_models"] = [m.get("name") for m in ps]
                if ps:
                    row["model_size_gb"] = round(ps[0].get("size", 0) / 1024 ** 3, 2)
                    row["model_vram_gb"] = round(ps[0].get("size_vram", 0) / 1024 ** 3, 2)
                t_synth = time.monotonic()
                presenter.describe_frames = lambda _frames, _d=descriptions: _d  # reaproveita a etapa 1
                markdown = presenter.present(frames, context)
                row["synthesis_s"] = round(time.monotonic() - t_synth, 1)
                row["total_s"] = round(time.monotonic() - begin, 1)
                row["chars"] = len(markdown)
                row["sections_ok"] = all(f"## {s}" in markdown for s in SECTIONS)
                row["invented_terms"] = invented_terms(markdown, allowed)
                row["within_timeout"] = row["total_s"] <= args.timeout
                stem = f"{model.replace(':', '_')}__{Path(video).stem}"
                (out / f"{stem}.md").write_text(markdown, encoding="utf-8")
                (out / f"{stem}.frames.txt").write_text("\n\n".join(descriptions), encoding="utf-8")
            except Exception as exc:
                row["error"] = f"{type(exc).__name__}: {exc}"
                row["total_s"] = round(time.monotonic() - begin, 1)
            row["ram_peak_gb"] = round(sampler.stop(), 2)
            row["ram_baseline_gb"] = round(sampler.baseline, 2)
            results.append(row)
            print(json.dumps(row, ensure_ascii=False), flush=True)
        unload(client, args.base_url, model)

    (out / "results.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
