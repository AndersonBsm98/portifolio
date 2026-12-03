"""Vídeo e frames da POC 004 (research R7). Usa FFmpeg/ffprobe locais, sem modelo de IA.

Reutiliza app.integrations.ai.media_processor.probe apenas para leitura (não altera o módulo).
"""

import base64
import json
import subprocess
from dataclasses import asdict, dataclass
from pathlib import Path

from app.integrations.ai import media_processor
from tests.openrouter.client import PocError
from tests.openrouter.narration import fmt_mmss
from tests.openrouter.settings import PocSettings

THUMB_SIZE = 32


@dataclass
class VideoInfo:
    path: str
    exists: bool
    size_bytes: int | None = None
    format: str | None = None
    codec: str | None = None
    duration_seconds: float | None = None
    width: int | None = None
    height: int | None = None
    has_audio: bool | None = None
    audio_sent: bool = False

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class Frame:
    index: int
    timestamp_seconds: float
    timestamp_label: str
    path: Path | None = None
    diff_from_previous_kept: float | None = None
    kept: bool = False
    thumb: bytes = b""

    def to_dict(self) -> dict:
        return {"index": self.index, "timestamp_seconds": round(self.timestamp_seconds, 3),
                "timestamp_label": self.timestamp_label, "kept": self.kept,
                "diff_from_previous_kept": None if self.diff_from_previous_kept is None
                else round(self.diff_from_previous_kept, 2)}


def _run(args: list[str], timeout: int = 120) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(args, capture_output=True, timeout=timeout, check=False)
    except FileNotFoundError:
        raise PocError("FRAMES_FAILED", detail=f"ferramenta não encontrada: {args[0]}") from None
    except subprocess.TimeoutExpired:
        raise PocError("FRAMES_FAILED", detail=f"tempo limite em {args[0]}") from None


# ---------------------------------------------------------------------- vídeo

def inspect_video(settings: PocSettings) -> VideoInfo:
    path = Path(settings.OPENROUTER_VIDEO_PATH)
    info = VideoInfo(path=str(path), exists=path.is_file())
    if not info.exists:
        raise PocError("VIDEO_NOT_FOUND", f"Vídeo não encontrado. Caminho esperado: {path}")
    info.size_bytes = path.stat().st_size
    try:
        probed = media_processor.probe(path, settings.FFPROBE_BIN, settings.OPENROUTER_MAX_VIDEO_SECONDS)
    except media_processor.MediaError as exc:
        code = "VIDEO_TOO_LONG" if exc.code == "VIDEO_TOO_LONG" else "VIDEO_FORMAT"
        raise PocError(code, detail=exc.message) from None
    info.format, info.codec = "mp4", probed.codec
    info.duration_seconds = round(probed.duration, 3)
    info.width, info.height = probed.width, probed.height
    result = _run([settings.FFPROBE_BIN, "-v", "error", "-select_streams", "a", "-show_entries",
                   "stream=codec_type", "-of", "json", str(path)], 60)
    try:
        info.has_audio = bool(json.loads(result.stdout or b"{}").get("streams"))
    except json.JSONDecodeError:
        info.has_audio = None
    return info


def check_direct_limits(info: VideoInfo, settings: PocSettings) -> None:
    limit = settings.OPENROUTER_MAX_VIDEO_MB * 1024 * 1024
    if (info.size_bytes or 0) > limit:
        raise PocError("VIDEO_TOO_LARGE", detail=f"{info.size_bytes / 1_048_576:.1f} MB > "
                                                 f"{settings.OPENROUTER_MAX_VIDEO_MB} MB")


def video_part(info: VideoInfo) -> dict:
    data = base64.b64encode(Path(info.path).read_bytes()).decode("ascii")
    return {"type": "video_url", "video_url": {"url": f"data:video/mp4;base64,{data}"}}


# --------------------------------------------------------------------- frames

