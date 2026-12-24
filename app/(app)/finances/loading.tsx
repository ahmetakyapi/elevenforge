import { Skeleton } from "@/components/ui/skeleton";
import s from "./finances.module.css";

export default function FinancesLoading() {
  return (
    <div className="page" aria-busy="true">
      <Skeleton w={110} h={32} style={{ marginBottom: 30 }} />
      <Skeleton w="100%" h={184} radius={24} />
      <div className={s.columns}>
        <Skeleton w="100%" h={360} radius={18} />
        <Skeleton w="100%" h={200} radius={18} />
      </div>
    </div>
  );
}
