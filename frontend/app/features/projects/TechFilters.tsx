import { Chip } from "@/components/ui/Chip";
import "./TechFilters.css";

export interface TechFiltersProps {
  /** Saída de `techFilters` ("Todos" + tecnologias). */
  options: string[];
  active: string;
  onChange: (tech: string) => void;
}

/** `.filters` do protótipo: um chip ativo por vez (`aria-pressed`). */
export function TechFilters({ options, active, onChange }: TechFiltersProps) {
  return (
    <div className="filters" role="group" aria-label="Filtrar por tecnologia">
      {options.map((tech) => (
        <Chip key={tech} variant="btn" on={tech === active} onClick={() => onChange(tech)}>
          {tech}
        </Chip>
      ))}
    </div>
  );
}
