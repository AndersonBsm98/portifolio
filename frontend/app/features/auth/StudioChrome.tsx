/**
 * Partes do layout que mudam com a sessão (FR-027, FR-028, SC-008; tasks.md T072).
 * Em `checking` nada de estúdio aparece (nem "Entrar"), para não piscar controles.
 */
import { UserPill } from "@/components/layout/Corner";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { profile } from "@/content";
import { useNewProject } from "@/features/projects/NewProjectProvider";
import { useSession } from "./useSession";

/** Conteúdo do canto superior: "Entrar" ou "Novo projeto" + pílula do usuário. */
export function CornerContent() {
  const session = useSession();
  const newProject = useNewProject();

  if (session.status === "checking") return null;
  if (!session.isStudio) {
    return (
      <Button variant="ghost" size="sm" icon="lock" className="glass" onClick={session.openLogin}>
        Entrar
      </Button>
    );
  }
  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        icon="plus"
        onClick={newProject.open}
      >
        Novo projeto
      </Button>
      <UserPill
        name={profile.firstName}
        avatarSrc={profile.photo.src}
        avatarWidth={profile.photo.width}
        avatarHeight={profile.photo.height}
      />
    </>
  );
}

/** Bloco `.me` da sidebar (foto, nome curto, "admin" e "Sair"), só no estúdio. */
export function OwnerBlock() {
  const session = useSession();
  if (!session.isStudio) return null;
  return (
    <div className="me">
      <img src={profile.photo.src} alt="" width={profile.photo.width} height={profile.photo.height} />
      <div>
        <div className="label">{profile.shortName}</div>
        <div className="mono subtle">admin</div>
      </div>
      <IconButton icon="logout" label="Sair" onClick={session.logout} />
    </div>
  );
}
