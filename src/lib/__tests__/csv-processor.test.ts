import { describe, it, expect } from "vitest";
import { processCSV } from "../csv-processor";
import { exportCleanCSV } from "../csv-export";
import fs from "node:fs";
import path from "node:path";

const makeFile = (content: string) => new File([content], "test.csv", { type: "text/csv" });
const header = "review_id,brand,product,review_text,rating,date,source,language\n";

describe("CSV Processor", () => {
  it("processes the existing 180-review dataset", () => {
    const csvText = fs.readFileSync(path.join(process.cwd(), "public/data/sample-reviews.csv"), "utf8");
    const file = makeFile(csvText);
    const res = processCSV(file, csvText);
    expect(res.metrics.totalInput).toBe(180);
    expect(res.metrics.accepted).toBe(180);
    expect(res.metrics.invalid).toBe(0);
    expect(res.metrics.uniqueTexts).toBe(141);
    expect(res.metrics.excessRepeatedTexts).toBe(39);
  });

  it("rejects invalid ratings", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,This is a test review,4.5,2025-01-01,SYNTHETIC_SAMPLE,en\nr2,Sample Brand A,roasted makhana,Another test review here,9,2025-01-01,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.invalid).toBe(2);
  });

  it("rejects invalid dates", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,This is a test review,4,2025-02-30,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.invalid).toBe(1);
  });

  it("rejects missing columns", () => {
    const csv = "review_id,brand\nr1,Sample Brand A";
    expect(() => processCSV(makeFile(csv), csv)).toThrow("Missing required columns");
  });

  it("rejects duplicate headers", () => {
    const csv = header.replace("brand", "brand,brand") + `r1,Sample Brand A,Sample Brand A,roasted makhana,This is a test review,4,2025-01-01,SYNTHETIC_SAMPLE,en`;
    expect(() => processCSV(makeFile(csv), csv)).toThrow("Duplicate headers");
  });

  it("rejects empty CSV", () => {
    const csv = header;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.totalInput).toBe(0);
  });

  it("removes same-brand duplicates", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,Duplicate text here,4,2025-01-01,SYNTHETIC_SAMPLE,en\nr2,Sample Brand A,roasted makhana,Duplicate text here,5,2025-01-02,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.accepted).toBe(1);
    expect(res.metrics.duplicates).toBe(1);
  });

  it("retains identical text for different brands", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,Same text here,4,2025-01-01,SYNTHETIC_SAMPLE,en\nr2,Sample Brand B,roasted makhana,Same text here,5,2025-01-02,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.accepted).toBe(2);
    expect(res.metrics.uniqueTexts).toBe(1);
    expect(res.metrics.excessRepeatedTexts).toBe(1);
  });

  it("rejects duplicate review IDs", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,First text here,4,2025-01-01,SYNTHETIC_SAMPLE,en\nr1,Sample Brand B,roasted makhana,Second text here,5,2025-01-02,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.invalid).toBe(1);
  });

  it("redacts emails, phones, PAN, Aadhaar, URLs", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,Contact test@example.com or +91 9876543210 or 1234 5678 9012 or ABCDE1234F or https://test.com,4,2025-01-01,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.redactedRecords).toBe(1);
    expect(res.accepted[0].review_text).toBe("Contact [EMAIL] or [PHONE] or [ID] or [ID] or [URL]");
  });

  it("preserves Hindi text during redaction", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,मखाना बहुत अच्छा है call 9876543210,4,2025-01-01,SYNTHETIC_SAMPLE,hi`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.accepted[0].review_text).toContain("मखाना बहुत अच्छा है");
    expect(res.accepted[0].review_text).toContain("[PHONE]");
  });

  it("handles quoted commas, escaped quotes, and multiline fields", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,"This is a, comma test with ""quotes"" and\nnewlines.",4,2025-01-01,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.accepted).toBe(1);
    expect(res.accepted[0].review_text).toContain("comma test with \"quotes\"");
  });

  it("rejects files over 300 records", () => {
    const rows = Array(301).fill("r1,Sample Brand A,roasted makhana,Text here,4,2025-01-01,SYNTHETIC_SAMPLE,en").join("\n");
    const csv = header + rows;
    expect(() => processCSV(makeFile(csv), csv)).toThrow("Maximum allowed is 300");
  });

  it("handles UTF-8 BOM", () => {
    const csv = "\uFEFF" + header + `r1,Sample Brand A,roasted makhana,Text here,4,2025-01-01,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    expect(res.metrics.accepted).toBe(1);
  });

  it("prevents formula injection in exports", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,=cmd|' /C calc'!A0,4,2025-01-01,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    const exported = exportCleanCSV(res.accepted);
    expect(exported).toContain(`"'=cmd|' /C calc'!A0"`);
  });

  it("reconciles input = accepted + invalid + duplicates", () => {
    const csv = header + `
      r1,Sample Brand A,roasted makhana,Good review here,4,2025-01-01,SYNTHETIC_SAMPLE,en
      r2,Sample Brand A,roasted makhana,Good review here,5,2025-01-01,SYNTHETIC_SAMPLE,en
      r3,Sample Brand A,roasted makhana,Bad review here,9,2025-01-01,SYNTHETIC_SAMPLE,en
    `;
    const res = processCSV(makeFile(csv), csv);
    const sum = res.metrics.accepted + res.metrics.invalid + res.metrics.duplicates;
    expect(res.metrics.totalInput).toBe(sum);
  });

  it("ensures exported CSV contains redacted text only", () => {
    const csv = header + `r1,Sample Brand A,roasted makhana,Call 9876543210 for details,4,2025-01-01,SYNTHETIC_SAMPLE,en`;
    const res = processCSV(makeFile(csv), csv);
    const exported = exportCleanCSV(res.accepted);
    expect(exported).not.toContain("9876543210");
    expect(exported).toContain("[PHONE]");
  });
});
