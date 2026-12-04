import type { Metadata } from "next";
import { dictionaries } from "../i18n";
import "./globals.css";

export const metadata: Metadata = {
  title: dictionaries.kk.page.title,
  description: dictionaries.kk.page.description
};

// Applies the saved or linked theme before the first paint: ?theme= in the URL, then the saved choice, else dark.
const themeScript = `try{var t=new URLSearchParams(location.search).get("theme");if(t!=="light"&&t!=="dark")t=localStorage.getItem("qalatwin.theme");if(t!=="light"&&t!=="dark")t="dark";document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="kk" data-theme="dark" suppressHydrationWarning>
    <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
    <body>{children}</body>
  </html>;
}
