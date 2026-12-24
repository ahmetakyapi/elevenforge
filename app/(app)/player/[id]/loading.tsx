import { Skeleton } from "@/components/ui/skeleton";
import s from "./player.module.css";

export default function PlayerLoading() {
  return (
    <div className="page" aria-busy="true" aria-label="Oyuncu yükleniyor">
      <div className={s.back}><Skeleton w={130} h={20} /></div>
      <Skeleton w="100%" h={272} radius={24} />
      <div className={s.grid}>
        <Skeleton w="100%" h={340} radius={18} />
        <Skeleton w="100%" h={340} radius={18} />
      </div>
    </div>
  );
}
