/** Adaptador real (`VITE_API_MODE=http`). */
import { mediaUrl } from "../media";
import type { Api } from "../types";
import { auth } from "./auth";
import { certifications } from "./certifications";
import { experiences } from "./experiences";
import { narration } from "./narration";
import { projects } from "./projects";
import { upload } from "../upload";

export const httpApi: Api = {
  auth,
  projects,
  experiences,
  certifications,
  upload,
  narration,
  media: { url: mediaUrl },
};
