import { inviteCodeSchema } from "@/lib/validation";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Takımını Kur" };

/** Davet bağlantısı buraya gelir: /register?kod=XXXXXX. */
export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ kod?: string }> }) {
  const { kod } = await searchParams;
  return <RegisterForm code={inviteCodeSchema.safeParse(kod).data ?? ""} />;
}
