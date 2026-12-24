"use client";

import { useState, type ReactNode } from "react";
import { Segments } from "../segments";
import s from "./stats.module.css";

export function StatViews({ views }: { views: Array<{ key: string; label: string; content: ReactNode }> }) {
  const [at, setAt] = useState(views[0].key);
  return (
    <>
      <Segments id="stat-view" label="İstatistikler" items={views} value={at} onChange={setAt} />
      <div id="stat-view" role="tabpanel" aria-labelledby={`stat-view-${at}`} className={s.pair}>
        {views.find((v) => v.key === at)?.content}
      </div>
    </>
  );
}
