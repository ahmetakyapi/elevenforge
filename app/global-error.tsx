"use client";

import { ErrorScreen } from "@/components/error-screen";
import { SavedLook } from "@/components/tweaks/saved-look";
import { manrope } from "./fonts";
import "./globals.css";
import "./craft.css";

/**
 * Son sınır: yerleşimin kendisi açılamadığında bütün belgenin yerine geçer
 * (app/(app)/error.tsx kendi yerleşiminin hatasını yakalayamaz).
 */
export default function GlobalError({ retry }: { retry: () => void }) {
  return (
    <html lang="tr" data-theme="dark" data-accent="indigo" className={manrope.variable} suppressHydrationWarning>
      <body>
        <title>Sayfa Açılamadı | ElevenForge</title>
        <SavedLook />
        <ErrorScreen retry={retry} />
      </body>
    </html>
  );
}
