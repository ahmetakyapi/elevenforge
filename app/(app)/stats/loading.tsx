import { Skeleton } from "@/components/ui/skeleton";
import s from "./stats.module.css";

export default function StatsLoading() {
  return (
    <div className="page" aria-busy>
      <Skeleton w={280} h={34} />
      <Skeleton w={260} h={18} style={{ margin: "8px 0 28px" }} />
      <Skeleton w={360} h={52} radius={14} />
      <div className={s.pair}>
        <Skeleton h={650} radius={18} />
        <Skeleton h={650} radius={18} />
      </div>
    </div>
  );
}
