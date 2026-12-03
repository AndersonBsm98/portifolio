/**
 * useSyncedNarration (feature 006, T051): cada linha da tabela de ui-narration §4, com
 * `speechSynthesis` falso (registra speak/cancel) e um `<video>` com tempo e eventos controlados.
 */
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Segment } from "@/api";
import { pickVoice, speechRate, useSyncedNarration } from "@/features/narration/useSyncedNarration";

const SEGMENTS: Segment[] = [
  { start: 0, end: 4, text: "Tela inicial do aplicativo de estacionamento." },
  { start: 4, end: 10, text: "O painel mostra a ocupação das vagas e o histórico de cada placa." },
  { start: 12, end: 20, text: "As tarifas são calculadas automaticamente." },
];

type Call = { kind: "speak"; text: string; rate: number; volume: number; lang: string } | { kind: "cancel" };

class FakeUtterance {
  text: string;
  lang = "";
  rate = 1;
  volume = 1;
  voice: SpeechSynthesisVoice | null = null;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(text: string) {
    this.text = text;
  }
}

function installSpeech(voices = [{ lang: "pt-BR", name: "Voz BR" }]) {
  const calls: Call[] = [];
  const synth = {
    speaking: false,
    getVoices: () => voices as unknown as SpeechSynthesisVoice[],
    speak: (u: FakeUtterance) => {
      calls.push({ kind: "speak", text: u.text, rate: u.rate, volume: u.volume, lang: u.lang });
      synth.speaking = true;
    },
    cancel: () => {
      calls.push({ kind: "cancel" });
      synth.speaking = false;
    },
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };
  Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
  Object.defineProperty(window, "SpeechSynthesisUtterance", { value: FakeUtterance, configurable: true });
  vi.stubGlobal("SpeechSynthesisUtterance", FakeUtterance);
  return { calls, synth };
}

function fakeVideo() {
  const video = document.createElement("video");
  let time = 0;
  let paused = true;
  Object.defineProperty(video, "currentTime", { get: () => time, set: (v: number) => (time = v), configurable: true });
  Object.defineProperty(video, "paused", { get: () => paused, configurable: true });
  Object.defineProperty(video, "ended", { get: () => false, configurable: true });
  const fire = (name: string) => act(() => void video.dispatchEvent(new Event(name)));
  return {
    video,
    at: (t: number) => {
      time = t;
      fire("timeupdate");
    },
    play: () => {
      paused = false;
      fire("play");
    },
    pause: () => {
      paused = true;
      fire("pause");
    },
    seek: (t: number) => {
      fire("seeking");
      time = t;
      fire("seeked");
    },
    fire,
  };
}

const speaks = (calls: Call[]) => calls.filter((c) => c.kind === "speak") as Extract<Call, { kind: "speak" }>[];

let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => undefined);
  fetchSpy = vi.fn();
  vi.stubGlobal("fetch", fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
  // @ts-expect-error limpeza do falso
  delete window.speechSynthesis;
});

