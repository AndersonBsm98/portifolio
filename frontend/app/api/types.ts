/**
 * Tipos espelhados do contrato REST do backend (specs/001-portfolio-backend/contracts/rest-api.md)
 * e de data-model.md §1. Em divergência, vale o contrato do backend.
 */

/* ───────────── Enumerações (data-model §1.1) ───────────── */

/** Ícones de projeto aceitos pelo backend (contrato §2.3). Desconhecido → "layers". */
export type ProjectIcon =
  | "layers"
  | "network"
  | "bar"
  | "database"
  | "cloud"
  | "code"
  | "parking"
  | "book"
  | "rocket"
  | "film";

export const PROJECT_ICON_VALUES: readonly ProjectIcon[] = [
  "layers",
  "network",
  "bar",
  "database",
  "cloud",
  "code",
  "parking",
  "book",
  "rocket",
  "film",
];

export type PublicationStatus = "draft" | "published";
export type UploadStatus = "empty" | "uploading" | "ready" | "failed";
export type NarrationStatus = "pending" | "processing" | "completed" | "failed";
export type AudioStatus = "none" | "processing" | "completed" | "failed" | "outdated";

/** Motivos de falha de job (`narration_error` / `audio_error`), contrato §6. */
export type JobError =
  | "TIMEOUT"
  | "INTERRUPTED"
  | "AI_UNAVAILABLE"
  | "INVALID_OUTPUT"
  | "VIDEO_UNREADABLE"
  | "TTS_FAILED"
  /* feature 006 — Gemini (contrato narration-api §7) */
  | "KEY_MISSING"
  | "KEY_INVALID"
  | "PERMISSION_DENIED"
  | "MODEL_UNAVAILABLE"
  | "NO_FREE_MODEL"
  | "BILLING_REQUIRED"
  | "RATE_LIMITED"
  | "QUOTA_EXHAUSTED"
  | "FILE_PROCESSING_TIMEOUT"
  | "CONNECTION_FAILED"
  | "SERVER_ERROR"
  | "API_ERROR"
  | "VIDEO_NOT_FOUND"
  | "VIDEO_FORMAT"
  | "VIDEO_TOO_LONG"
  | "TOKEN_LIMIT"
  | "UPLOAD_FAILED"
  | "FILE_PROCESSING_FAILED"
  | "EMPTY_RESPONSE"
  | "TRUNCATED"
  | "INVALID_JSON"
  | "BLOCKED"
  | "TIMESTAMPS_INCONSISTENT"
  | "VALIDATION_FAILED"
  | "PERSISTENCE_FAILED";

export const JOB_ERRORS: readonly JobError[] = [
  "TIMEOUT",
  "INTERRUPTED",
  "AI_UNAVAILABLE",
  "INVALID_OUTPUT",
  "VIDEO_UNREADABLE",
  "TTS_FAILED",
  "KEY_MISSING",
  "KEY_INVALID",
  "PERMISSION_DENIED",
  "MODEL_UNAVAILABLE",
  "NO_FREE_MODEL",
  "BILLING_REQUIRED",
  "RATE_LIMITED",
  "QUOTA_EXHAUSTED",
  "FILE_PROCESSING_TIMEOUT",
  "CONNECTION_FAILED",
  "SERVER_ERROR",
  "API_ERROR",
  "VIDEO_NOT_FOUND",
  "VIDEO_FORMAT",
  "VIDEO_TOO_LONG",
  "TOKEN_LIMIT",
  "UPLOAD_FAILED",
  "FILE_PROCESSING_FAILED",
  "EMPTY_RESPONSE",
  "TRUNCATED",
  "INVALID_JSON",
  "BLOCKED",
  "TIMESTAMPS_INCONSISTENT",
  "VALIDATION_FAILED",
  "PERSISTENCE_FAILED",
];

