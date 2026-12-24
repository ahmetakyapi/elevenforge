import type { ReactNode } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { ToastProvider } from "@/components/ui/toast";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthShell>{children}</AuthShell>
    </ToastProvider>
  );
}
