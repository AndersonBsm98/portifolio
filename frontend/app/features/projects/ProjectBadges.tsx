import { Badge } from "@/components/ui/Badge";
import type { BadgeSpec } from "@/lib/badges";

/** Renderiza a saída de `ownerBadges`/`visitorBadge` (lib/badges.ts) com o `Badge` único. */
export function ProjectBadges({ badges }: { badges: BadgeSpec | readonly BadgeSpec[] }) {
  const list = Array.isArray(badges) ? badges : [badges as BadgeSpec];
  return (
    <>
      {list.map((b) => (
        <Badge key={b.label} tone={b.tone} icon={b.icon}>
          {b.label}
        </Badge>
      ))}
    </>
  );
}
