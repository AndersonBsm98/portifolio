import type { ReactNode } from "react";
import { Chip, Chips } from "@/components/ui/Chip";
import { Panel } from "@/components/ui/Panel";

export interface ProjectDetailsPanelProps {
  technologies: string[];
  /** Formulário do proprietário no lugar da leitura (US4). */
  children?: ReactNode;
}

/** "Detalhes do projeto": a stack para o visitante, sem o texto "Entre para editar…" (DV-10). */
export function ProjectDetailsPanel({ technologies, children }: ProjectDetailsPanelProps) {
  return (
    <Panel col aria-labelledby="details-title">
      <h2 className="overline-sm subtle" id="details-title">
        Detalhes do projeto
      </h2>
      {children ??
        (technologies.length > 0 ? (
          <Chips>
            {technologies.map((t) => (
              <Chip key={t}>{t}</Chip>
            ))}
          </Chips>
        ) : (
          <p className="body muted">Stack não informada.</p>
        ))}
    </Panel>
  );
}
