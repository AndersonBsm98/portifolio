import type { CertificationInput } from "@/api/types";

export const CERTIFICATION_LIMITS = { name: 120, credential_url: 500, issuer: 120, type: 120 } as const;

export type CertificationErrors = Partial<Record<keyof CertificationInput, string>>;

function isHttps(value: string): boolean {
  try {
    return /^https:\/\//i.test(value) && new URL(value).hostname !== "";
  } catch {
    return false;
  }
}

/** Limites do contrato (specs/007, data-model §1). */
export function validateCertification(input: CertificationInput): CertificationErrors {
  const errors: CertificationErrors = {};
  for (const f of ["name", "credential_url", "issuer", "type"] as const) {
    const limit = CERTIFICATION_LIMITS[f];
    if ([...(input[f] ?? "")].length > limit) errors[f] = `Use até ${limit} caracteres.`;
  }
  if (!input.name) errors.name = "Informe o nome da certificação.";
  const year = Number(input.issued.slice(0, 4));
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(input.issued) || year < 1950 || year > 2100) {
    errors.issued = "Informe o mês e um ano entre 1950 e 2100.";
  }
  if (input.credential_url && !errors.credential_url && !isHttps(input.credential_url)) {
    errors.credential_url = "Use um link que comece com https://.";
  }
  return errors;
}

export interface CertificationForm {
  name: string;
  month: string;
  year: string;
  credential_url: string;
  issuer: string;
  type: string;
}

/** Formulário → corpo da API: sem espaços nas pontas; opcional vazio vira `null`. */
export function toInput(form: CertificationForm): CertificationInput {
  return {
    name: form.name.trim(),
    issued: `${form.year.trim()}-${form.month}`,
    credential_url: form.credential_url.trim() || null,
    issuer: form.issuer.trim() || null,
    type: form.type.trim() || null,
  };
}
