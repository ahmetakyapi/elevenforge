import { Skeleton } from "@/components/ui/skeleton";
import s from "./newspaper.module.css";

/** Logo zaten basılı, yalnız haber gecikiyor. */
export default function NewspaperLoading() {
  return (
    <div className="page" aria-busy="true">
      <Skeleton w={180} h={32} />
      <Skeleton w={240} h={18} style={{ margin: "8px 0 28px" }} />
      <div className={s.paper}>
        <p className={s.masthead}>
          ElevenForge <span>Spor</span>
        </p>
        <div className={s.sheet} style={{ minHeight: "70vh" }} />
      </div>
    </div>
  );
}
