import { describe, expect, it } from "vitest";
import { DEFAULT_FRAME_RATIO, frameRatio } from "@/features/media/frameRatio";

describe("frameRatio (contrato video-frame)", () => {
  it("devolve largura / altura", () => {
    expect(frameRatio(1280, 720)).toBeCloseTo(16 / 9, 10);
    expect(frameRatio(720, 1280)).toBeCloseTo(0.5625, 10);
    expect(frameRatio(1080, 1080)).toBe(1);
  });

  it("limita a proporção entre 0,25 e 4", () => {
    expect(frameRatio(100, 1000)).toBe(0.25);
    expect(frameRatio(5000, 100)).toBe(4);
  });

  it.each([
    [0, 720],
    [-1, 5],
    [Number.NaN, 1],
    [Number.POSITIVE_INFINITY, 1],
  ])("entrada inválida (%s, %s) → 16:9", (w, h) => {
    expect(frameRatio(w, h)).toBe(DEFAULT_FRAME_RATIO);
  });

  it("16:9 é o padrão", () => {
    expect(DEFAULT_FRAME_RATIO).toBe(16 / 9);
  });
});
