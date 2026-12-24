"use client";

import { ErrorScreen } from "@/components/error-screen";

/** Oyunun içindeki bir sayfa açılamadı: menü yerinde kalır, yalnız içerik değişir. */
export default function AppError({ retry }: { retry: () => void }) {
  return <ErrorScreen retry={retry} style={{ minHeight: "70svh" }} />;
}
