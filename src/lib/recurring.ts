import type { RecurringInterval, RecurringRule, ScheduledPayment } from "./v2-types";

export function addInterval(at: number, interval: RecurringInterval): number {
  const date = new Date(at);
  if (interval === "weekly") date.setDate(date.getDate() + 7);
  else if (interval === "yearly") date.setFullYear(date.getFullYear() + 1);
  else date.setMonth(date.getMonth() + 1);
  return date.getTime();
}

export function scheduledId(ruleId: string, dueAt: number): string {
  return `${ruleId}:${dueAt}`;
}

export function generateUpcoming(
  rule: RecurringRule,
  existing: readonly ScheduledPayment[],
  horizonDays = 45,
  now = Date.now(),
): ScheduledPayment[] {
  if (rule.status !== "active") return [];
  const horizon = now + horizonDays * 24 * 60 * 60 * 1000;
  const known = new Set(existing.filter((item) => item.ruleId === rule.id).map((item) => item.dueAt));
  const created: ScheduledPayment[] = [];
  let due = rule.nextDue;
  let guard = 0;
  while (due <= horizon && guard < 24) {
    if (due >= now - 24 * 60 * 60 * 1000 && !known.has(due)) {
      created.push({
        id: scheduledId(rule.id, due),
        ruleId: rule.id,
        dueAt: due,
        amount: rule.amount,
        amountMinor: rule.amountMinor,
        currency: rule.currency,
        status: "upcoming",
        createdAt: now,
        updatedAt: now,
      });
    }
    due = addInterval(due, rule.interval);
    guard++;
  }
  return created;
}

export function confirmScheduledPayment(
  payment: ScheduledPayment,
  transactionId: string,
  now = Date.now(),
): ScheduledPayment {
  if (payment.status === "paid" && payment.transactionId) return payment;
  return { ...payment, status: "paid", transactionId, updatedAt: now };
}

export function upcomingPayments(payments: readonly ScheduledPayment[], now = Date.now(), days = 14) {
  const until = now + days * 24 * 60 * 60 * 1000;
  return payments
    .filter((payment) => payment.status === "upcoming" && payment.dueAt <= until)
    .sort((a, b) => a.dueAt - b.dueAt);
}
