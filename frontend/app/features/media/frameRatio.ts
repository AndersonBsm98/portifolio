/** Proporção do frame do player (contrato video-frame; research R1–R2). */

/** Proporção usada enquanto a do vídeo é desconhecida ou inválida. */
export const DEFAULT_FRAME_RATIO = 16 / 9;

const MIN_RATIO = 0.25;
const MAX_RATIO = 4;

/**
 * `width / height`, limitado a [0,25; 4]. Valores não finitos, zero ou negativos caem em 16:9.
 */
export function frameRatio(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return DEFAULT_FRAME_RATIO;
  }
  return Math.min(MAX_RATIO, Math.max(MIN_RATIO, width / height));
}
