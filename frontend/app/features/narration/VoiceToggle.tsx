/**
 * Controle "Ouvir narração" da página pública (feature 006, T054; ui-narration §3; Desvio visual
 * aprovado "VoiceToggle"). Começa DESLIGADO (Clarificação 2) e só o visitante o liga. Sem suporte a
 * voz em português no navegador, não aparece (o texto continua visível).
 */
import { Button } from "@/components/ui/Button";

export interface VoiceToggleProps {
  on: boolean;
  supported: boolean;
  onChange: (on: boolean) => void;
}

export function VoiceToggle({ on, supported, onChange }: VoiceToggleProps) {
  if (!supported) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      icon="mic"
      aria-pressed={on}
      className="voicetoggle"
      onClick={() => onChange(!on)}
    >
      {on ? "Narração ligada" : "Ouvir narração"}
    </Button>
  );
}
