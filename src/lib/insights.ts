import { monthDays, shiftMonth, todayKey, type DayKey } from "./dates";
import { minorToMoney, summarizeTransactions } from "./finance";
import { budgetProgress } from "./budgets";
import { goalProgress } from "./goals";
import type { Budget, GoalEvent, SavingGoal } from "./v2-types";
import type { Currency, Locale, Transaction } from "./types";

export type Insight = {
  id: string;
  tone: "neutral" | "attention";
  fa: string;
  en: string;
  estimate?: boolean;
};

function monthExpenses(transactions: readonly Transaction[], start: DayKey, locale: Locale) {
  const days = new Set(monthDays(start, locale));
  return transactions.filter((tx) => {
    if (tx.smsBalanceOnly || tx.kind !== "expense") return false;
    const date = new Date(tx.at);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return days.has(key);
  });
}

export function basicInsights(input: {
  transactions: readonly Transaction[];
  locale: Locale;
  currency: Currency;
  budget?: Budget;
  today?: DayKey;
}): Insight[] {
  const today = input.today ?? todayKey();
  const current = monthExpenses(input.transactions, today, input.locale);
  const previousStart = shiftMonth(today, input.locale, -1);
  const previous = monthExpenses(input.transactions, previousStart, input.locale);
  if (current.length < 3) return [];
  const insights: Insight[] = [];
  const now = summarizeTransactions(current, input.currency)[0];
  const before = summarizeTransactions(previous, input.currency)[0];
  if (now && before && before.minor.expenses > BigInt(0)) {
    const groceryNow = now.categoryExpenses.get("grocery") ?? BigInt(0);
    const groceryBefore = before.categoryExpenses.get("grocery") ?? BigInt(0);
    if (groceryBefore > BigInt(0) && groceryNow > (groceryBefore * BigInt(12)) / BigInt(10)) {
      insights.push({
        id: "grocery-up",
        tone: "neutral",
        fa: "خرج خواربار نسبت به ماه قبل بیشتر شده است.",
        en: "Grocery spending is higher than last month.",
      });
    }
  }
  if (now) {
    const top = [...now.categoryExpenses].sort((a, b) => (a[1] === b[1] ? 0 : a[1] > b[1] ? -1 : 1))[0];
    if (top) {
      insights.push({
        id: "top-category",
        tone: "neutral",
        fa: `بیشتر خرج ثبت‌شدهٔ این ماه در دستهٔ ${top[0]} متمرکز است.`,
        en: `Most recorded spending this month is in ${top[0]}.`,
      });
    }
  }
  if (input.budget) {
    const progress = budgetProgress(input.budget, input.transactions, input.locale, today);
    if (progress.approaching || progress.exceeded) {
      insights.push({
        id: "budget",
        tone: "attention",
        fa: progress.exceeded ? "خرج ثبت‌شده از بودجهٔ این ماه بیشتر شده است." : "به سقف بودجهٔ ماهانه نزدیک شده‌اید.",
        en: progress.exceeded ? "Recorded spending is above this month’s budget." : "You are approaching this month’s budget.",
      });
    }
  }
  return insights;
}

export function advancedInsights(input: {
  transactions: readonly Transaction[];
  locale: Locale;
  currency: Currency;
  budget?: Budget;
  goals?: SavingGoal[];
  goalEvents?: GoalEvent[];
  availableFundsMinor?: bigint;
  upcomingMinor?: bigint;
  today?: DayKey;
}): Insight[] {
  const today = input.today ?? todayKey();
  const days = monthDays(today, input.locale);
  const elapsed = Math.max(1, days.indexOf(today) + 1);
  const current = monthExpenses(input.transactions, today, input.locale);
  if (current.length < 5) return [];
  const summary = summarizeTransactions(current, input.currency)[0];
  if (!summary) return [];
  const insights: Insight[] = [];
  const projected = (summary.minor.expenses * BigInt(days.length)) / BigInt(elapsed);
  insights.push({
    id: "projection",
    tone: "neutral",
    estimate: true,
    fa: `اگر روند فعلی ادامه یابد، خرج این ماه حدود ${minorToMoney(projected, summary.currency).toLocaleString("fa-IR")} برآورد می‌شود. این عدد تضمینی نیست.`,
    en: `If the current pace continues, this month’s spending is estimated around ${minorToMoney(projected, summary.currency).toLocaleString("en-US")}. This is not a guarantee.`,
  });
  const remainingDays = Math.max(1, days.length - elapsed + 1);
  if (input.budget) {
    const progress = budgetProgress(input.budget, input.transactions, input.locale, today);
    const allowance = progress.remainingMinor > BigInt(0) ? progress.remainingMinor / BigInt(remainingDays) : BigInt(0);
    insights.push({
      id: "allowance",
      tone: "neutral",
      estimate: true,
      fa: `با بودجهٔ باقی‌مانده، سهم روزانهٔ تقریبی ${minorToMoney(allowance, input.budget.currency).toLocaleString("fa-IR")} است. این برآورد تصمیم مالی قطعی نیست.`,
      en: `With the remaining budget, the approximate daily allowance is ${minorToMoney(allowance, input.budget.currency).toLocaleString("en-US")}. This estimate is not a guaranteed safe amount.`,
    });
  }
  if (input.availableFundsMinor !== undefined) {
    const obligations = input.upcomingMinor ?? BigInt(0);
    const leftover = input.availableFundsMinor - obligations;
    insights.push({
      id: "available",
      tone: "neutral",
      estimate: true,
      fa: leftover >= BigInt(0)
        ? "پس از کنار گذاشتن تعهدهای پیشِ رو، هنوز موجودی قابل برنامه‌ریزی دیده می‌شود. این برآورد بر اساس ثبت‌های فعلی است."
        : "تعهدهای پیشِ رو از موجودی ثبت‌شده بیشتر به نظر می‌رسند. ثبت‌ها ممکن است ناقص باشند.",
      en: leftover >= BigInt(0)
        ? "After upcoming obligations, some recorded funds remain available to plan with. This estimate uses current records only."
        : "Upcoming obligations look larger than recorded funds. Records may be incomplete.",
    });
  }
  for (const goal of input.goals ?? []) {
    const progress = goalProgress(goal, input.goalEvents ?? []);
    insights.push({
      id: `goal-${goal.id}`,
      tone: "neutral",
      fa: `هدف «${goal.title}» حدود ${Math.round(progress.percent)}٪ پیش رفته است.`,
      en: `Goal “${goal.title}” is about ${Math.round(progress.percent)}% complete.`,
    });
  }
    const previous = monthExpenses(input.transactions, shiftMonth(today, input.locale, -1), input.locale);
  if (previous.length >= 5) {
    const before = summarizeTransactions(previous, input.currency)[0];
    if (before && summary.minor.expenses > (before.minor.expenses * BigInt(13)) / BigInt(10)) {
      insights.push({
        id: "unusual",
        tone: "attention",
        fa: "خرج ثبت‌شدهٔ این ماه نسبت به ماه قبل بالاتر است.",
        en: "Recorded spending this month is higher than last month.",
      });
    }
  }
  return insights;
}
