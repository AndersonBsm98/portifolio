/**
 * Painel de envio do vídeo no estúdio (FR-037–FR-042; tasks.md T100, T101), portando `.upload`,
 * `.upload--empty`, `.upload__meta` e `.progress` do protótipo.
 */
import { useEffect, useRef, useState, type DragEvent } from "react";
import type { ProjectPrivate } from "@/api";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Icon } from "@/components/ui/Icon";
import { IconSquare } from "@/components/ui/Panel";
import { Progress } from "@/components/ui/Progress";
import { VideoPlayer } from "@/features/media/VideoPlayer";
import type { Availability } from "@/lib/actions";
import { formatBytes, formatDuration } from "@/lib/format";
import type { UseUpload } from "./useUpload";
import { MAX_VIDEO_MB, MAX_VIDEO_MINUTES } from "./validateVideoFile";
import "@/components/ui/Panel.css";
import "./VideoUploader.css";

const POLL_MS = Number(import.meta.env.VITE_POLL_INTERVAL_MS) || 3000;
const LIMITS_TEXT = `MP4 (H.264) até ${MAX_VIDEO_MB} MB e ${MAX_VIDEO_MINUTES} minutos`;

export interface VideoUploaderProps {
  project: ProjectPrivate;
  upload: UseUpload;
  availability: { upload: Availability; narrate: Availability };
  reload: () => void;
  onMediaExpired: () => void;
  /** "Narrar projeto com IA" (US6); sem ele o botão fica indisponível. */
  onNarrate?: () => void;
}

