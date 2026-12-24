import { Skeleton } from "@/components/ui/skeleton";

/** Sayfanın iskeleti; pazar gelince hiçbir şey yer değiştirmez. */
export default function TransferLoading() {
  return (
    <div className="page" aria-busy>
      <Skeleton w={280} h={34} />
      <Skeleton w={260} h={18} style={{ margin: "8px 0 28px" }} />
      <Skeleton w={300} h={52} radius={14} style={{ marginBottom: 16 }} />
      <Skeleton h={820} radius={18} />
    </div>
  );
}
