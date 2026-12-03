/**
 * Só uma mídia toca por vez (FR-017): quando um `<video>`/`<audio>` registrado começa a tocar,
 * os demais são pausados.
 */
const elements = new Set<HTMLMediaElement>();

function onPlay(event: Event) {
  const playing = event.currentTarget as HTMLMediaElement;
  for (const el of elements) {
    if (el !== playing && !el.paused) el.pause();
  }
}

/** Registra o elemento; devolve a função que remove o registro. */
export function registerMedia(el: HTMLMediaElement): () => void {
  elements.add(el);
  el.addEventListener("play", onPlay);
  return () => {
    el.removeEventListener("play", onPlay);
    elements.delete(el);
  };
}

/** Pausa todas as mídias registradas (ex.: ao sair da página). */
export function pauseAllMedia(): void {
  for (const el of elements) if (!el.paused) el.pause();
}
