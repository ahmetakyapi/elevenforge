import { Skeleton } from "@/components/ui/skeleton";
import s from "./tactic.module.css";

/** Ekranın kendi ızgarası; veri gelince hiçbir kutu yer değiştirmez. */
export default function TacticLoading() {
  return (
    <div className="page" aria-busy="true" aria-label="Taktik yükleniyor">
      <Skeleton w={260} h={32} />
      <Skeleton w={270} h={18} style={{ margin: "8px 0 30px" }} />
      <div className={s.layout}>
        <div className={s.field}>
          <Skeleton w="100%" h={44} radius={12} />
          <div className={s.pitch}><div className="tactic-turf" /></div>
        </div>
        <Skeleton w="100%" h="100%" radius={18} />
      </div>
    </div>
  );
}
