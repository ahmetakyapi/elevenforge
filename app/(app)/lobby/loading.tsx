import { Skeleton } from "@/components/ui/skeleton";

export default function LobbyLoading() {
  return (
    <div className="page" aria-busy="true">
      <Skeleton w={140} h={34} />
      <Skeleton w="100%" h={116} radius={18} style={{ marginTop: 24 }} />
      <Skeleton w="100%" h={176} radius={18} style={{ marginTop: 78 }} />
    </div>
  );
}
