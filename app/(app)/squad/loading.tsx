import { Skeleton } from "@/components/ui/skeleton";

export default function SquadLoading() {
  return (
    <div className="page" aria-busy="true" aria-label="Kadro yükleniyor">
      <Skeleton w={260} h={32} />
      <Skeleton w={210} h={18} style={{ margin: "8px 0 30px" }} />
      <Skeleton w="100%" h={80} radius={18} />
      <Skeleton w="100%" h={44} radius={12} style={{ margin: "32px 0 24px" }} />
      <Skeleton w="100%" h={520} radius={18} />
    </div>
  );
}
