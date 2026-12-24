import { Skeleton } from "@/components/ui/skeleton";
import s from "./crew.module.css";

export default function CrewLoading() {
  return (
    <div className="page" aria-busy="true">
      <Skeleton w={180} h={32} />
      <Skeleton w={160} h={18} style={{ margin: "8px 0 28px" }} />
      <div className={s.grid}>
        <Skeleton w="100%" h="100%" radius={18} />
        <Skeleton w="100%" h="100%" radius={18} />
      </div>
    </div>
  );
}
