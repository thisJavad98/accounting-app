import { AccountDetailView } from "@/components/account-detail-view";

export function generateStaticParams() {
  return [{ id: "offline-shell" }];
}

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <AccountDetailView id={id} />;
}
