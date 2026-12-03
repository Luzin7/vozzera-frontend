import { Toaster } from "@/components/ui/sonner";

const BELOW_HEADER_OFFSET = { top: "calc(env(titlebar-area-height, 0px) + 4rem)" };

export function AppToaster() {
  return (
    <Toaster
      theme="dark"
      position="top-center"
      offset={BELOW_HEADER_OFFSET}
      mobileOffset={BELOW_HEADER_OFFSET}
    />
  );
}
