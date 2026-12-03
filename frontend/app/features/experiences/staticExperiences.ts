import type { Experience } from "@/api";
import { experience } from "@/content";

/** Conteúdo do JSON no formato da API: reserva quando o servidor não responde e seed do mock. */
export const staticExperiences: Experience[] = experience.map((x, i) => ({
  ...x,
  id: `static-experience-${i}`,
  location: x.location ?? null,
}));
