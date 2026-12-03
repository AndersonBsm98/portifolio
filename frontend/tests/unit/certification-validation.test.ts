import { describe, expect, it } from "vitest";
import { toInput, validateCertification } from "@/features/certifications/validation";

const ok = { name: "AZ-900", issued: "2026-12", credential_url: "https://a.com", issuer: "M", type: "T" };

describe("certificação", () => {
  it("aceita dados válidos e opcionais nulos", () => {
    expect(validateCertification(ok)).toEqual({});
    expect(validateCertification({ ...ok, credential_url: null, issuer: null, type: null })).toEqual({});
  });

  it.each([
    ["name", ""],
    ["name", "a".repeat(121)],
    ["issued", "2026-"],
    ["issued", "2026-13"],
    ["issued", "1949-12"],
    ["issued", "2101-01"],
    ["credential_url", "http://a.com"],
    ["credential_url", "https://"],
    ["credential_url", "javascript:alert(1)"],
    ["credential_url", "https://a.com/" + "x".repeat(500)],
    ["issuer", "a".repeat(121)],
    ["type", "a".repeat(121)],
  ])("recusa %s inválido: %s", (field, value) => {
    expect(Object.keys(validateCertification({ ...ok, [field]: value }))).toEqual([field]);
  });

  it("formulário → API: apara e transforma opcional vazio em null", () => {
    expect(toInput({ name: " X ", month: "07", year: " 2026 ", credential_url: " ", issuer: "", type: " T " })).toEqual({
      name: "X",
      issued: "2026-07",
      credential_url: null,
      issuer: null,
      type: "T",
    });
  });
});
