import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRouteWithContext,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { AppProviders } from "@/components/vozzera/AppProviders";
import { AppToaster } from "@/components/vozzera/AppToaster";
import { TitleBar } from "@/components/vozzera/TitleBar";
import { API_BASE } from "@/lib/vozzera/api";
import { wsUrlFrom } from "@/lib/vozzera/api-url";
import { imgSrcSources } from "@/lib/vozzera/csp";
import { APP_THEME_COLOR } from "@/lib/vozzera/pwa";
import { THEME_BOOT_SCRIPT } from "@/lib/vozzera/theme";
import { usePwaRuntime } from "@/lib/vozzera/use-pwa-runtime";
import appCss from "../styles.css?url";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          A página que você procura não existe ou foi movida.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Ir para o início
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página não carregou
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo deu errado do nosso lado. Tente recarregar ou voltar para o início.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-control bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Tentar de novo
          </Button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-control border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Ir para o início
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Vozzera" },
      { name: "description", content: "Servidor privado de chat e voz por convite." },
      { name: "author", content: "Vozzera" },
      { name: "theme-color", content: APP_THEME_COLOR },
      { name: "apple-mobile-web-app-title", content: "Vozzera" },
      { property: "og:title", content: "Vozzera" },
      { property: "og:description", content: "Servidor privado de chat e voz por convite." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "icon", href: "/favicon.ico", sizes: "16x16 24x24 32x32 48x48" },
      { rel: "icon", type: "image/png", sizes: "192x192", href: "/icons/icon-192.png" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const isDev = import.meta.env.DEV;

const wsApiUrl = wsUrlFrom(API_BASE);

const connectSrc = [
  "'self'",
  "blob:",
  "https://*.livekit.cloud",
  "wss://*.livekit.cloud",
  "https://integrations.livekit.io",
  API_BASE,
  wsApiUrl,
  ...(isDev ? ["http://localhost:*", "ws://localhost:*", "ws:"] : []),
]
  .filter(Boolean)
  .join(" ");

const cspContent = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:",
  "style-src 'self' 'unsafe-inline'",
  `img-src ${imgSrcSources(API_BASE, isDev)}`,
  "media-src 'self' blob: https:",
  `connect-src ${connectSrc}`,
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
].join("; ");

function RootShell({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <meta httpEquiv="Content-Security-Policy" content={cspContent} />
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  usePwaRuntime();

  return (
    <QueryClientProvider client={queryClient}>
      <AppProviders>
        <TitleBar />
        <Outlet />
        <AppToaster />
      </AppProviders>
    </QueryClientProvider>
  );
}
