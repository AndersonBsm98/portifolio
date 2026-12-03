import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import type { IconName } from "@/components/ui/Icon";
import { contact, type ContactKind } from "@/content";
import { LinkRow } from "@/features/content/LinkRow";
import { PAGE_TITLES, usePageMeta } from "@/lib/usePageMeta";
import "./contato.css";

const CHANNEL_ICON: Record<ContactKind, IconName> = { linkedin: "linkedin", github: "github", email: "mail" };

/** Contato: só os canais, sem formulário de envio na V1 (DV-08, FR-010). */
export default function Contato() {
  usePageMeta({ title: PAGE_TITLES.contato });
  return (
    <>
      <PageHeader overline="Contato" title={contact.title} lead={contact.lead} />
      <Panel col className="contact">
        <h2 className="overline-sm subtle">Canais</h2>
        <ul className="contact__list">
          {contact.channels.map((c) => (
            <li key={c.kind + c.url}>
              <LinkRow icon={CHANNEL_ICON[c.kind]} label={c.label} url={c.url} />
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