export function VideoUploader({ project: p, upload, availability, reload, onMediaExpired, onNarrate }: VideoUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [confirmReplace, setConfirmReplace] = useState(false);
  const { state } = upload;
  const remoteUploading = p.upload_status === "uploading" && !upload.active;

  // Envio de outra sessão: relê o projeto até o estado mudar (data-model §4).
  useEffect(() => {
    if (!remoteUploading) return;
    const t = window.setInterval(reload, POLL_MS);
    return () => window.clearInterval(t);
  }, [remoteUploading, reload]);

  // Envio terminou ou foi cancelado: fecha a confirmação de cancelar.
  useEffect(() => {
    if (!upload.active) setConfirmCancel(false);
  }, [upload.active]);

  const pick = () => inputRef.current?.click();
  const onFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (file && availability.upload.available) upload.start(file);
  };

  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      accept="video/mp4,.mp4"
      className="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      data-testid="video-file"
      onChange={(e) => {
        onFiles(e.currentTarget.files);
        e.currentTarget.value = "";
      }}
    />
  );

  const reason = state.phase === "rejected" || state.phase === "failed" ? state.reason : null;
  const uploadBlocked = !availability.upload.available ? availability.upload.reason : null;

  /* ── Enviando nesta aba ── */
  if (state.phase === "uploading" || state.phase === "finalizing" || state.phase === "validating") {
    const finalizing = state.phase === "finalizing";
    const validating = state.phase === "validating";
    return (
      <section className="panel upload" aria-label="Envio do vídeo" aria-busy="true">
        <div className="frame">
          {"previewUrl" in state && (
            <video className="upload__preview" src={state.previewUrl} muted playsInline preload="metadata" aria-hidden="true" />
          )}
          <span className="frame__pill frame__name mono">{state.fileName}</span>
        </div>
        <div className="upload__meta">
          <div className="upload__info">
            <div className="label upload__name">{state.fileName}</div>
            <div className="mono subtle" aria-live="polite">
              {validating
                ? "Conferindo o arquivo…"
                : finalizing
                  ? `${formatBytes(state.size)} · Validando vídeo…`
                  : `${formatBytes(state.size)} · ${state.percent}%`}
            </div>
          </div>
          <div className="upload__actions">
            {finalizing || validating ? (
              <span className="upload__validating">
                <span className="spin" aria-hidden="true" />
                <span className="body muted">{validating ? "Conferindo…" : "Validando vídeo…"}</span>
              </span>
            ) : (
              <Badge tone="warning" icon="clock">
                Enviando
              </Badge>
            )}
            {!validating && (
              <Button variant="ghost" size="sm" icon="x" onClick={() => setConfirmCancel(true)}>
                Cancelar envio
              </Button>
            )}
          </div>
        </div>
        {state.phase === "uploading" && <Progress value={state.percent} label="Progresso do envio do vídeo" />}
        <ConfirmDialog
          open={confirmCancel}
          title="Cancelar envio?"
          text="O envio será interrompido e o painel volta ao estado anterior."
          confirmLabel="Cancelar envio"
          cancelLabel="Continuar enviando"
          destructive
          onConfirm={() => {
            setConfirmCancel(false);
            upload.cancel();
          }}
          onCancel={() => setConfirmCancel(false)}
        />
      </section>
    );
  }

  /* ── Envio em andamento em outra aba ou sessão ── */
  if (remoteUploading) {
    return (
      <section className="panel upload upload--remote" aria-label="Envio do vídeo" aria-busy="true">
        <IconSquare icon="clock" />
        <div className="card-title">Envio em andamento em outra sessão</div>
        <p className="body muted">Esta página se atualiza sozinha quando o envio terminar.</p>
      </section>
    );
  }

  /* ── Vídeo pronto (ou vídeo anterior mantido depois de uma falha) ── */
  if (p.video_url) {
    const published = p.status === "published";
    return (
      <section className="panel upload" aria-label="Vídeo do projeto">
        {fileInput}
        <VideoPlayer
          key={p.video_url}
          title={p.title}
          videoUrl={p.video_url}
          thumbnailUrl={p.thumbnail_url}
          durationSeconds={p.duration_seconds}
          fileName={p.video?.original_filename}
          onMediaExpired={onMediaExpired}
        />
        <div className="upload__meta">
          <div className="upload__info">
            <div className="label upload__name">{p.video?.original_filename ?? "Vídeo do projeto"}</div>
            <div className="mono subtle">
              {[p.video?.size_bytes ? formatBytes(p.video.size_bytes) : null, p.duration_seconds ? formatDuration(p.duration_seconds) : null]
                .filter(Boolean)
                .join(" · ")}
            </div>
          </div>
          <div className="upload__actions">
            <Button variant="ghost" size="sm" icon="refresh" disabled={!availability.upload.available} onClick={() => setConfirmReplace(true)}>
              Trocar vídeo
            </Button>
            <Button
              variant="spark"
              size="sm"
              disabled={!onNarrate || !availability.narrate.available}
              aria-describedby={!availability.narrate.available ? "narrate-reason" : undefined}
              onClick={onNarrate}
            >
              Narrar projeto com IA
            </Button>
          </div>
        </div>
        {!availability.narrate.available && (
          <span id="narrate-reason" className="hint upload__hint">
            {availability.narrate.reason}
          </span>
        )}
        {reason && (
          <p className="hint err upload__hint" role="alert">
            <Icon name="alert" size={14} />
            {reason} O vídeo anterior continua valendo.
          </p>
        )}
        <ConfirmDialog
          open={confirmReplace}
          title="Trocar vídeo?"
          text={
            <>
              A apresentação atual será mantida e você poderá regerá-la depois.
              {published && " O novo vídeo passa a valer para visitantes assim que o envio terminar."}
            </>
          }
          confirmLabel="Escolher novo vídeo"
          onConfirm={() => {
            setConfirmReplace(false);
            upload.clear();
            pick();
          }}
          onCancel={() => setConfirmReplace(false)}
        />
      </section>
    );
  }

  /* ── Sem vídeo (vazio ou falha) ── */
  const failed = reason ?? (p.upload_status === "failed" ? "O último envio falhou. Escolha outro arquivo." : null);
  const onDrag = (e: DragEvent, over: boolean) => {
    e.preventDefault();
    if (availability.upload.available) setDragging(over);
  };
  return (
    <section
      className={dragging ? "upload upload--empty is-drag" : "upload upload--empty"}
      aria-label="Envio do vídeo"
      onDragEnter={(e) => onDrag(e, true)}
      onDragOver={(e) => onDrag(e, true)}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        onFiles(e.dataTransfer.files);
      }}
    >
      {fileInput}
      <IconSquare icon="upload" />
      <div className="card-title">Envie o vídeo do projeto</div>
      <p className="body muted">Arraste um arquivo {LIMITS_TEXT}.</p>
      {failed && (
        <p className="hint err upload__hint" role="alert">
          <Icon name="alert" size={14} />
          {failed}
        </p>
      )}
      <Button
        variant="outline"
        size="sm"
        icon="film"
        disabled={!availability.upload.available}
        aria-describedby={uploadBlocked ? "upload-reason" : undefined}
        onClick={() => {
          upload.clear();
          pick();
        }}
      >
        {failed ? "Escolher outro arquivo" : "Escolher arquivo"}
      </Button>
      {uploadBlocked && (
        <span id="upload-reason" className="hint">
          {uploadBlocked}
        </span>
      )}
    </section>
  );
}
