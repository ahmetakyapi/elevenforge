import { Skeleton } from "@/components/ui/skeleton";

export default function LeagueSettingsLoading() {
  return (
    <div className="page" aria-busy="true">
      <Skeleton w={260} h={48} style={{ marginBottom: 40 }} />
      <Skeleton w="100%" h={352} radius={16} />
    </div>
  );
}
