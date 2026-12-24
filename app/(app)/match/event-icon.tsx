import {
  Ban,
  Bandage,
  CirclePlay,
  Flag,
  Hand,
  MessageSquareText,
  MoveUpRight,
  Pause,
  Replace,
  Shield,
  Swords,
  X,
} from "lucide-react";
import type { MatchEvent } from "@/lib/engine/match";

/** Siyah beyaz futbol topu; lucide'de yok. */
export function BallIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.700" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="9.500" />
      <path d="m12 7.500 4.300 3.100-1.600 5H9.300l-1.600-5Z" fill="currentColor" />
      <path d="M12 7.500V2.700M16.300 10.600l4.700-1.500M14.700 15.600l2.900 4M9.300 15.600l-2.900 4M7.700 10.600 3 9.100" />
    </svg>
  );
}

/** Kırmızı kartın kaydı yalnız simgesinde duruyor; türü iki kart için de "card". */
export const isRedCard = (e: MatchEvent) => e.type === "card" && e.icon === "🟥";

export function EventIcon({ e, size = 16 }: { e: MatchEvent; size?: number }) {
  const p = { size, strokeWidth: 1.8, "aria-hidden": true } as const;
  switch (e.type) {
    case "goal":
      return <BallIcon size={size} />;
    case "spot":
      return e.scored ? <BallIcon size={size} /> : <X {...p} />;
    case "card":
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
          <rect x="6" y="3" width="12" height="18" rx="2" fill={isRedCard(e) ? "#ef4444" : "#facc15"} transform="rotate(8 12 12)" />
        </svg>
      );
    case "save":
      return <Hand {...p} />;
    case "miss":
    case "chance":
      return <MoveUpRight {...p} />;
    case "corner":
      return <Flag {...p} />;
    case "duel":
      return <Swords {...p} />;
    case "var":
      return <Ban {...p} />;
    case "sub":
      return <Replace {...p} />;
    case "injury":
      return <Bandage {...p} />;
    case "half":
      return <Pause {...p} />;
    case "end":
      return <Shield {...p} />;
    case "start":
      return <CirclePlay {...p} />;
    default:
      return <MessageSquareText {...p} />;
  }
}
