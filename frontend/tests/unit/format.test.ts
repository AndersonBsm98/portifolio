import { describe, expect, it } from "vitest";
import { formatBytes, formatDate, formatDuration, formatElapsed, formatMonthYear } from "@/lib/format";

describe("format", () => {
  it("formatMonthYear → mês curto e ano", () => {
    expect(formatMonthYear("2026-07")).toBe("jul. 2026");
    expect(formatMonthYear("2026-05")).toBe("mai. 2026");
    for (const bad of ["2026-13", "2026", "", null]) expect(formatMonthYear(bad)).toBe("");
  });

  it("formatDuration → mm:ss", () => {
    expect(formatDuration(0)).toBe("00:00");
    expect(formatDuration(167)).toBe("02:47");
    expect(formatDuration(600)).toBe("10:00");
    expect(formatDuration(3727)).toBe("1:02:07");
    expect(formatDuration(null)).toBe("00:00");
    expect(formatDuration(-5)).toBe("00:00");
  });

  it("formatBytes → unidade legível", () => {
    expect(formatBytes(212 * 1024 * 1024)).toBe("212 MB");
    expect(formatBytes(1.5 * 1024 * 1024)).toBe("1,5 MB");
    expect(formatBytes(512)).toBe("512 B");
    expect(formatBytes(0)).toBe("0 B");
  });

  it("formatDate em pt-BR", () => {
    expect(formatDate("2026-11-28T12:00:00Z")).toMatch(/28 de nov\.? de 2026/);
    expect(formatDate(null)).toBe("");
    expect(formatDate("não é data")).toBe("");
  });

  it("formatElapsed desde um instante", () => {
    const from = "2026-11-28T12:00:00Z";
    const now = new Date("2026-11-28T12:03:15Z").getTime();
    expect(formatElapsed(from, now)).toBe("03:15");
    expect(formatElapsed(from, new Date("2026-11-28T11:00:00Z").getTime())).toBe("00:00");
    expect(formatElapsed(null)).toBe("00:00");
  });
});
