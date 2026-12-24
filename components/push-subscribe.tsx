"use client";

import { Bell, BellOff } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";

const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

/**
 * One-tap push opt-in. Registers /sw.js, requests Notification permission,
 * subscribes via PushManager, and POSTs the subscription to the API.
 * Anahtar yoksa ya da tarayıcı desteklemiyorsa hiç görünmez.
 */
export function PushSubscribeButton() {
  const [subscribed, setSubscribed] = useState(false);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  // Yalnız menü açıkken bağlanır; tarayıcıya çizimde bakmak güvenli.
  const supported = VAPID_PUBLIC !== "" && "serviceWorker" in navigator && "PushManager" in window;

  useEffect(() => {
    if (!supported) return;
    navigator.serviceWorker.ready
      .then(async (reg) => setSubscribed(!!(await reg.pushManager.getSubscription())))
      .catch(() => {});
  }, [supported]);
  if (!supported) return null;

  const subscribe = () =>
    startTransition(async () => {
      try {
        const reg = await navigator.serviceWorker.register("/sw.js");
        if ((await Notification.requestPermission()) !== "granted") {
          toast({
            title: "İzin verilmedi",
            body: "Tarayıcının site ayarlarından bildirimlere izin verebilirsin.",
            accent: "var(--danger)",
          });
          return;
        }
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlB64ToUint8Array(VAPID_PUBLIC),
        });
        const res = await fetch("/api/push/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(sub),
        });
        if (!res.ok) throw new Error("subscribe failed");
        setSubscribed(true);
        toast({
          title: "Bildirimler açıldı",
          body: "Maç sonu, kaşif ve transfer haberleri gelecek.",
          accent: "var(--emerald)",
        });
      } catch {
        toast({ title: "Bildirimler açılamadı", body: "Birazdan yeniden dene.", accent: "var(--danger)" });
      }
    });

  const unsubscribe = () =>
    startTransition(async () => {
      try {
        const reg = await navigator.serviceWorker.ready;
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ endpoint: sub.endpoint }),
          });
          await sub.unsubscribe();
        }
        setSubscribed(false);
      } catch {
        toast({ title: "Bildirimler kapatılamadı", body: "Birazdan yeniden dene.", accent: "var(--danger)" });
      }
    });

  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={subscribed ? unsubscribe : subscribe}
      disabled={pending}
      style={{ width: "100%", minHeight: 46 }}
    >
      {subscribed ? <BellOff size={15} strokeWidth={1.7} aria-hidden /> : <Bell size={15} strokeWidth={1.7} aria-hidden />}
      {subscribed ? "Bildirimleri Kapat" : "Bildirimleri Aç"}
    </button>
  );
}

function urlB64ToUint8Array(base64: string): BufferSource {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const safe = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(safe);
  const buf = new ArrayBuffer(raw.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < raw.length; i++) view[i] = raw.charCodeAt(i);
  return buf;
}
