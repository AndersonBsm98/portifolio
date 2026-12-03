/** Trajetória no mock: começa do conteúdo estático e guarda as mudanças no `localStorage`. */
import { staticExperiences } from "@/features/experiences/staticExperiences";
import { ApiError } from "../http";
import type { Experience, ExperiencesApi } from "../types";
import { requireSession } from "./auth";
import { db, delay } from "./db";
import { mockError } from "./errors";

const KEY = "nocturne:mock-experiences:v2";

function read(): Experience[] {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw) as Experience[];
  } catch {
    // Sem armazenamento: dados iniciais.
  }
  return staticExperiences;
}

function write(items: Experience[]): void {
  window.localStorage.setItem(KEY, JSON.stringify(items));
}

export const experiences: ExperiencesApi = {
  async list(opts) {
    await delay(undefined, opts?.signal);
    if (db.scenario === "erro") throw new ApiError({ status: 0, code: "NETWORK_ERROR", message: "" });
    return [...read()].sort((a, b) => Number(b.current) - Number(a.current));
  },
  async create(input, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    const item: Experience = { ...input, id: crypto.randomUUID() };
    const others = input.current ? read().map((x) => ({ ...x, current: false })) : read();
    write([item, ...others]);
    return item;
  },
  async remove(id, opts) {
    await delay(undefined, opts?.signal);
    requireSession();
    const items = read();
    if (!items.some((x) => x.id === id)) {
      throw mockError(404, "EXPERIENCE_NOT_FOUND", "Item não encontrado. Ele pode já ter sido excluído.");
    }
    write(items.filter((x) => x.id !== id));
  },
};
