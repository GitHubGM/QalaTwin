import type { Metadata } from "next";
import { dictionaries } from "../i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: dictionaries.kk.page.title,
  description: dictionaries.kk.page.description
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="kk"><body>{children}</body></html>;
}
