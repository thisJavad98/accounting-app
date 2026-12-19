import type { Metadata } from "next";
import { BudgetView } from "@/components/budget-view";

export const metadata: Metadata = { title: "بودجه | Budget" };

export default function BudgetPage() {
  return <BudgetView />;
}
