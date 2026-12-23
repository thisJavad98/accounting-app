import { Suspense } from "react";
import { DongNewView } from "@/components/dong-new-view";

export default function DongNewPage() {
  return (
    <Suspense>
      <DongNewView />
    </Suspense>
  );
}
