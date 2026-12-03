/** Certificações no mock: mesmas regras e códigos do contrato, guardadas no `localStorage`. */
import { validateCertification } from "@/features/certifications/validation";
import { ApiError } from "../http";
import type { Certification, CertificationInput, CertificationsApi } from "../types";
import { requireSession } from "./auth";
import { db, delay } from "./db";
import { mockError } from "./errors";
import { scenarioFromUrl } from "./scenario";

const SEED: Certification[] = [
  {
    id: "c1a7e1f0-0001-4c00-8000-000000000001",
    name: "Databricks Certified Data Engineer Associate",
    issued: "2026-07",
    credential_url: "https://credentials.databricks.com/5b1c98ce-e321-4414-b2db-c22f6af1eabf#acc.1EndJ8vm",
    issuer: "Databricks",
    type: "Certificação profissional",
  },
  {
    id: "c1a7e1f0-0001-4c00-8000-000000000002",
    name: "Databricks SQL Analytics Knowledge Badge",
    issued: "2026-05",
    credential_url: "https://credentials.databricks.com/e5ddae87-1a2d-4a36-a10a-c85350a8b51a#acc.H2GwjmXb",
    issuer: "Databricks",
    type: "Knowledge Badge",
  },
];

const key = () => `nocturne:mock-certifications:${db.scenario}`;
// `?mock=` na URL recomeça do seed, como no banco do mock.
if (typeof window !== "undefined" && scenarioFromUrl()) window.localStorage.removeItem(key());

/** Do cadastro mais novo para o mais antigo. */
function read(): Certification[] {
  const raw = window.localStorage.getItem(key());
  if (raw) return JSON.parse(raw) as Certification[];
  return db.scenario === "vazio" ? [] : SEED;
}

function write(items: Certification[]): void {
  window.localStorage.setItem(key(), JSON.stringify(items));
}

function validate(input: CertificationInput): void {
  const details = Object.entries(validateCertification(input)).map(([field, issue]) => ({ field, issue }));
  if (details.length) throw mockError(422, "VALIDATION_ERROR", "Dados inválidos.", { details });
}

function ensureExists(id: string): void {
  if (read().some((x) => x.id === id)) return;
  throw mockError(404, "CERTIFICATION_NOT_FOUND", "Certificação não encontrada. Ela pode já ter sido excluída.");
}

export const certifications: CertificationsApi = {
  async list(opts) {
    await delay(undefined, opts?.signal);
    if (db.scenario === "erro") throw new ApiError({ status: 0, code: "NETWORK_ERROR", message: "" });
    return [...read()].sort((a, b) => b.issued.localeCompare(a.issued));
  },
  async create(input, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    validate(input);
    const item: Certification = { ...input, id: crypto.randomUUID() };
    write([item, ...read()]);
    return item;
  },
  async update(id, input, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    validate(input);
    ensureExists(id);
    const item: Certification = { ...input, id };
    write(read().map((x) => (x.id === id ? item : x)));
    return item;
  },
  async remove(id, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    ensureExists(id);
    write(read().filter((x) => x.id !== id));
  },
};
