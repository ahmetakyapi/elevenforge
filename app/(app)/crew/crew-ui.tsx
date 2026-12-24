"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  CircleDot,
  Compass,
  Newspaper,
  SendHorizontal,
  Smile,
  Sparkles,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { CrestMark } from "@/components/ui/crest";
import { useToast } from "@/components/ui/toast";
import type { CrewPageData, FeedItemView } from "@/lib/queries/crew";
import { SectionTitle } from "@/components/layout/section-title";
import { InviteChip } from "../dashboard/invite-chip";
import { sendChatMessage } from "./actions";
import s from "./crew.module.css";

const FEED_ICON: Record<FeedItemView["type"], LucideIcon> = {
  transfer: ArrowLeftRight,
  match: CircleDot,
  scout: Compass,
  paper: Newspaper,
  morale: Sparkles,
};

const EMOJI = ["⚽", "🔥", "💎", "🏆", "🟨", "🟥", "😂", "💀"] as const;

/** Kutuyu doldurur, göndermez: son söz yazanın. */
const OPENERS = [
  "Bu sezon şampiyon kim olur?",
  "Transferde kimi kovalıyorsunuz?",
  "Taktiğimi çözebilen var mı?",
];

export default function CrewUi({ data }: { data: CrewPageData }) {
  const router = useRouter();
  const people = useMemo(
    () => data.roster.filter((m) => !m.isBot).sort((a, b) => Number(b.isMe) - Number(a.isMe)),
    [data.roster],
  );

  // Sohbet açık kaldıkça beş saniyede bir yenilenir; sekme arkadayken durur.
  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | null = null;
    const start = () => {
      if (timer) return;
      timer = setInterval(() => router.refresh(), 5_000);
    };
    const stop = () => {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
    };
    const onVis = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
        start();
      } else {
        stop();
      }
    };
    if (document.visibilityState === "visible") start();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [router]);

  return (
    <div className="page">
      <SectionTitle sub={`${people.length} menajer, ${data.roster.length - people.length} bot kulüp`} />
      <div className={s.grid}>
        <Chat data={data} people={people} />
        <Feed data={data} />
      </div>
    </div>
  );
}

