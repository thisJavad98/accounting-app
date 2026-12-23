import { Suspense } from "react";
import { DongListView } from "@/components/dong-list-view";

export default function DongPage() {
  return (
    <Suspense>
      <DongListView />
    </Suspense>
  );
}
