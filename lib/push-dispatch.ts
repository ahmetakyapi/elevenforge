/**
 * Oyun olaylarını telefona taşıyan bildirimler.
 *
 * Hepsi "olursa iyi olur" türünden: bildirim gitmezse oyun yine doğrudur, bu
 * yüzden buradaki hiçbir hata çağırana geri dönmez.
 */
import { sendPush, type PushPayload } from "@/lib/push";

type Side = { name: string; ownerUserId: string | null };

async function deliver(messages: Array<{ userId: string; payload: PushPayload }>): Promise<void> {
  await Promise.allSettled(messages.map((m) => sendPush(m.userId, m.payload)));
}

/** Maçın oynandığını haber verir. Skoru söylemez: maç daha izlenmedi. */
export async function pushResults(
  weekNumber: number,
  matches: Array<{ home: Side; away: Side }>,
): Promise<void> {
  await deliver(
    matches.flatMap(({ home, away }) =>
      [home, away].flatMap(({ ownerUserId }) =>
        ownerUserId
          ? [
              {
                userId: ownerUserId,
                payload: {
                  title: "Maçın Oynandı",
                  body: `${weekNumber}. hafta, ${home.name} - ${away.name}. Sonucu izlemeden görme.`,
                  url: "/match",
                },
              },
            ]
          : [],
      ),
    ),
  );
}

/** Raporu hazır olan kaşifleri haber verir. */
export async function pushScoutReports(clubs: Side[]): Promise<void> {
  await deliver(
    clubs.flatMap((c) =>
      c.ownerUserId
        ? [
            {
              userId: c.ownerUserId,
              payload: {
                title: "Kaşif Döndü",
                body: `${c.name} kaşifinin raporu hazır.`,
                url: "/transfer",
              },
            },
          ]
        : [],
    ),
  );
}

/** Transferde bir şey olduğunda karşı tarafı haber verir. */
export async function pushTransfer(input: {
  userId: string | null | undefined;
  title: string;
  body: string;
}): Promise<void> {
  if (!input.userId) return;
  await deliver([
    { userId: input.userId, payload: { title: input.title, body: input.body, url: "/transfer" } },
  ]);
}
