import { Suspense } from "react";
import { DongJoinView } from "@/components/dong-join-view";

export default function DongJoinPage() {
  return (
    <Suspense>
      <DongJoinView />
    </Suspense>
  );
}