function Chat({ data, people }: { data: CrewPageData; people: CrewPageData["roster"] }) {
  const router = useRouter();
  const toast = useToast();
  const [input, setInput] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const box = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const seen = useRef<string | null>(null);

  // En yeni mesaj altta: ilk açılışta oraya iner, sonra yalnız zaten alttaysan
  // ya da mesajı sen attıysan izler. Eski mesajı okuyanı çekmez.
  const last = data.messages.at(-1);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !last || seen.current === last.id) return;
    const nearEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (seen.current === null || nearEnd || last.isMe) el.scrollTop = el.scrollHeight;
    seen.current = last.id;
  }, [last]);

  const fill = (text: string) => {
    setInput(text);
    box.current?.focus();
  };

  const send = () => {
    if (!input.trim() || pending) return;
    const body = input;
    setInput("");
    setEmojiOpen(false);
    startTransition(async () => {
      const res = await sendChatMessage(body);
      if (res.ok) {
        router.refresh();
        return;
      }
      setInput(body);
      toast({
        icon: <TriangleAlert size={18} />,
        title: "Mesaj gönderilemedi",
        body: res.error.replaceAll(" — ", ", "),
        accent: "var(--danger)",
      });
    });
  };

  return (
    <section className={`glass ${s.panel}`} aria-label="Lig sohbeti">
      <div className={s.scroll} ref={scroller}>
        {data.messages.length === 0 ? (
          <Empty data={data} alone={people.length < 2} onPick={fill} />
        ) : (
          <div className={s.messages} role="log" aria-label="Mesajlar">
            {data.messages.map((m, i) => {
              const joined = data.messages[i - 1]?.userId === m.userId;
              const club = data.crestLookup[m.clubId];
              return (
                <div key={m.id} className={s.message} data-me={m.isMe || undefined} data-joined={joined || undefined} data-new>
                  {!m.isMe && (joined || !club ? <span /> : <CrestMark club={club} size={36} />)}
                  <div className={s.bubbles}>
                    {!joined && (
                      <div className={s.who}>
                        {!m.isMe && m.userName}
                        <time>{m.timeLabel}</time>
                      </div>
                    )}
                    <div className={s.bubble}>{m.body}</div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <form
        className={s.composer}
        data-chat-composer
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setEmojiOpen(false);
        }}
      >
        {emojiOpen && (
          <div className={s.emoji} role="group" aria-label="Emoji ekle">
            {EMOJI.map((e) => (
              <button key={e} type="button" onClick={() => fill(input + e)}>
                {e}
              </button>
            ))}
          </div>
        )}
        <button
          type="button"
          className={s.smile}
          aria-label="Emoji ekle"
          aria-expanded={emojiOpen}
          onClick={() => setEmojiOpen((o) => !o)}
        >
          <Smile size={22} strokeWidth={1.7} />
        </button>
        <input
          ref={box}
          className="input"
          placeholder="Mesajını yaz"
          aria-label="Mesajın"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          autoComplete="off"
        />
        <button type="submit" className={`btn btn-primary ${s.send}`} disabled={pending || !input.trim()} aria-label="Gönder">
          <SendHorizontal size={20} strokeWidth={1.7} />
        </button>
      </form>
    </section>
  );
}

function Empty({
  data,
  alone,
  onPick,
}: {
  data: CrewPageData;
  alone: boolean;
  onPick: (text: string) => void;
}) {
  return (
    <div className={s.empty}>
      <h2>{alone ? "Rakiplerini Çağır" : "İlk Sözü Sen Söyle"}</h2>
      <p>
        {alone
          ? "Ligde şimdilik tek menajer sensin. Kodu alan bir bot kulübün başına geçer."
          : "Yazdığını ligdeki bütün menajerler görür."}
      </p>
      {alone ? (
        <div className={s.openers}>
          <InviteChip code={data.inviteCode} />
        </div>
      ) : (
        <div className={s.openers}>
          {OPENERS.map((o) => (
            <button key={o} type="button" className={s.opener} onClick={() => onPick(o)}>
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Feed({ data }: { data: CrewPageData }) {
  const myClub = data.roster.find((m) => m.isMe)?.clubId;
  // Aynı anda olanlar tek zaman başlığı altında: "6 dakika önce" dokuz kez yazmaz.
  const groups: Array<{ when: string; items: FeedItemView[] }> = [];
  for (const f of data.feed) {
    const g = groups.at(-1);
    if (g?.when === f.relativeTime) g.items.push(f);
    else groups.push({ when: f.relativeTime, items: [f] });
  }
  return (
    <section className={`glass ${s.panel}`} aria-label="Lig akışı" data-feed>
      {groups.length === 0 ? (
        <p className={s.quiet}>Sonuçlar ve transferler oynandıkça burada.</p>
      ) : (
        <div className={s.feed} tabIndex={0}>
          {groups.map((g) => (
            <div key={g.items[0].id}>
              <h2 className={s.when}>{g.when}</h2>
              <ul>
                {g.items.map((f) => (
                  <FeedRow key={f.id} item={f} data={data} myClub={myClub} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function FeedRow({ item: f, data, myClub }: { item: FeedItemView; data: CrewPageData; myClub?: string }) {
  const r = f.result;
  if (!r) {
    const Icon = FEED_ICON[f.type];
    const club = f.clubId ? data.crestLookup[f.clubId] : undefined;
    return (
      <li className={s.event}>
        {club && f.type !== "paper" ? <CrestMark club={club} size={26} /> : <Icon size={20} strokeWidth={1.7} aria-hidden />}
        <span>{f.text}</span>
      </li>
    );
  }
  return (
    <li className={s.result} data-me={r.homeId === myClub || r.awayId === myClub || undefined}>
      <span data-won={r.homeScore > r.awayScore || undefined}>{r.homeName}</span>
      <b>
        {r.homeScore} - {r.awayScore}
      </b>
      <span data-won={r.awayScore > r.homeScore || undefined}>{r.awayName}</span>
    </li>
  );
}
