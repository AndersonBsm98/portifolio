import { useEffect, useRef } from "react";
import type { ErrorDetail } from "@/api/types";
import { Icon } from "@/components/ui/Icon";
import "@/components/ui/Panel.css";
import "@/components/ui/SectionLink.css";
import "./PublishChecklist.css";

/** Texto e destino de cada pendência devolvida em `PUBLISH_VALIDATION_FAILED` (FR-034). */
const ITEMS: Record<string, { text: string; target: string; action: string }> = {
  title: { text: "Título com 3 a 80 caracteres.", target: "pf-title", action: "Ir para o título" },
  description: { text: "Descrição de 1 a 280 caracteres.", target: "pf-description", action: "Ir para a descrição" },
  technologies: { text: "De 1 a 8 tecnologias.", target: "pf-tech-input", action: "Ir para as tecnologias" },
  icon: { text: "Um ícone da lista.", target: "pf-icon", action: "Ir para o ícone" },
  video: { text: "Vídeo enviado e pronto.", target: "video-panel", action: "Ir para o envio de vídeo" },
  narration_text: { text: "Apresentação técnica gerada ou escrita.", target: "narration-panel", action: "Ir para a Narração IA" },
};

/** Rola até o campo ou painel e põe o foco nele (num rádio, no item marcado). */
export function focusTarget(id: string): void {
  const el = document.getElementById(id);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  const focusable =
    el.getAttribute("role") === "radiogroup" ? el.querySelector<HTMLElement>('[aria-checked="true"]') : el;
  (focusable ?? el).focus({ preventScroll: true });
}

export interface PublishChecklistProps {
  details: ErrorDetail[];
  onDismiss: () => void;
}

/** Lista do que falta para publicar, com link para cada campo ou painel. */
export function PublishChecklist({ details, onDismiss }: PublishChecklistProps) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, [details]);

  return (
    <section ref={ref} className="panel checklist" role="alert" aria-labelledby="checklist-title" tabIndex={-1}>
      <div className="checklist__head">
        <h2 className="section-title sm" id="checklist-title">
          Ainda falta para publicar
        </h2>
        <button type="button" className="seclink" onClick={onDismiss}>
          Fechar
        </button>
      </div>
      <ul className="checklist__list">
        {details.map((d) => {
          const item = ITEMS[d.field];
          return (
            <li key={d.field + d.issue}>
              <Icon name="alert" size={16} className="checklist__ic" />
              <span className="body">{item?.text ?? d.issue}</span>
              {item && (
                <button type="button" className="seclink" onClick={() => focusTarget(item.target)}>
                  {item.action} <Icon name="arrowR" size={16} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
