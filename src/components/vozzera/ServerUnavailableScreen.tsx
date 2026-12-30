import { Button } from "@/components/ui/button";
import { FantasmaMascot } from "@/components/vozzera/FantasmaMascot";

export function ServerUnavailableScreen({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-desk px-4">
      <div className="w-full max-w-sm">
        <div role="alert" className="rounded-[22px] bg-panel p-6 text-center shadow-card">
          <FantasmaMascot variant="caiu" size={72} className="mx-auto mb-3" />
          <h2 className="text-lg font-medium text-ink1">Não consegui falar com o servidor.</h2>
          <Button className="mt-5 w-full rounded-[14px]" onClick={onRetry}>
            Tentar de novo
          </Button>
        </div>
      </div>
    </div>
  );
}
