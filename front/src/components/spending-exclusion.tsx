import { useStore } from "./store";

export function SpendingExclusion({ checked, onChange }: {
  checked: boolean;
  onChange: (value: boolean) => void;
}) {
  const { settings } = useStore();
  if (!settings.spendingPlan?.enabled) return null;
  const fa = settings.locale === "fa";
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-2xl bg-sunken p-3">
      <input
        type="checkbox"
        className="size-5 shrink-0 accent-brand"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="grid gap-1">
        <span className="text-sm font-semibold">{fa ? "این خرج از بودجهٔ ماهانه کم نشه" : "Exclude from spending plan"}</span>
        <span className="text-xs text-muted">{fa ? "در گزارش‌ها و ماندهٔ حساب لحاظ می‌شه." : "Still included in reports and account balances."}</span>
      </span>
    </label>
  );
}
