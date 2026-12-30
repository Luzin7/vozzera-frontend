import { Toaster } from "@/components/ui/sonner";
import { themeMode, useTheme } from "@/lib/vozzera/theme";

const BELOW_HEADER_OFFSET = { top: "calc(env(titlebar-area-height, 0px) + 4rem)" };

export function AppToaster() {
  const theme = useTheme();

  return (
    <Toaster
      theme={themeMode(theme)}
      position="top-center"
      offset={BELOW_HEADER_OFFSET}
      mobileOffset={BELOW_HEADER_OFFSET}
    />
  );
}