/** Os 24 códigos de erro do contrato §6. */
export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "INVALID_CREDENTIALS"
  | "TOO_MANY_ATTEMPTS"
  | "UNAUTHORIZED"
  | "PROJECT_NOT_FOUND"
  | "ALREADY_PUBLISHED"
  | "PROJECT_PUBLISHED"
  | "PUBLISH_VALIDATION_FAILED"
  | "JOB_IN_PROGRESS"
  | "UPLOAD_IN_PROGRESS"
  | "NARRATION_IN_PROGRESS"
  | "NARRATION_EXISTS"
  | "NARRATION_TEXT_REQUIRED"
  | "AUDIO_IN_PROGRESS"
  | "VIDEO_REQUIRED"
  | "VIDEO_TOO_LARGE"
  | "VIDEO_TOO_LONG"
  | "VIDEO_INVALID"
  | "UNSUPPORTED_MEDIA"
  | "RANGE_NOT_SATISFIABLE"
  | "AI_DAILY_LIMIT"
  | "AI_UNAVAILABLE"
  | "TTS_UNAVAILABLE"
  | "AI_NOT_CONFIGURED"
  | "NARRATION_SEGMENT_COUNT"
  | "NARRATION_DRAFT_REQUIRED"
  | "NARRATION_SEGMENTED"
  | "EXPERIENCE_NOT_FOUND"
  | "CERTIFICATION_NOT_FOUND"
  | "INTERNAL_ERROR";

export const API_ERROR_CODES: readonly ApiErrorCode[] = [
  "VALIDATION_ERROR",
  "INVALID_CREDENTIALS",
  "TOO_MANY_ATTEMPTS",
  "UNAUTHORIZED",
  "PROJECT_NOT_FOUND",
  "ALREADY_PUBLISHED",
  "PROJECT_PUBLISHED",
  "PUBLISH_VALIDATION_FAILED",
  "JOB_IN_PROGRESS",
  "UPLOAD_IN_PROGRESS",
  "NARRATION_IN_PROGRESS",
  "NARRATION_EXISTS",
  "NARRATION_TEXT_REQUIRED",
  "AUDIO_IN_PROGRESS",
  "VIDEO_REQUIRED",
  "VIDEO_TOO_LARGE",
  "VIDEO_TOO_LONG",
  "VIDEO_INVALID",
  "UNSUPPORTED_MEDIA",
  "RANGE_NOT_SATISFIABLE",
  "AI_DAILY_LIMIT",
  "AI_UNAVAILABLE",
  "TTS_UNAVAILABLE",
  "AI_NOT_CONFIGURED",
  "NARRATION_SEGMENT_COUNT",
  "NARRATION_DRAFT_REQUIRED",
  "NARRATION_SEGMENTED",
  "EXPERIENCE_NOT_FOUND",
  "CERTIFICATION_NOT_FOUND",
  "INTERNAL_ERROR",
];

/* ───────────── Projetos (data-model §1.2 e §1.3) ───────────── */

/* ───────────── Narração segmentada (feature 006, contracts/narration-api.md) ───────────── */

/** Trecho da narração; horários em segundos (resolução 0,1 s). */
export interface Segment {
  start: number;
  end: number;
  text: string;
}

export type NarrationWarningCode = "SPEECH_RATE_HIGH" | "SPEECH_RATE_LOW" | "LOW_COVERAGE" | "REPETITION";

export interface NarrationWarning {
  code: NarrationWarningCode;
  segment_index: number | null;
  detail: string;
}

export interface NarrationDoc {
  language: string;
  duration_seconds: number;
  segments: Segment[];
  warnings: NarrationWarning[];
  source: "generated" | "edited";
  model: string | null;
  generated_at: string | null;
}

export type NarrationStage =
  | "validating_video"
  | "uploading"
  | "processing_remote"
  | "generating"
  | "validating_response"
  | "saving";

export interface NarrationMetrics {
  elapsed_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
}

