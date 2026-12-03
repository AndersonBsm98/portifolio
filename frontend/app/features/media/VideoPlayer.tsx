import { useCallback, useEffect, useState, type CSSProperties, type SyntheticEvent } from "react";
import { api } from "@/api";
import { Icon } from "@/components/ui/Icon";
import { formatDuration } from "@/lib/format";
import { DEFAULT_FRAME_RATIO, frameRatio } from "./frameRatio";
import { useMediaElement } from "./useMediaElement";
import "./VideoPlayer.css";

export interface VideoPlayerProps {
  title: string;
  /** URL relativa do contrato (`/media/projects/{id}/video?v=…`). */
  videoUrl: string;
  thumbnailUrl?: string | null;
  durationSeconds?: number | null;
  /** Nome do arquivo na pílula superior (só no estúdio). */
  fileName?: string | null;
  /** Falha de carga (link de rascunho expirado): o projeto é relido uma vez (FR-018). */
  onMediaExpired?: () => void;
  /** O `<video>` nativo, ao montar e desmontar (narração sincronizada, feature 006). */
  onVideoElement?: (el: HTMLVideoElement | null) => void;
}

/**
 * `.frame` do protótipo. Antes do play: capa, grade decorativa, botão de play e duração. No play,
 * monta o `<video controls>` nativo (busca, volume, tela cheia e teclado) com `preload="none"`,
 * que toca por partes sem baixar o arquivo inteiro (FR-016).
 *
 * O frame segue a proporção do vídeo (contrato video-frame): 16:9 até conhecê-la, depois a da capa
 * (`onLoad`) ou, sem capa, a do vídeo (`loadedmetadata`). Uma vez medida, não muda mais.
 */
export function VideoPlayer({
  title,
  videoUrl,
  thumbnailUrl,
  durationSeconds,
  fileName,
  onMediaExpired,
  onVideoElement,
}: VideoPlayerProps) {
  const [started, setStarted] = useState(false);
  const [ratio, setRatio] = useState<number | null>(null);
  const src = api.media.url(videoUrl);
  const poster = api.media.url(thumbnailUrl) ?? undefined;
  const { ref, setRef, onError } = useMediaElement<HTMLVideoElement>(src, onMediaExpired);
  const setVideoRef = useCallback(
    (el: HTMLVideoElement | null) => {
      setRef(el);
      onVideoElement?.(el);
    },
    [setRef, onVideoElement],
  );

  useEffect(() => {
    if (!started || !ref.current) return;
    ref.current.focus();
    ref.current.play().catch(() => {
      // Autoplay recusado ou fonte inválida: os controles nativos continuam disponíveis.
    });
  }, [started, ref]);

  const current = ratio ?? DEFAULT_FRAME_RATIO;
  const frameProps = {
    style: { "--frame-ratio": String(current) } as CSSProperties,
    "data-ratio": current.toFixed(3),
  };
  const onCoverLoad = (e: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = e.currentTarget;
    setRatio((r) => r ?? frameRatio(naturalWidth, naturalHeight));
  };
  const onLoadedMetadata = (e: SyntheticEvent<HTMLVideoElement>) => {
    const { videoWidth, videoHeight } = e.currentTarget;
    setRatio((r) => r ?? frameRatio(videoWidth, videoHeight));
  };

  if (started && src) {
    return (
      <div className="frame frame--fit frame--playing" {...frameProps}>
        <video
          ref={setVideoRef}
          src={src}
          poster={poster}
          preload="none"
          controls
          playsInline
          onError={onError}
          onLoadedMetadata={onLoadedMetadata}
          aria-label={`Vídeo de ${title}`}
        />
      </div>
    );
  }

  return (
    <div className="frame frame--fit" {...frameProps}>
      {poster ? (
        <img className="frame__cover" src={poster} alt="" width={1280} height={720} decoding="async" onLoad={onCoverLoad} />
      ) : (
        <>
          <div className="frame__grid" aria-hidden="true" />
          <div className="frame__bars" aria-hidden="true">
            {Array.from({ length: 7 }, (_, i) => (
              <i key={i} />
            ))}
          </div>
        </>
      )}
      <button
        type="button"
        className="frame__play"
        aria-label={`Reproduzir vídeo de ${title}`}
        onClick={() => setStarted(true)}
        disabled={!src}
      >
        <Icon name="play" size={24} />
      </button>
      {fileName && <span className="frame__pill frame__name mono">{fileName}</span>}
      {durationSeconds ? (
        <span className="frame__pill frame__time mono">
          <span className="sr-only">Duração </span>
          {formatDuration(durationSeconds)}
        </span>
      ) : null}
    </div>
  );
}
