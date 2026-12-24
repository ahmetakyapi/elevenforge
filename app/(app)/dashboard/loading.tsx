import { Skeleton } from "@/components/ui/skeleton";
import s from "./dashboard.module.css";

/** Sayfanın iskeleti: aynı ızgaralar, aynı sıra; veri gelince hiçbir şey kaymaz. */
export default function DashboardLoading() {
  return (
    <div className="page" aria-busy="true">
      <Skeleton w={210} h={32} />
      <Skeleton w={190} h={18} style={{ margin: "8px 0 30px" }} />
      <Skeleton w="100%" h={332} radius={24} />
      <div className={s.columns}>
        <Skeleton w="100%" h={440} radius={18} />
        <Skeleton w="100%" h={440} radius={18} />
      </div>
    </div>
  );
}
