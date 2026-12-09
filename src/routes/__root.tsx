import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { documentNoCacheMiddleware } from "../server/middleware.ts";
import styles from "../styles.css?url";

export const Route = createRootRoute({
  server: { middleware: [documentNoCacheMiddleware] },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { name: "theme-color", content: "#16211c" },
      { title: "PMS" },
    ],
    links: [
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "stylesheet", href: styles },
    ],
  }),
  component: () => <Document><Outlet /></Document>,
});

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="de">
      <head><HeadContent /></head>
      <body><main className="main" id="inhalt">{children}</main><Scripts /></body>
    </html>
  );
}
