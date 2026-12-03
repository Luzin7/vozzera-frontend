import { PapoPose } from "@/components/vozzera/PapoPose";

export function AccountCreatedToast({ username }: Readonly<{ username: string }>) {
  return (
    <span className="flex min-w-0 items-center gap-3">
      <PapoPose pose="festa" className="h-12 w-12 shrink-0" />
      <span className="min-w-0">
        <span className="block font-semibold">Conta criada</span>
        <span className="block truncate text-muted-foreground">Boas-vindas, {username}.</span>
      </span>
    </span>
  );
}
