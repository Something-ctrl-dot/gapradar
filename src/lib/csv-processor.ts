import Papa from "papaparse";
import { z } from "zod";
import { redactPII } from "./redact";
import { canonicalReviewText, textQuality } from "./text-quality";

export const REQUIRED_HEADERS = [
  "review_id", "brand", "product", "review_text", "rating", "date", "source", "language"
];

export type ProcessedRecord = z.infer<typeof ReviewSchema>;
export type ErrorRecord = { rowNumber: number; message: string };

export type ProcessResult = {
  accepted: ProcessedRecord[];
  errors: ErrorRecord[];
  duplicates: ErrorRecord[];
  metrics: {
    totalInput: number;
    accepted: number;
    invalid: number;
    duplicates: number;
    redactedRecords: number;
    totalReplacements: number;
    uniqueTexts: number;
    excessRepeatedTexts: number;
  };
  warnings: string[];
};

const isValidCalendarDate = (dateString: string) => {
  const [y, m, d] = dateString.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
};

const ReviewSchema = z.object({
  review_id: z.string().min(1, "Review ID is required"),
  brand: z.enum(["Sample Brand A", "Sample Brand B", "Sample Brand C"]),
  product: z.string().min(1, "Product is required"),
  review_text: z.string().min(5, "Review must be at least 5 characters").max(2000, "Review must be under 2000 characters"),
  rating: z.coerce.number().int("Rating must be an integer").min(1).max(5),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD").refine(isValidCalendarDate, "Invalid calendar date"),
  source: z.literal("SYNTHETIC_SAMPLE"),
  language: z.enum(["en", "hi", "hinglish"]),
});

export function processCSV(file: File, fileContent: string): ProcessResult {
  const warnings: string[] = [];
  
  if (file.size > 1024 * 1024) throw new Error("File exceeds 1 MB limit.");
  
  let text = fileContent;
  if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1); // Strip BOM

  // Manually check raw headers BEFORE Papa Parse renames duplicates
  const firstRowParse = Papa.parse<string[]>(text, { preview: 1, header: false });
  if (firstRowParse.data.length > 0 && firstRowParse.data[0]) {
    const rawHeaders = firstRowParse.data[0].map(h => h.trim());
    const duplicatesHeaders = rawHeaders.filter((h, i) => rawHeaders.indexOf(h) !== i);
    if (duplicatesHeaders.length > 0) {
      throw new Error(`Duplicate headers detected: ${duplicatesHeaders.join(", ")}`);
    }
  }

  // Provide generic type so TypeScript knows the row is a Record, not unknown
  const parsed = Papa.parse<Record<string, string | undefined>>(text, { header: true, skipEmptyLines: "greedy" });
  
  if (parsed.errors.length > 0 && parsed.data.length === 0) {
    throw new Error("Malformed CSV: " + parsed.errors[0].message);
  }
  if (parsed.data.length > 300) {
    throw new Error(`File contains ${parsed.data.length} records. Maximum allowed is 300.`);
  }

  const headers = parsed.meta.fields || [];
  const missing = REQUIRED_HEADERS.filter(h => !headers.includes(h));
  if (missing.length > 0) throw new Error(`Missing required columns: ${missing.join(", ")}`);
  
  if (headers.length > REQUIRED_HEADERS.length) {
    warnings.push("Extra columns detected and discarded.");
  }

  const accepted: ProcessedRecord[] = [];
  const errors: ErrorRecord[] = [];
  const duplicates: ErrorRecord[] = [];
  const seenIds = new Set<string>();
  const seenText = new Set<string>(); 

  let redactedRecords = 0;
  let totalReplacements = 0;

  parsed.data.forEach((row, index) => {
    const rowNum = index + 2; 
    
    const cleanRow: Record<string, string> = {};
    REQUIRED_HEADERS.forEach(h => cleanRow[h] = (row[h] || "").toString().trim());

    const result = ReviewSchema.safeParse(cleanRow);
    if (!result.success) {
      const msg = result.error.issues.map(e => e.message).join(" | ");
      errors.push({ rowNumber: rowNum, message: msg });
      return;
    }

    const data = result.data;

    if (seenIds.has(data.review_id)) {
      errors.push({ rowNumber: rowNum, message: `Duplicate review_id: ${data.review_id}` });
      return;
    }
    seenIds.add(data.review_id);

    const { redactedText, replacements } = redactPII(data.review_text);
    if (replacements > 0) {
      redactedRecords++;
      totalReplacements += replacements;
    }

    const normal = canonicalReviewText(redactedText);
    const fingerprint = `${data.brand}::${normal}`;
    if (seenText.has(fingerprint)) {
      duplicates.push({ rowNumber: rowNum, message: "Duplicate text for this brand" });
      return;
    }
    seenText.add(fingerprint);

    accepted.push({ ...data, review_text: redactedText });
  });

  const quality = textQuality(accepted);
  if (quality.excessRepeatedTexts) warnings.push("Identical review text across brands is retained and flagged; it is not independent evidence.");

  return {
    accepted,
    errors,
    duplicates,
    warnings,
    metrics: {
      totalInput: parsed.data.length,
      accepted: accepted.length,
      invalid: errors.length,
      duplicates: duplicates.length,
      redactedRecords,
      totalReplacements,
      uniqueTexts: quality.uniqueTexts,
      excessRepeatedTexts: quality.excessRepeatedTexts,
    },
  };
}
