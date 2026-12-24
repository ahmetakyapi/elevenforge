import { Skeleton } from "@/components/ui/skeleton";

export default function ProfileLoading() {
  return (
    <div className="page" aria-busy="true">
      <Skeleton w={300} h={92} style={{ marginBottom: 78 }} />
      <Skeleton w="100%" h={88} radius={18} />
      <Skeleton w="100%" h={240} radius={18} style={{ marginTop: 78 }} />
    </div>
  );
}
