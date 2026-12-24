import { Skeleton } from "@/components/ui/skeleton";
import s from "./club.module.css";

export default function ClubLoading() {
  return (
    <div className="page" aria-busy="true" aria-label="Kulüp yükleniyor">
      <div className={s.back}><Skeleton w={130} h={20} /></div>
      <div className={s.id}>
        <Skeleton w={76} h={76} radius={18} />
        <Skeleton w={240} h={58} />
      </div>
      <div className={s.body}>
        <div className={s.side}><Skeleton w="100%" h={252} radius={18} /></div>
        <div className={s.squad}>
          <Skeleton w={80} h={25} style={{ marginBottom: 12 }} />
          <Skeleton w="100%" h={620} radius={18} />
        </div>
      </div>
    </div>
  );
}
