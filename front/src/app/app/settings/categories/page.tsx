import { redirect } from "next/navigation";

export default async function CategoriesSettingsPage({
  searchParams,
}: PageProps<"/app/settings/categories">) {
  const query = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string") params.set(key, value);
    else if (Array.isArray(value)) {
      for (const item of value) params.append(key, item);
    }
  }
  const suffix = params.toString();
  redirect(suffix ? `/app/categories?${suffix}` : "/app/categories");
}
