import { Skeleton } from "@/components/ui/skeleton";

export default function StandingsLoading() {
  return (
    <div className="page" aria-busy>
      <Skeleton w={280} h={34} />
      <Skeleton w={260} h={18} style={{ margin: "8px 0 28px" }} />
      <Skeleton h={990} radius={18} />
    </div>
  );
}