export interface Narration {
  /** Texto corrido da narração aprovada (segmentos) ou Markdown antigo. */
  text: string | null;
  /** Só quando `audio_status = completed` (áudio Piper da narração antiga). */
  audio_url: string | null;
  /** Trechos da narração APROVADA; `null` na narração antiga em Markdown. */
  segments?: Segment[] | null;
  format?: "segments" | "markdown";
}

/** `GET /projects` e `GET /projects/{id}` sem token (só publicados). */
export interface ProjectPublic {
  id: string;
  icon: ProjectIcon;
  title: string;
  description: string;
  technologies: string[];
  technical_spec: string | null;
  duration_seconds: number | null;
  /** URL relativa (`/media/projects/{id}/video?v=…`). */
  video_url: string | null;
  thumbnail_url: string | null;
  /** `null` quando não há texto de apresentação. */
  narration: Narration | null;
  published_at: string | null;
}

export interface VideoInfo {
  url: string | null;
  size_bytes: number | null;
  original_filename: string | null;
}

/** Respostas com token (rascunhos e publicados). */
export interface ProjectPrivate extends Omit<ProjectPublic, "narration"> {
  /** Sempre objeto no modo privado (campos podem ser `null`). */
  narration: Narration;
  status: PublicationStatus;
  upload_status: UploadStatus;
  ai_context: string | null;
  video: VideoInfo | null;
  narration_status: NarrationStatus;
  narration_error: JobError | null;
  narration_generated_at: string | null;
  audio_status: AudioStatus;
  audio_error: JobError | null;
  created_at: string;
  updated_at: string;
}

/** `true` quando a resposta é a visão privada (tem os estados de gerenciamento). */
export function isProjectPrivate(p: ProjectPublic | ProjectPrivate): p is ProjectPrivate {
  return "status" in p && "upload_status" in p;
}

/** `POST /projects` (contrato §2.3, D-13). */
export interface ProjectCreate {
  title: string;
  description?: string;
  technologies?: string[];
  icon?: ProjectIcon;
  ai_context?: string | null;
  technical_spec?: string | null;
}

/** `PATCH /projects/{id}`: só os campos alterados; `null` só em `ai_context`, `technical_spec`, `narration_text`. */
export interface ProjectUpdate {
  title?: string;
  description?: string;
  technologies?: string[];
  icon?: ProjectIcon;
  ai_context?: string | null;
  technical_spec?: string | null;
  narration_text?: string | null;
}

/** Resposta de `POST /projects/{id}/publish` (GAP-05: `warnings` opcional). */
export interface PublishResponse extends ProjectPrivate {
  warnings?: string[];
}

/* ───────────── Autenticação e jobs (data-model §1.4) ───────────── */

