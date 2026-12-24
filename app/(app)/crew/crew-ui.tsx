"use client";

import { useEffect, useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeftRight,
  CircleDot,
  Compass,
  Newspaper,
  SendHorizontal,
  Smile,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { usePolling } from "@/components/dashboard-auto-refresh";
import { CrestMark } from "@/components/ui/crest";
import { formatInZone } from "@/lib/match-time";
import type { ChatMessageView, CrewPageData, FeedItemView } from "@/lib/queries/crew";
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

/** Bu süre içinde yanıt gelmezse mesaj gönderilemedi sayılır. */
const SEND_TIMEOUT_MS = 10_000;

/** Ekrandaki mesaj: kaydedilmiş, yolda ya da gönderilememiş. */
type Line = ChatMessageView & { state?: "sending" | "failed"; error?: string };

export default function CrewUi({ data }: { data: CrewPageData }) {
  return (
    <div className="page">
      <SectionTitle sub={`${data.managerCount} menajer, ${data.botCount} bot kulüp`} />
      <div className={s.grid}>
        <Chat data={data} />
        <Feed data={data} />
      </div>
    </div>
  );
}

function Chat({ data }: { data: CrewPageData }) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [, startTransition] = useTransition();
  const box = useRef<HTMLInputElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const seen = useRef<string | null>(null);

  // Sayfa çizildikten sonra gelenler: yoklamadan ve kendi gönderdiklerimden.
  const [arrived, setArrived] = useState<ChatMessageView[]>([]);
  const [failed, setFailed] = useState<Line[]>([]);
  const saved = useMemo(() => {
    const byId = new Map([...data.messages, ...arrived].map((m) => [m.id, m]));
    return [...byId.values()].sort((a, b) => a.sentAtMs - b.sentAtMs);
  }, [data.messages, arrived]);
  const [lines, addSending] = useOptimistic<Line[], Line>(
    [...saved, ...failed.filter((f) => !saved.some((m) => m.id === f.id))],
    (list, line) => [...list.filter((m) => m.id !== line.id), line],
  );

  usePolling(async () => {
    const after = saved.at(-1)?.id;
    const res = await fetch(`/api/crew/messages${after ? `?after=${after}` : ""}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return false;
    const next = (await res.json()) as { leagueId: string; messages: ChatMessageView[] };
    // Başka sekmede lig değiştirilmişse bu ekran artık eski ligin sohbeti.
    if (next.leagueId !== data.leagueId) router.refresh();
    else if (next.messages.length > 0) setArrived((list) => [...list, ...next.messages]);
    return true;
  }, 5_000);

  // En yeni mesaj altta: ilk açılışta oraya iner, sonra yalnız zaten alttaysan
  // ya da mesajı sen attıysan izler. Eski mesajı okuyanı çekmez.
  const last = lines.at(-1);
  useEffect(() => {
    const el = scroller.current;
    if (!el || !last) return;
    const nearEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
    if (seen.current === null || nearEnd || (last.isMe && seen.current !== last.id)) el.scrollTop = el.scrollHeight;
    seen.current = last.id;
  }, [last]);

  const send = (line: Line) =>
    startTransition(async () => {
      addSending({ ...line, state: "sending" });
      const res = await Promise.race([
        sendChatMessage(line.id, line.body).catch(() => null),
        new Promise<null>((done) => setTimeout(done, SEND_TIMEOUT_MS, null)),
      ]);
      startTransition(() => {
        setFailed((list) => {
          const rest = list.filter((m) => m.id !== line.id);
          return res?.ok ? rest : [...rest, { ...line, state: "failed", error: res?.error }];
        });
        if (res?.ok) setArrived((list) => [...list, res.message]);
      });
    });

  const submit = () => {
    const body = input.trim();
    if (!body) return;
    setInput("");
    setEmojiOpen(false);
    const now = Date.now();
    send({
      id: crypto.randomUUID(),
      userId: data.me.userId,
      userName: "",
      clubId: data.me.clubId,
      body,
      sentAtMs: now,
      timeLabel: formatInZone(now, data.timeZone, { hour: "2-digit", minute: "2-digit" }),
      isMe: true,
    });
  };

  const fill = (text: string) => {
    setInput(text);
    box.current?.focus();
  };

  return (
    <section className={`glass ${s.panel}`} aria-label="Lig sohbeti">
      <div className={s.scroll} ref={scroller}>
        {lines.length === 0 ? (
          <Empty data={data} onPick={fill} />
        ) : (
          <div className={s.messages} role="log" aria-label="Mesajlar">
            {lines.map((m, i) => {
              const joined = lines[i - 1]?.userId === m.userId;
              const club = m.clubId ? data.crestLookup[m.clubId] : undefined;
              return (
                <div
                  key={m.id}
                  className={s.message}
                  data-me={m.isMe || undefined}
                  data-joined={joined || undefined}
                  data-state={m.state}
                >
                  {!m.isMe && (joined || !club ? <span /> : <CrestMark club={club} size={36} />)}
                  <div className={s.bubbles}>
                    {!joined && (
                      <div className={s.who}>
                        {!m.isMe && m.userName}
                        <time>{m.timeLabel}</time>
                      </div>
                    )}
                    <div className={s.bubble}>{m.body}</div>
                    {m.state === "failed" && (
                      <p className={s.failed}>
                        {m.error ?? "Gönderilemedi."}
                        <button type="button" onClick={() => send(m)}>
                          Yeniden Dene
                        </button>
                      </p>
                    )}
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
          submit();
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
          maxLength={500}
          autoComplete="off"
        />
        <button type="submit" className={`btn btn-primary ${s.send}`} disabled={!input.trim()} aria-label="Gönder">
          <SendHorizontal size={20} strokeWidth={1.7} />
        </button>
      </form>
    </section>
  );
}

function Empty({ data, onPick }: { data: CrewPageData; onPick: (text: string) => void }) {
  const alone = data.managerCount < 2;
  return (
    <div className={s.empty}>
      <h2>{alone ? "Rakiplerini Çağır" : "İlk Sözü Sen Söyle"}</h2>
      <p>
        {alone
          ? "Ligde şimdilik tek menajer sensin. Bağlantını açan arkadaşın bir bot kulübün başına geçer."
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
                  <FeedRow key={f.id} item={f} data={data} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function FeedRow({ item: f, data }: { item: FeedItemView; data: CrewPageData }) {
  const r = f.result;
  const myClub = data.me.clubId;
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
