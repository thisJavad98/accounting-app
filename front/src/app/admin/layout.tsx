import { Suspense } from "react";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col justify-center gap-3 bg-bg px-5">
          <div className="h-40 animate-pulse rounded-2xl bg-sunken motion-reduce:animate-none" />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}
