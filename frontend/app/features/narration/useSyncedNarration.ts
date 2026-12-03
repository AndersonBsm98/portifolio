/**
 * Narração sonora sincronizada com o vídeo (feature 006, T053; contrato ui-narration §4).
 *
 * A voz é sintetizada NO NAVEGADOR do visitante (Web Speech API), a partir dos trechos aprovados que
 * já vieram na página: nenhuma chamada de rede, nenhum custo e nenhuma chamada ao Gemini (FR-007).
 * O áudio original do vídeo não é alterado. Regras:
 * - fala só com `enabled` e o vídeo tocando;
 * - ao ENTRAR num trecho (até 1,5 s depois do início), cancela o que estiver falando e fala o trecho;
 *   pulando para o meio de um trecho, fica em silêncio até o próximo;
 * - pause, busca, fim, desligar e desmontar cancelam a fala; nunca há duas falas ao mesmo tempo.
 */
import { useEffect, useRef, useState } from "react";
import type { Segment } from "@/api";

export const ENTRY_WINDOW_S = 1.5;
export const VOICE_WAIT_MS = 2000;
const RATE_MIN = 1.0;
const RATE_MAX = 1.3;
const WPS_AT_RATE_1 = 2.3;

export interface SyncedNarration {
  /** Trecho em que o vídeo está agora (para o destaque); `null` fora dos trechos. */
  currentIndex: number | null;
  speaking: boolean;
  /** `false` sem `speechSynthesis` ou sem voz em português: o controle de voz não aparece. */
  supported: boolean;
}

function synth(): SpeechSynthesis | null {
  return typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
}

/** `rate = clamp(palavras ÷ (duração × 2,3), 1,0, 1,3)`. */
export function speechRate(segment: Segment): number {
  const words = segment.text.trim().split(/\s+/).filter(Boolean).length;
  const duration = Math.max(segment.end - segment.start, 0.1);
  const rate = words / (duration * WPS_AT_RATE_1);
  return Math.min(RATE_MAX, Math.max(RATE_MIN, Math.round(rate * 100) / 100));
}

export function pickVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const lang = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  return voices.find((v) => lang(v) === "pt-br") ?? voices.find((v) => lang(v).startsWith("pt")) ?? null;
}

export function segmentAt(segments: Segment[], t: number): number {
  return segments.findIndex((s) => s.start <= t && t < s.end);
}

/** Espera as vozes (até 2 s pelo `voiceschanged`) e devolve a voz em português, se houver. */
function useVoice(): { voice: SpeechSynthesisVoice | null; supported: boolean } {
  const [state, setState] = useState<{ voice: SpeechSynthesisVoice | null; supported: boolean }>(() => {
    const s = synth();
    const voice = s ? pickVoice(s.getVoices()) : null;
    return { voice, supported: Boolean(s && voice) };
  });

  useEffect(() => {
    const s = synth();
    if (!s || state.voice) return;
    let done = false;
    const check = () => {
      const voice = pickVoice(s.getVoices());
      if (voice && !done) {
        done = true;
        setState({ voice, supported: true });
      }
    };
    s.addEventListener?.("voiceschanged", check);
    const timer = window.setTimeout(() => {
      check();
      done = true;
    }, VOICE_WAIT_MS);
    return () => {
      done = true;
      window.clearTimeout(timer);
      s.removeEventListener?.("voiceschanged", check);
    };
  }, [state.voice]);

  return state;
}

export function useSyncedNarration(
  video: HTMLVideoElement | null,
  segments: Segment[],
  enabled: boolean,
): SyncedNarration {
  const { voice, supported } = useVoice();
  const [currentIndex, setCurrentIndex] = useState<number | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const latest = useRef({ segments, enabled, voice });
  latest.current = { segments, enabled, voice };
  /** Último trecho em que o vídeo entrou (falado ou não) nesta passagem. */
  const lastIndex = useRef<number | null>(null);

  useEffect(() => {
    const s = synth();
    if (!video || !s) return;

    const cancel = () => {
      s.cancel();
      setSpeaking(false);
    };

    const speak = (i: number) => {
      const seg = latest.current.segments[i];
      if (!seg) return;
      s.cancel(); // nunca duas falas ao mesmo tempo
      const u = new SpeechSynthesisUtterance(seg.text);
      u.lang = "pt-BR";
      if (latest.current.voice) u.voice = latest.current.voice;
      u.rate = speechRate(seg);
      u.volume = video.muted ? 0 : video.volume;
      u.onstart = () => setSpeaking(true);
      u.onend = () => setSpeaking(false);
      u.onerror = () => setSpeaking(false);
      s.speak(u);
    };

    /** Aplica a regra de entrada à posição atual. */
    const evaluate = () => {
      const { segments: segs, enabled: on } = latest.current;
      const t = video.currentTime;
      const i = segmentAt(segs, t);
      setCurrentIndex(i >= 0 ? i : null);
      if (!on || video.paused || video.ended || i < 0 || i === lastIndex.current) return;
      lastIndex.current = i;
      const seg = segs[i];
      if (seg && t - seg.start <= ENTRY_WINDOW_S) speak(i);
    };

    let frame = 0;
    const loop = () => {
      evaluate();
      frame = window.requestAnimationFrame(loop);
    };
    const onPlay = () => {
      lastIndex.current = null;
      window.cancelAnimationFrame(frame);
      loop();
    };
    const onStop = () => {
      window.cancelAnimationFrame(frame);
      lastIndex.current = null;
      cancel();
    };
    const onSeeking = () => {
      lastIndex.current = null;
      cancel();
    };
    const onVolume = () => {
      const i = lastIndex.current;
      const seg = i !== null ? latest.current.segments[i] : undefined;
      if (!s.speaking || i === null || !seg) return;
      if (video.currentTime - seg.start <= ENTRY_WINDOW_S) speak(i);
    };

    video.addEventListener("play", onPlay);
    video.addEventListener("timeupdate", evaluate);
    video.addEventListener("pause", onStop);
    video.addEventListener("ended", onStop);
    video.addEventListener("seeking", onSeeking);
    video.addEventListener("seeked", evaluate);
    video.addEventListener("volumechange", onVolume);
    if (!video.paused) loop();
    else evaluate();

    return () => {
      window.cancelAnimationFrame(frame);
      video.removeEventListener("play", onPlay);
      video.removeEventListener("timeupdate", evaluate);
      video.removeEventListener("pause", onStop);
      video.removeEventListener("ended", onStop);
      video.removeEventListener("seeking", onSeeking);
      video.removeEventListener("seeked", evaluate);
      video.removeEventListener("volumechange", onVolume);
      lastIndex.current = null;
      s.cancel();
    };
  }, [video]);

  // Ligar: se o vídeo já estiver tocando, aplica a entrada ao trecho atual. Desligar: cancela.
  useEffect(() => {
    const s = synth();
    if (!s) return;
    lastIndex.current = null;
    if (!enabled) {
      s.cancel();
      setSpeaking(false);
      return;
    }
    if (video && !video.paused) video.dispatchEvent(new Event("timeupdate"));
  }, [enabled, video]);

  return { currentIndex, speaking, supported };
}
