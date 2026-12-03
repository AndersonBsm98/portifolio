import { describe, expect, it, vi } from "vitest";
import { validateVideoFile, type VideoCheckDeps } from "@/features/upload/validateVideoFile";

const MB = 1024 * 1024;

/** Arquivo falso: só nome, tipo e tamanho importam (o conteúdo não é lido). */
function fakeFile(name: string, type: string, size: number): File {
  const f = new File(["x"], name, { type });
  Object.defineProperty(f, "size", { value: size });
  return f;
}

function deps(duration: number | null): VideoCheckDeps & { revoke: ReturnType<typeof vi.fn> } {
  const revoke = vi.fn();
  return {
    createUrl: () => "blob:local/1",
    revokeUrl: revoke,
    readDuration: vi.fn(async () => duration),
    maxBytes: 500 * MB,
    maxSeconds: 600,
    revoke,
  };
}

describe("validateVideoFile (FR-038)", () => {
  it("aceita MP4 dentro dos limites e devolve a URL de pré-visualização", async () => {
    const r = await validateVideoFile(fakeFile("demo.mp4", "video/mp4", 212 * MB), deps(167));
    expect(r).toEqual({ ok: true, objectUrl: "blob:local/1", durationSeconds: 167, durationVerified: true });
  });

  it("recusa extensão diferente de .mp4", async () => {
    const d = deps(10);
    const r = await validateVideoFile(fakeFile("demo.mov", "video/quicktime", MB), d);
    expect(r).toEqual({ ok: false, reason: "Envie um arquivo MP4." });
    expect(d.readDuration).not.toHaveBeenCalled();
  });

  it("recusa tipo diferente de video/mp4 mesmo com .mp4", async () => {
    const r = await validateVideoFile(fakeFile("demo.mp4", "video/webm", MB), deps(10));
    expect(r).toEqual({ ok: false, reason: "Envie um arquivo MP4." });
  });

  it("aceita .MP4 em maiúsculas e tipo vazio quando a extensão é .mp4", async () => {
    expect((await validateVideoFile(fakeFile("DEMO.MP4", "video/mp4", MB), deps(10))).ok).toBe(true);
    expect((await validateVideoFile(fakeFile("demo.mp4", "", MB), deps(10))).ok).toBe(true);
  });

  it("recusa tamanho acima do limite (500 MB)", async () => {
    const d = deps(10);
    const r = await validateVideoFile(fakeFile("big.mp4", "video/mp4", 500 * MB + 1), d);
    expect(r).toEqual({ ok: false, reason: "O vídeo passa de 500 MB." });
    expect(d.readDuration).not.toHaveBeenCalled();
    expect((await validateVideoFile(fakeFile("ok.mp4", "video/mp4", 500 * MB), deps(10))).ok).toBe(true);
  });

  it("recusa duração acima do limite (600 s) e libera a URL", async () => {
    const d = deps(601);
    const r = await validateVideoFile(fakeFile("long.mp4", "video/mp4", MB), d);
    expect(r).toEqual({ ok: false, reason: "O vídeo passa de 10 minutos." });
    expect(d.revoke).toHaveBeenCalledWith("blob:local/1");
    expect((await validateVideoFile(fakeFile("ok.mp4", "video/mp4", MB), deps(600))).ok).toBe(true);
  });

  it("metadados ilegíveis: segue com 'duração não verificada'", async () => {
    const r = await validateVideoFile(fakeFile("x.mp4", "video/mp4", MB), deps(null));
    expect(r).toEqual({ ok: true, objectUrl: "blob:local/1", durationSeconds: null, durationVerified: false });
  });
});
