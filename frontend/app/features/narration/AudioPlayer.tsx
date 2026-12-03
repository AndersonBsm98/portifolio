import { useEffect, useState } from "react";
import { api } from "@/api";
import { IconButton } from "@/components/ui/IconButton";
import { useMediaElement } from "@/features/media/useMediaElement";
import { formatDuration } from "@/lib/format";
import "./AudioPlayer.css";

export interface AudioPlayerProps {
  /** URL relativa do áudio (`/media/projects/{id}/audio?v=…`). */
  audioUrl: string;
  title: string;
  /** Começa a tocar ao montar (quando aberto por "Ouvir voz"). */
  autoPlay?: boolean;
  onMediaExpired?: () => void;
}

/** Áudio da apresentação com controles próprios (FR-017): tocar/pausar, progresso (setas = 5 s), tempo e volume. */
export function AudioPlayer({ audioUrl, title, autoPlay = false, onMediaExpired }: AudioPlayerProps) {
  const src = api.media.url(audioUrl);
  const { ref, setRef, onError } = useMediaElement<HTMLAudioElement>(src, onMediaExpired);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    if (autoPlay) ref.current?.play().catch(() => undefined);
  }, [autoPlay, ref]);

  const toggle = () => {
    const el = ref.current;
    if (!el) return;
    if (el.paused) el.play().catch(() => undefined);
    else el.pause();
  };

  const seek = (seconds: number) => {
    const el = ref.current;
    if (!el) return;
    el.currentTime = seconds;
    setCurrent(seconds);
  };

  return (
    <div className="aplayer" role="group" aria-label={`Áudio da apresentação de ${title}`}>
      <audio
        ref={setRef}
        src={src ?? undefined}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onDurationChange={(e) => setDuration(Number.isFinite(e.currentTarget.duration) ? e.currentTarget.duration : 0)}
        onError={onError}
      />
      <IconButton
        className="aplayer__toggle"
        icon={playing ? "pause" : "play"}
        iconSize={18}
        label={playing ? "Pausar áudio" : "Tocar áudio"}
        onClick={toggle}
      />
      <input
        className="aplayer__range aplayer__seek"
        type="range"
        min={0}
        max={duration || 0}
        step={5}
        value={Math.min(current, duration || 0)}
        disabled={!duration}
        onChange={(e) => seek(Number(e.currentTarget.value))}
        aria-label="Posição do áudio"
        aria-valuetext={`${formatDuration(current)} de ${formatDuration(duration)}`}
      />
      <span className="mono subtle aplayer__time">
        {formatDuration(current)} / {formatDuration(duration)}
      </span>
      <input
        className="aplayer__range aplayer__volume"
        type="range"
        min={0}
        max={1}
        step={0.1}
        value={volume}
        onChange={(e) => {
          const v = Number(e.currentTarget.value);
          setVolume(v);
          if (ref.current) ref.current.volume = v;
        }}
        aria-label="Volume"
        aria-valuetext={`${Math.round(volume * 100)}%`}
      />
    </div>
  );
}
