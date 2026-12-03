import { useState } from "react";
import type { ProjectPrivate } from "@/api";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import type { Availability } from "@/lib/actions";
import { jobErrorMessage } from "@/lib/errors";
import { AudioPlayer } from "./AudioPlayer";

export interface AudioBlockProps {
  project: ProjectPrivate;
  availability: Availability;
  loading: boolean;
  onGenerate: () => void;
  onMediaExpired: () => void;
}

/** Áudio da apresentação no estúdio, por `audio_status` (FR-048; tasks.md T111). */
export function AudioBlock({ project: p, availability, loading, onGenerate, onMediaExpired }: AudioBlockProps) {
  const [listening, setListening] = useState(false);
  const unavailable = !availability.available ? availability.reason : undefined;
  const generate = (label: string) => (
    <Button
      variant="outline"
      size="sm"
      icon="mic"
      loading={loading}
      disabled={!availability.available}
      title={unavailable}
      aria-describedby={unavailable ? "audio-reason" : undefined}
      onClick={onGenerate}
    >
      {label}
    </Button>
  );

  switch (p.audio_status) {
    case "processing":
      return (
        <span className="audioblock__busy" aria-live="polite">
          <span className="spin" aria-hidden="true" />
          <span className="body muted">Gerando o áudio…</span>
        </span>
      );
    case "completed":
      if (!p.narration.audio_url) return null;
      return listening ? (
        <div className="audioblock__player">
          <AudioPlayer audioUrl={p.narration.audio_url} title={p.title} autoPlay onMediaExpired={onMediaExpired} />
        </div>
      ) : (
        <Button variant="outline" size="sm" icon="mic" onClick={() => setListening(true)}>
          Ouvir voz
        </Button>
      );
    case "outdated":
      return (
        <div className="audioblock__note">
          <span className="hint audioblock__warn">
            <Icon name="clock" size={14} />O áudio está desatualizado e não aparece para visitantes.
          </span>
          {generate("Gerar áudio novamente")}
        </div>
      );
    case "failed":
      return (
        <div className="audioblock__note">
          <span className="hint err">
            <Icon name="alert" size={14} />
            {jobErrorMessage(p.audio_error)}
          </span>
          {generate("Tentar de novo")}
        </div>
      );
    default:
      return (
        <>
          {generate("Gerar áudio")}
          {unavailable && (
            <span id="audio-reason" className="sr-only">
              {unavailable}
            </span>
          )}
        </>
      );
  }
}
