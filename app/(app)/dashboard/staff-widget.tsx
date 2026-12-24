"use client";

import { ClipboardList, HeartPulse, Search, TriangleAlert, UserCheck, UserMinus, Users } from "lucide-react";
import { useState, useTransition } from "react";
import { useToast } from "@/components/ui/toast";
import { hireStaff, fireStaff } from "./staff-actions";
import {
  parseStaffJson,
  staffByRole,
  type StaffRole,
} from "@/lib/staff";
import { Dialog } from "./dialog";
import { TaskRow } from "./task-row";
import { Stars } from "./stars";
import s from "./decisions.module.css";

const fmtM = (cents: number) => `€${+(cents / 100_000_000).toFixed(1).replace(".", ",")}M`;

const ROLE_META: Record<StaffRole, { label: string; effect: string; Icon: typeof ClipboardList }> = {
  headCoach: {
    label: "Başantrenör",
    effect: "Takımın moralini yükseltir",
    Icon: ClipboardList,
  },
  physio: {
    label: "Fizyoterapist",
    effect: "Sakatlık riskini azaltır",
    Icon: HeartPulse,
  },
  scout: {
    label: "Baş Kaşif",
    effect: "Keşiften daha çok aday getirir",
    Icon: Search,
  },
};

export function StaffWidget({ staffJson }: { staffJson: string | null }) {
  const current = parseStaffJson(staffJson);
  const [open, setOpen] = useState(false);
  const [openRole, setOpenRole] = useState<StaffRole | null>(null);
  const [pending, startTransition] = useTransition();
  const toast = useToast();

  const hire = (id: string) => {
    startTransition(async () => {
      const res = await hireStaff({ staffId: id });
      if (!res.ok) {
        toast({
          icon: <TriangleAlert size={18} />,
          title: "İşe alınamadı",
          body: res.error,
          accent: "var(--danger)",
        });
        return;
      }
      setOpenRole(null);
      toast({ icon: <UserCheck size={18} />, title: "Anlaşıldı", body: "Yeni personel kadronda.", accent: "var(--emerald)" });
    });
  };

  const fire = (role: StaffRole) => {
    startTransition(async () => {
      const res = await fireStaff({ role });
      if (!res.ok) {
        toast({ icon: <TriangleAlert size={18} />, title: "Gönderilemedi", body: res.error, accent: "var(--danger)" });
        return;
      }
      toast({ icon: <UserMinus size={18} />, title: "Yollar ayrıldı", body: "Yerine yenisini alabilirsin.", accent: "var(--muted)" });
    });
  };

  const roles = ["headCoach", "physio", "scout"] as const;
  const empty = roles.filter((r) => !current[r]).length;
  const close = () => {
    setOpen(false);
    setOpenRole(null);
  };

  return (
    <>
      <TaskRow
        Icon={Users}
        title="Teknik Kadro"
        note={empty > 0 ? `${empty} görev boş` : roles.map((r) => current[r]?.name).join(", ")}
        waiting={empty > 0}
        onOpen={() => setOpen(true)}
      />
      {open && (
        <Dialog
          key={openRole ?? "roles"}
          title={openRole ? `${ROLE_META[openRole].label} Adayları` : "Teknik Kadro"}
          sub={openRole ? "Tek seferlik ödeme, sözleşme sezon sonunda biter." : undefined}
          onBack={openRole ? () => setOpenRole(null) : undefined}
          onClose={close}
          locked={pending}
        >
          <div className={s.rows}>
            {openRole
              ? staffByRole(openRole).map((m) => {
                  const hired = current[openRole]?.id === m.id;
                  return (
                    <div key={m.id} className={s.row}>
                      <div>
                        <b>{m.name} <Stars tier={m.tier} /></b>
                        <p>{m.bio.replaceAll(" — ", ": ")}</p>
                      </div>
                      <button type="button" className="btn" disabled={pending || hired} onClick={() => hire(m.id)}>
                        {hired ? "Görevde" : `Anlaş, ${fmtM(m.hireCostCents)}`}
                      </button>
                    </div>
                  );
                })
              : roles.map((role) => {
                  const meta = ROLE_META[role];
                  const member = current[role];
                  return (
                    <div key={role} className={s.row}>
                      <meta.Icon size={20} strokeWidth={1.6} aria-hidden />
                      <div>
                        <b>{member ? member.name : meta.label}</b>
                        <p>{member ? meta.label : meta.effect}</p>
                      </div>
                      {member && (
                        <button type="button" className="btn btn-ghost" onClick={() => fire(role)} disabled={pending}>
                          Gönder
                        </button>
                      )}
                      <button type="button" className="btn" onClick={() => setOpenRole(role)} disabled={pending}>
                        {member ? "Değiştir" : "Adayları Gör"}
                      </button>
                    </div>
                  );
                })}
          </div>
        </Dialog>
      )}
    </>
  );
}
