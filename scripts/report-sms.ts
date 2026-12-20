import { performance } from "node:perf_hooks";
import { smsFixtures, SMS_FIXTURE_VERSION } from "../tests/fixtures/sms/v1";
import { intakeSms } from "../src/lib/sms-intake";
import { analyzeBankSms, MAX_SMS_LENGTH, parseBankSmsBatch, type ParsedSms } from "../src/lib/sms-parser";
import { iranianBanks, REGISTRY_REVIEWED } from "../src/lib/sms/banks";

const results = smsFixtures.map((fixture) => {
  const result = analyzeBankSms(fixture.sms, { sender: fixture.sender });
  const expected = Object.entries(fixture.expected ?? {});
  const fields = expected.map(([key, value]) => ({
    key,
    passed: result.status === "recognized" && result.parsed[key as keyof ParsedSms] === value,
  }));
  const passed = fixture.rejected ? result.status === "rejected" && result.reason === fixture.rejected
    : fixture.unsupported ? result.status === "unsupported"
      : result.status === "recognized" && fields.every((field) => field.passed);
  return { fixture, fields, passed };
});

function printTable(header: string[], rows: (string | number)[][]) {
  console.log(`| ${header.join(" | ")} |\n| ${header.map(() => "---").join(" | ")} |`);
  for (const row of rows) console.log(`| ${row.map((cell) => String(cell).replaceAll("|", "\\|")).join(" | ")} |`);
}

async function main() {
  if (process.argv.includes("--coverage")) {
    const rows = iranianBanks.map((bank) => {
      const fixtures = results.filter(({ fixture }) => fixture.bankId === bank.id);
      const passed = fixtures.filter((result) => result.passed).length;
      const source = bank.sources?.[0];
      const sender = bank.senders?.filter((item) => !item.historical).map((item) => `[${item.value}](${item.source})`).join(", ");
      return [
        `\`${bank.id}\``, `${bank.fa} / ${bank.en}`, bank.status,
        sender ? `${sender}¹` : "—",
        bank.templates?.length ? `[${bank.templates.join(", ")}](${source})²` : "—",
        fixtures.length, passed, fixtures.length - passed,
        bank.templates?.length ? "W, D, P, B + layout²" : "W, D, P, B",
        "A, C, B, D, I",
        REGISTRY_REVIEWED,
      ];
    });
    printTable(["ID", "Bank", "Registry evidence", "Documented sender", "Documented layout", "Fixtures", "Passed", "Failed",
      "Fixture types", "Fixture fields", "Reviewed"], rows);
  } else {
    console.log(`Fixture registry v${SMS_FIXTURE_VERSION}\n`);
    printTable(["Evidence", "Fixtures", "Passed", "Failed"], ["synthetic", "documented-layout"].map((evidence) => {
      const group = results.filter(({ fixture }) => fixture.evidence === evidence);
      const passed = group.filter((result) => result.passed).length;
      return [evidence, group.length, passed, group.length - passed];
    }));

    const metrics = [
      ["Bank identification", ["bankId"]],
      ["Transaction classification and direction", ["type", "kind", "balanceOnly"]],
      ["Amount extraction and exact conversion", ["transactionAmount", "amountMinor", "amountToman"]],
      ["Currency extraction", ["currency", "availableBalanceCurrency"]],
      ["Balance extraction", ["balance", "availableBalance"]],
      ["Date and time extraction", ["dateStated", "writtenDate", "at", "clock"]],
      ["Account and card identification", ["account", "accountIdentifier", "cardIdentifier"]],
      ["Reference and tracking extraction", ["reference", "tracking"]],
    ] as const;
    const rows: (string | number)[][] = metrics.map(([label, keys]) => {
      const checks = results.flatMap(({ fields }) => fields.filter((field) => (keys as readonly string[]).includes(field.key)));
      const passed = checks.filter((check) => check.passed).length;
      return [label, passed, checks.length, checks.length - passed];
    });
    const negatives = results.filter(({ fixture }) => fixture.rejected || fixture.unsupported);
    const rejected = negatives.filter((result) => result.passed).length;
    rows.push(["Non-financial and malformed rejection", rejected, negatives.length, negatives.length - rejected]);

    const raw = "بانک ملت\nبرداشت 2,600,001 ریال\nحساب ****0000\n2026-03-21 10:30\nمرجع AA0000";
    const first = await intakeSms(raw, "IRT", []);
    if (first.status !== "old" && first.status !== "ready") throw new Error("Duplicate benchmark fixture could not be parsed.");
    const duplicate = await intakeSms(raw.replace("2,600,001", "۲٬۶۰۰٬۰۰۱"), "IRR", [first.tx]);
    const distinct = await intakeSms(raw.replace("AA0000", "AA0001"), "IRT", [first.tx]);
    const uncertain = await intakeSms(raw.replace("برداشت", "برداشت:"), "IRT", [first.tx]);
    const duplicateChecks = [
      duplicate.status === "duplicate",
      (distinct.status === "old" || distinct.status === "ready") && !distinct.review.potentialDuplicate,
      (uncertain.status === "old" || uncertain.status === "ready") && uncertain.review.potentialDuplicate,
    ];
    rows.push(["Duplicate decisions", duplicateChecks.filter(Boolean).length, duplicateChecks.length, duplicateChecks.filter((ok) => !ok).length]);
    console.log();
    printTable(["Metric", "Passing field checks", "Total checks", "Failed"], rows);
    if (duplicateChecks.some((ok) => !ok)) process.exitCode = 1;

    const examples = smsFixtures.map((fixture) => fixture.sms);
    for (const raw of examples) parseBankSmsBatch(raw);
    const timings: number[] = [];
    const start = performance.now();
    for (let i = 0; i < 10_000; i++) {
      const startOne = performance.now();
      parseBankSmsBatch(examples[i % examples.length]);
      timings.push(performance.now() - startOne);
    }
    const elapsed = performance.now() - start;
    timings.sort((a, b) => a - b);
    const malformed = "برداشت ".repeat(Math.floor(MAX_SMS_LENGTH / 7));
    const started = performance.now();
    parseBankSmsBatch(malformed);
    const maxInput = performance.now() - started;
    console.log(`\n10,000 single-message batch calls in ${elapsed.toFixed(1)} ms (${process.platform} ${process.arch}, Node ${process.version}). Median ${timings[5000].toFixed(3)} ms, p95 ${timings[9500].toFixed(3)} ms. A malformed input of ${malformed.length} characters took ${maxInput.toFixed(2)} ms.`);
  }
  if (results.some((result) => !result.passed)) process.exitCode = 1;
}

void main();
