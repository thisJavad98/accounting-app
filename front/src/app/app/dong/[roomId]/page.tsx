import { Suspense } from "react";
import { DongRoomView } from "@/components/dong-room-view";

export default function DongRoomPage() {
  return (
    <Suspense>
      <DongRoomView />
    </Suspense>
  );
}
