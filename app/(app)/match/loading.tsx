import { Skeleton } from "@/components/ui/skeleton";

export default function MatchLoading() {
  return (
    <div className="page" aria-busy="true" aria-label="Maç yükleniyor">
      <Skeleton w={260} h={32} />
      <Skeleton w={290} h={18} style={{ margin: "8px 0 30px" }} />
      <Skeleton w="100%" h={320} radius={24} />
    </div>
  );
}
