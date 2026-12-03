import { describe, expect, it } from "vitest";

import { formatTimestamp, parseTimestamp } from "@/lib/format";

describe("formatTimestamp", () => {
  it.each([
    [0, "00:00.0"],
    [41.57, "00:41.6"],
    [75, "01:15.0"],
    [59.96, "01:00.0"],
    [null, "00:00.0"],
    [-3, "00:00.0"],
  ])("%s → %s", (input, out) => {
    expect(formatTimestamp(input as number | null)).toBe(out);
  });
});

describe("parseTimestamp", () => {
  it.each([
    ["00:41.6", 41.6],
    ["00:41,6", 41.6],
    ["01:15", 75],
    ["1:05", 65],
    [" 02:00.5 ", 120.5],
  ])("%s → %s", (input, out) => {
    expect(parseTimestamp(input)).toBe(out);
  });

  it.each(["00:60", "-00:05", "abc", "", "1:2:3", "00:10.55"])("rejeita %s", (input) => {
    expect(parseTimestamp(input)).toBeNull();
  });

  it("ida e volta", () => {
    for (const v of [0, 1.2, 8, 41.6, 119.9]) expect(parseTimestamp(formatTimestamp(v))).toBe(v);
  });
});
