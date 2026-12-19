import { TransactionDetailView } from "@/components/transaction-detail-view";

export function generateStaticParams() {
  return [{ id: "offline-shell" }];
}

export default async function TransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <TransactionDetailView id={id} />;
}
