import { inviteCodeSchema } from "@/lib/validation";
import { LoginForm } from "./login-form";

export const metadata = { title: "Giriş Yap" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  const query = new URLSearchParams(String(from).split("?")[1]);
  const code = inviteCodeSchema.safeParse(query.get("kod")).data;
  return <LoginForm registerHref={code ? `/register?kod=${code}` : "/register"} />;
}
