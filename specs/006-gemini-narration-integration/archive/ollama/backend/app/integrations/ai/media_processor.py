"""Todas as operações com FFmpeg/ffprobe: validação e metadados de vídeo, faststart, capa,
frames para a IA e conversão de áudio. Chamadas sempre com lista de argumentos (sem shell)."""

import json
import struct
import subprocess
from dataclasses import dataclass
from pathlib import Path

MP4_FAMILY = {"mov", "mp4", "m4a", "3gp", "3g2", "mj2"}  # nome do demuxer "mov,mp4,m4a,..."


class MediaError(Exception):
    def __init__(self, code: str, message: str, issue: str | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.issue = issue


@dataclass
class VideoInfo:
    duration: float
    codec: str
    width: int | None
    height: int | None


def _run(args: list[str], timeout: int) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(args, capture_output=True, timeout=timeout, check=False)
    except FileNotFoundError:
        raise MediaError("VIDEO_INVALID", f"Ferramenta de mídia não encontrada: {args[0]}") from None
    except subprocess.TimeoutExpired:
        raise MediaError("VIDEO_INVALID", "O processamento do vídeo excedeu o tempo limite.") from None


def has_mp4_signature(path: Path) -> bool:
    with open(path, "rb") as fh:
        head = fh.read(12)
    return len(head) >= 8 and head[4:8] == b"ftyp"


def probe(path: Path, ffprobe: str, max_duration: int) -> VideoInfo:
    result = _run([ffprobe, "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)], 60)
    if result.returncode != 0:
        raise MediaError("VIDEO_INVALID", "O arquivo não é um vídeo legível.", "integrity")
    try:
        data = json.loads(result.stdout or b"{}")
    except json.JSONDecodeError:
        raise MediaError("VIDEO_INVALID", "O arquivo não é um vídeo legível.", "integrity") from None
    fmt = data.get("format", {})
    if not set(str(fmt.get("format_name", "")).split(",")) & MP4_FAMILY:
        raise MediaError("UNSUPPORTED_MEDIA", "Formato não suportado. Envie um arquivo MP4.", "format")
    videos = [s for s in data.get("streams", []) if s.get("codec_type") == "video"]
    if not videos:
        raise MediaError("VIDEO_INVALID", "O arquivo não contém uma faixa de vídeo.", "integrity")
    stream = videos[0]
    codec = str(stream.get("codec_name", ""))
    if codec != "h264":
        raise MediaError("VIDEO_INVALID", f"Codec de vídeo não suportado ({codec or 'desconhecido'}). "
                         "Envie um vídeo H.264.", "codec")
    try:
        duration = float(fmt.get("duration") or stream.get("duration"))
    except (TypeError, ValueError):
        raise MediaError("VIDEO_INVALID", "Não foi possível ler a duração do vídeo.", "integrity") from None
    if duration <= 0:
        raise MediaError("VIDEO_INVALID", "Duração do vídeo inválida.", "integrity")
    if duration > max_duration:
        raise MediaError("VIDEO_TOO_LONG", f"O vídeo tem {round(duration)} s; o máximo é {max_duration} s.",
                         "duration")
    return VideoInfo(duration=duration, codec=codec, width=stream.get("width"), height=stream.get("height"))


def _top_level_boxes(path: Path) -> list[str]:
    boxes = []
    size_total = path.stat().st_size
    with open(path, "rb") as fh:
        offset = 0
        while offset < size_total and len(boxes) < 64:
            fh.seek(offset)
            header = fh.read(8)
            if len(header) < 8:
                break
            size, kind = struct.unpack(">I4s", header)
            if size == 1:
                size = struct.unpack(">Q", fh.read(8))[0]
            elif size == 0:
                size = size_total - offset
            if size < 8:
                break
            boxes.append(kind.decode("latin-1"))
            offset += size
    return boxes


def needs_faststart(path: Path) -> bool:
    boxes = _top_level_boxes(path)
    if "moov" in boxes and "mdat" in boxes:
        return boxes.index("moov") > boxes.index("mdat")
    return False


def ensure_faststart(path: Path, ffmpeg: str, out_path: Path) -> Path:
    """Se o 'moov' estiver no fim, remuxa (sem recodificar) para permitir reprodução progressiva."""
    if not needs_faststart(path):
        return path
    result = _run([ffmpeg, "-y", "-v", "error", "-i", str(path), "-map", "0", "-c", "copy",
                   "-movflags", "+faststart", "-f", "mp4", str(out_path)], 600)
    if result.returncode != 0 or not out_path.is_file():
        raise MediaError("VIDEO_INVALID", "Não foi possível preparar o vídeo para streaming.", "integrity")
    path.unlink(missing_ok=True)
    return out_path


def make_thumbnail(path: Path, duration: float, ffmpeg: str, out_path: Path) -> Path:
    position = f"{max(duration * 0.10, 0):.2f}"
    result = _run([ffmpeg, "-y", "-v", "error", "-ss", position, "-i", str(path), "-frames:v", "1",
                   "-vf", "scale=1280:-2", "-c:v", "libwebp", "-quality", "80", "-f", "webp", str(out_path)], 120)
    if result.returncode != 0 or not out_path.is_file():
        raise MediaError("VIDEO_INVALID", "Não foi possível gerar a capa do vídeo.", "integrity")
    return out_path


def frame_count(duration: float, max_frames: int) -> int:
    return int(min(max(duration / 20.0, 6), max_frames))


def extract_frames(path: Path, duration: float, out_dir: Path, ffmpeg: str, max_frames: int) -> list[tuple[float, Path]]:
    """Frames uniformes (no máximo 768 px no lado maior), em JPEG. Devolve [(segundo, caminho)]."""
    count = frame_count(duration, max_frames)
    frames = []
    for index in range(count):
        second = duration * (index + 0.5) / count
        target = out_dir / f"frame_{index:02d}.jpg"
        result = _run([ffmpeg, "-y", "-v", "error", "-ss", f"{second:.2f}", "-i", str(path), "-frames:v", "1",
                       "-vf", "scale='if(gt(iw,ih),min(768,iw),-2)':'if(gt(iw,ih),-2,min(768,ih))'",
                       "-q:v", "3", str(target)], 120)
        if result.returncode == 0 and target.is_file():
            frames.append((second, target))
    if not frames:
        raise MediaError("VIDEO_UNREADABLE", "Não foi possível extrair quadros do vídeo.")
    return frames


def wav_to_mp3(wav_path: Path, mp3_path: Path, ffmpeg: str) -> Path:
    result = _run([ffmpeg, "-y", "-v", "error", "-i", str(wav_path), "-c:a", "libmp3lame", "-b:a", "128k",
                   "-ac", "1", "-f", "mp3", str(mp3_path)], 600)
    if result.returncode != 0 or not mp3_path.is_file():
        raise MediaError("TTS_FAILED", "Não foi possível converter o áudio para MP3.")
    return mp3_path