describe("useSyncedNarration", () => {
  it("enabled=false não fala", () => {
    const { calls } = installSpeech();
    const v = fakeVideo();
    renderHook(() => useSyncedNarration(v.video, SEGMENTS, false));
    v.play();
    v.at(0.2);
    expect(speaks(calls)).toHaveLength(0);
  });

  it("ao entrar no trecho, fala o texto dele (pt-BR, rate e volume do contrato)", () => {
    const { calls } = installSpeech();
    const v = fakeVideo();
    v.video.volume = 0.6;
    const { result } = renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    v.play();
    v.at(0.3);
    const s = speaks(calls);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ text: SEGMENTS[0]!.text, lang: "pt-BR", volume: 0.6 });
    expect(s[0]!.rate).toBe(speechRate(SEGMENTS[0]!));
    expect(result.current.currentIndex).toBe(0);
    v.at(1.0); // mesmo trecho: não repete
    expect(speaks(calls)).toHaveLength(1);
  });

  it("pulo para mais de 1,5 s dentro do trecho fica em silêncio até o próximo", () => {
    const { calls } = installSpeech();
    const v = fakeVideo();
    renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    v.seek(6.5); // pula para o meio do trecho 2 antes de tocar
    v.play();
    v.at(6.6);
    expect(speaks(calls)).toHaveLength(0);
    v.at(12.1);
    expect(speaks(calls).map((c) => c.text)).toEqual([SEGMENTS[2]!.text]);
  });

  it("pause, busca, desligar e desmontar chamam cancel", () => {
    const { calls } = installSpeech();
    const v = fakeVideo();
    const { rerender, unmount } = renderHook(({ on }) => useSyncedNarration(v.video, SEGMENTS, on), {
      initialProps: { on: true },
    });
    v.play();
    v.at(0.1);
    const count = () => calls.filter((c) => c.kind === "cancel").length;
    let before = count();
    v.pause();
    expect(count()).toBeGreaterThan(before);
    before = count();
    v.seek(13);
    expect(count()).toBeGreaterThan(before);
    before = count();
    rerender({ on: false });
    expect(count()).toBeGreaterThan(before);
    before = count();
    unmount();
    expect(count()).toBeGreaterThan(before);
  });

  it("ended cancela a fala", () => {
    const { calls } = installSpeech();
    const v = fakeVideo();
    renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    v.play();
    v.at(0.1);
    const before = calls.length;
    v.fire("ended");
    expect(calls.slice(before)).toContainEqual({ kind: "cancel" });
  });

  it("o próximo trecho cancela a fala anterior (nunca 2 speak sem cancel entre eles)", () => {
    const { calls } = installSpeech();
    const v = fakeVideo();
    renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    v.play();
    v.at(0.1);
    v.at(4.2);
    v.at(12.0);
    const kinds = calls.map((c) => c.kind);
    for (let i = 1; i < kinds.length; i++) {
      if (kinds[i] === "speak") expect(kinds[i - 1]).toBe("cancel");
    }
    expect(speaks(calls)).toHaveLength(3);
  });

  it("play depois da pausa reaplica a regra de entrada", () => {
    const { calls } = installSpeech();
    const v = fakeVideo();
    renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    v.play();
    v.at(0.5);
    v.pause();
    v.play();
    v.at(0.6);
    expect(speaks(calls)).toHaveLength(2);
  });

  it("volume segue o vídeo; mudo fala com volume 0", () => {
    const { calls } = installSpeech();
    const v = fakeVideo();
    v.video.muted = true;
    renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    v.play();
    v.at(0.1);
    expect(speaks(calls)[0]!.volume).toBe(0);
    v.video.muted = false;
    v.video.volume = 0.4;
    v.fire("volumechange");
    expect(speaks(calls).at(-1)!.volume).toBe(0.4);
  });

  it("rate = clamp(palavras ÷ (duração × 2,3), 1,0, 1,3)", () => {
    expect(speechRate({ start: 0, end: 10, text: "uma frase curta" })).toBe(1);
    expect(speechRate({ start: 0, end: 1, text: "um dois três quatro cinco seis sete oito" })).toBe(1.3);
    expect(speechRate({ start: 0, end: 2, text: "um dois três quatro cinco e seis" })).toBeCloseTo(1.3, 1);
  });

  it("escolhe pt-BR, depois pt*", () => {
    const v = (lang: string) => ({ lang, name: lang }) as SpeechSynthesisVoice;
    expect(pickVoice([v("en-US"), v("pt-PT"), v("pt-BR")])!.lang).toBe("pt-BR");
    expect(pickVoice([v("en-US"), v("pt_PT")])!.lang).toBe("pt_PT");
    expect(pickVoice([v("en-US")])).toBeNull();
  });

  it("nenhuma chamada de rede", () => {
    installSpeech();
    const v = fakeVideo();
    renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    v.play();
    v.at(0.1);
    v.at(4.1);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("supported=false sem speechSynthesis", () => {
    const v = fakeVideo();
    const { result } = renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    expect(result.current.supported).toBe(false);
  });

  it("supported=false sem voz em português", () => {
    installSpeech([{ lang: "en-US", name: "EN" }]);
    const v = fakeVideo();
    const { result } = renderHook(() => useSyncedNarration(v.video, SEGMENTS, true));
    expect(result.current.supported).toBe(false);
  });
});
