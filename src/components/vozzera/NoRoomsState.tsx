import { Button } from "@/components/ui/button";
import { Papo } from "@/components/vozzera/Papo";

export function NoRoomsState({
  canCreateRoom,
  onCreateRoom,
}: Readonly<{ canCreateRoom: boolean; onCreateRoom: () => void }>) {
  if (!canCreateRoom) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <Papo size={48} />
        <p className="text-sm text-muted-foreground">
          Nenhuma sala ainda. Só admin e moderador criam salas.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <Papo expression="happy" size={64} />
      <p className="text-sm font-medium text-foreground">Nenhuma sala de texto ainda</p>
      <Button className="h-11 px-5 md:h-9" onClick={onCreateRoom}>
        Criar sala
      </Button>
    </div>
  );
}