export interface LoginRequest {
  username: string;
  password: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

export interface Me {
  id: string;
  username: string;
  expires_at: string;
}

export interface JobAccepted {
  project_id: string;
  job: "narration" | "audio";
  status: "processing";
  status_url: string;
}

export interface NarrationState {
  project_id: string;
  narration_status: NarrationStatus;
  narration_error: JobError | null;
  narration_started_at: string | null;
  narration_generated_at: string | null;
  prompt_version: string | null;
  text: string | null;
  audio_status: AudioStatus;
  audio_error: JobError | null;
  audio_url: string | null;
  /* feature 006 (aditivos) */
  narration_error_message?: string | null;
  narration_stage?: NarrationStage | null;
  model?: string | null;
  metrics?: NarrationMetrics | null;
  draft?: NarrationDoc | null;
  draft_updated_at?: string | null;
  approved?: NarrationDoc | null;
  approved_at?: string | null;
}

export interface ErrorDetail {
  field: string;
  issue: string;
}

/* ───────────── Interface do cliente (contracts/api-consumption.md §1) ───────────── */

export interface RequestOptions {
  signal?: AbortSignal;
}

export interface GetProjectOptions extends RequestOptions {
  /** Envia o Bearer (visão privada) quando há sessão. */
  auth?: boolean;
}

export type UploadPhase = "uploading" | "finalizing";

export interface UploadProgress {
  phase: UploadPhase;
  loaded: number;
  total: number;
  /** 0–100, porcentagem real de bytes enviados. */
  percent: number;
}

export interface UploadOptions extends RequestOptions {
  onProgress?: (progress: UploadProgress) => void;
}

export interface AuthApi {
  login(username: string, password: string, opts?: RequestOptions): Promise<TokenResponse>;
  me(opts?: RequestOptions): Promise<Me>;
}

export interface ProjectsApi {
  listPublished(opts?: RequestOptions): Promise<ProjectPublic[]>;
  listDrafts(opts?: RequestOptions): Promise<ProjectPrivate[]>;
  get(id: string, opts?: GetProjectOptions): Promise<ProjectPublic | ProjectPrivate>;
  create(input: ProjectCreate, opts?: RequestOptions): Promise<ProjectPrivate>;
  update(id: string, patch: ProjectUpdate, opts?: RequestOptions): Promise<ProjectPrivate>;
  publish(id: string, opts?: RequestOptions): Promise<PublishResponse>;
  unpublish(id: string, opts?: RequestOptions): Promise<ProjectPrivate>;
  remove(id: string, opts?: RequestOptions): Promise<void>;
}

/* ───────────── Trajetória (/experiences) ───────────── */

export type ExperienceKind = "work" | "education";

export interface ExperienceInput {
  kind: ExperienceKind;
  period: string;
  title: string;
  organization: string;
  location: string | null;
  summary: string;
  /** No máximo um item; criar outro `true` desmarca o anterior. */
  current: boolean;
}

export interface Experience extends ExperienceInput {
  id: string;
}

export interface ExperiencesApi {
  list(opts?: RequestOptions): Promise<Experience[]>;
  create(input: ExperienceInput, opts?: RequestOptions): Promise<Experience>;
  remove(id: string, opts?: RequestOptions): Promise<void>;
}

/* ───────────── Certificações (specs/007, contracts/certifications-api.md) ───────────── */

export interface CertificationInput {
  name: string;
  /** `AAAA-MM`. */
  issued: string;
  /** Só `https`. */
  credential_url: string | null;
  issuer: string | null;
  type: string | null;
}

export interface Certification extends CertificationInput {
  id: string;
}

export interface CertificationsApi {
  list(opts?: RequestOptions): Promise<Certification[]>;
  create(input: CertificationInput, opts?: RequestOptions): Promise<Certification>;
  /** `PUT`: substitui todos os campos. */
  update(id: string, input: CertificationInput, opts?: RequestOptions): Promise<Certification>;
  remove(id: string, opts?: RequestOptions): Promise<void>;
}

export interface UploadApi {
  video(id: string, file: File, opts?: UploadOptions): Promise<ProjectPrivate>;
}

export interface NarrationApi {
  start(id: string, overwrite: boolean, opts?: RequestOptions): Promise<JobAccepted>;
  state(id: string, opts?: RequestOptions): Promise<NarrationState>;
  startAudio(id: string, opts?: RequestOptions): Promise<JobAccepted>;
  /** `PUT /projects/{id}/narration/draft`: salva a edição (texto e horários) na narração em revisão. */
  saveDraft(id: string, segments: Segment[], opts?: RequestOptions): Promise<NarrationState>;
  /** `POST /projects/{id}/narration/approve`: a narração em revisão vira a aprovada (visível ao visitante). */
  approve(id: string, opts?: RequestOptions): Promise<NarrationState>;
}

export interface MediaApi {
  /** URL absoluta para `<video>`, `<audio>`, `<img>`; `null` para `null`. */
  url(relative: string | null | undefined): string | null;
}

/** Tudo o que os componentes podem pedir à API. `http` e `mock` têm a mesma forma. */
export interface Api {
  auth: AuthApi;
  projects: ProjectsApi;
  experiences: ExperiencesApi;
  certifications: CertificationsApi;
  upload: UploadApi;
  narration: NarrationApi;
  media: MediaApi;
}
