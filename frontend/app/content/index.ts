/** Conteúdo estático tipado (contracts/content-schema.md). Validado por scripts/check-content.mjs. */
import aboutJson from "./about.json";
import competenciesJson from "./competencies.json";
import contactJson from "./contact.json";
import experienceJson from "./experience.json";
import profileJson from "./profile.json";
import siteJson from "./site.json";
import skillsJson from "./skills.json";
import socialJson from "./social.json";
import type {
  About,
  Competency,
  Contact,
  ExperienceItem,
  Profile,
  Site,
  SkillGroup,
  SocialLink,
} from "./types";

// Os JSON são inferidos com `string` nos campos de enumeração; a validação real é do portão.
export const profile = profileJson as Profile;
export const competencies = competenciesJson as Competency[];
export const experience = experienceJson as ExperienceItem[];
export const skills = skillsJson as SkillGroup[];
export const about = aboutJson as About;
export const contact = contactJson as Contact;
export const social = socialJson as SocialLink[];
export const site = siteJson as Site;

export type * from "./types";
