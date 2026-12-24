import { ClubProvider } from "@/components/landing/club-context";
import { ClubWall } from "@/components/landing/club-wall";
import { Closing, Faq, LandingFooter } from "@/components/landing/closing";
import { LANDING_CLUBS } from "@/components/landing/data";
import { Day } from "@/components/landing/day";
import { DAY_STEPS } from "@/components/landing/day-panels";
import { FrontPage } from "@/components/landing/front-page";
import { LandingHeader } from "@/components/landing/header";
import { Hero } from "@/components/landing/hero";
import { TacticBoard } from "@/components/landing/tactic-board";
import s from "@/components/landing/landing.module.css";
import { TACTIC_STYLES } from "@/lib/tactics";

const byId = (id: string) => {
  const { name, short, color, color2 } = LANDING_CLUBS.find((c) => c.id === id)!;
  return { name, short, color, color2 };
};

export default function Landing() {
  return (
    <>
      <LandingHeader />
      <main className={s.page}>
        <Hero home={byId("fb")} away={byId("gs")} />
        <ClubProvider clubs={LANDING_CLUBS}>
          <ClubWall />
          <TacticBoard styles={TACTIC_STYLES} />
          <Day steps={DAY_STEPS} />
          <FrontPage />
        </ClubProvider>
        <Faq />
        <Closing />
      </main>
      <LandingFooter />
    </>
  );
}
