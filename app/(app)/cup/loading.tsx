import { Skeleton } from "@/components/ui/skeleton";

export default function CupLoading() {
  return (
    <div className="page" aria-busy>
      <Skeleton w={280} h={34} />
      <Skeleton w={220} h={18} style={{ margin: "8px 0 28px" }} />
      <Skeleton h={100} radius={18} />
      <Skeleton h={760} radius={18} style={{ marginTop: 32 }} />
    </div>
  );
}
