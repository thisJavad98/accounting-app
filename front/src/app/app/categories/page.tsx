import type { Metadata } from "next";
import { CategoriesSettingsView } from "@/components/categories-settings-view";

export const metadata: Metadata = { title: "دسته‌بندی | Categories" };

export default function CategoriesPage() {
  return <CategoriesSettingsView />;
}