def candidate_timestamps(duration: float, interval: float, max_frames: int) -> list[float]:
    """Centros das janelas de `interval` s; se passar de max_frames, redistribui uniformemente."""
    if duration <= 0:
        return []
    centers = []
    t = interval / 2
    while t < duration:
        centers.append(round(t, 3))
        t += interval
    if len(centers) > max_frames:
        centers = [round(duration * (i + 0.5) / max_frames, 3) for i in range(max_frames)]
    return centers


def mean_abs_diff(a: bytes, b: bytes) -> float:
    if not a or len(a) != len(b):
        return 255.0
    return sum(abs(x - y) for x, y in zip(a, b)) / len(a)


def select_distinct(frames: list[Frame], threshold: float) -> list[Frame]:
    """Mantém o primeiro; descarta quem difere do último mantido menos que `threshold` (escala 0–255)."""
    last_kept: Frame | None = None
    for frame in frames:
        if last_kept is None:
            frame.kept, frame.diff_from_previous_kept = True, None
        else:
            frame.diff_from_previous_kept = mean_abs_diff(last_kept.thumb, frame.thumb)
            frame.kept = frame.diff_from_previous_kept >= threshold
        if frame.kept:
            last_kept = frame
    return frames


def extract_frame(path: Path, t: float, out_dir: Path, ffmpeg: str, index: int) -> tuple[Path, bytes]:
    target = out_dir / f"frame_{index:02d}.jpg"
    jpg = _run([ffmpeg, "-y", "-v", "error", "-ss", f"{t:.3f}", "-i", str(path), "-frames:v", "1",
                "-vf", "scale='if(gt(iw,ih),min(768,iw),-2)':'if(gt(iw,ih),-2,min(768,ih))'",
                "-q:v", "3", str(target)])
    if jpg.returncode != 0 or not target.is_file():
        raise PocError("FRAMES_FAILED", detail=f"frame em {t:.2f} s: "
                       f"{jpg.stderr.decode(errors='replace').strip()[:200]}")
    thumb = _run([ffmpeg, "-v", "error", "-ss", f"{t:.3f}", "-i", str(path), "-frames:v", "1",
                  "-vf", f"scale={THUMB_SIZE}:{THUMB_SIZE},format=gray", "-f", "rawvideo", "-"])
    if thumb.returncode != 0 or len(thumb.stdout) != THUMB_SIZE * THUMB_SIZE:
        raise PocError("FRAMES_FAILED", detail=f"miniatura em {t:.2f} s")
    return target, thumb.stdout


def extract_frames(info: VideoInfo, settings: PocSettings, out_dir: Path) -> list[Frame]:
    times = candidate_timestamps(info.duration_seconds or 0, settings.OPENROUTER_FRAME_INTERVAL_SECONDS,
                                 settings.OPENROUTER_MAX_FRAMES)
    if not times:
        raise PocError("FRAMES_FAILED", detail="duração inválida para amostragem")
    frames = []
    for index, t in enumerate(times):
        path, thumb = extract_frame(Path(info.path), t, out_dir, settings.FFMPEG_BIN, index)
        frames.append(Frame(index=index, timestamp_seconds=t, timestamp_label=fmt_mmss(t), path=path, thumb=thumb))
    select_distinct(frames, settings.OPENROUTER_FRAME_DIFF_THRESHOLD)
    if not any(f.kept for f in frames):
        raise PocError("FRAMES_FAILED", detail="nenhum frame mantido")
    return frames


def frame_parts(frames: list[Frame]) -> list[dict]:
    parts = []
    for number, frame in enumerate((f for f in frames if f.kept), start=1):
        data = base64.b64encode(frame.path.read_bytes()).decode("ascii")
        parts.append({"type": "text", "text": f"Frame {number} — t={frame.timestamp_label}"})
        parts.append({"type": "image_url", "image_url": {"url": f"data:image/jpeg;base64,{data}"}})
    return parts
