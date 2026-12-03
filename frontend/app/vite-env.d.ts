/// <reference types="vite/client" />

/** Variáveis de ambiente do frontend (contracts/routes.md §4). Nenhuma contém segredo. */
interface ImportMetaEnv {
  /** URL base da API no navegador. Padrão dev: http://localhost:8000 */
  readonly VITE_API_BASE_URL: string;
  /** URL absoluta do site (og:image e sitemap). Padrão dev: http://localhost:5173 */
  readonly VITE_PUBLIC_SITE_URL: string;
  /** Adaptador de API: "http" (backend real) ou "mock" (em memória). */
  readonly VITE_API_MODE: "http" | "mock";
  /** Pré-validação do vídeo (mesmo padrão do backend): 500 */
  readonly VITE_MAX_VIDEO_SIZE_MB: string;
  /** Pré-validação da duração do vídeo: 600 */
  readonly VITE_MAX_VIDEO_DURATION_SECONDS: string;
  /** Contador do editor da apresentação: 12000 */
  readonly VITE_NARRATION_TEXT_MAX_CHARS: string;
  /** Intervalo do polling de narração/áudio: 3000 */
  readonly VITE_POLL_INTERVAL_MS: string;
  /** Antecedência do aviso de expiração da sessão: 300 */
  readonly VITE_SESSION_WARNING_SECONDS: string;
  /** Duração da sessão simulada (só no modo mock): 7200 */
  readonly VITE_MOCK_SESSION_SECONDS: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
