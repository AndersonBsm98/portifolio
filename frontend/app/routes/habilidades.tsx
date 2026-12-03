import { Chip, Chips } from "@/components/ui/Chip";
import { PageHeader } from "@/components/ui/PageHeader";
import { Panel } from "@/components/ui/Panel";
import { skills } from "@/content";
import { PAGE_TITLES, usePageMeta } from "@/lib/usePageMeta";
import "./habilidades.css";

export default function Habilidades() {
  usePageMeta({ title: PAGE_TITLES.habilidades });
  return (
    <>
      <PageHeader overline="Stack" title="Habilidades" />
      <div className="skills">
        {skills.map((g) => (
          <Panel key={g.name}>
            <h2 className="section-title sm">{g.name}</h2>
            <Chips>
              {g.items.map((s) => (
                <Chip key={s}>{s}</Chip>
              ))}
            </Chips>
          </Panel>
        ))}
      </div>
    </>
  );
}
