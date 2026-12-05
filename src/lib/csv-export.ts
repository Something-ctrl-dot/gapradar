import Papa from "papaparse";
import { ProcessedRecord, REQUIRED_HEADERS } from "./csv-processor";

export function exportCleanCSV(records: ProcessedRecord[]): string {
  const safeRecords = records.map(r => {
    // Cast to a generic record so we can safely mutate numeric/literal fields for export
    const copy = { ...r } as Record<string, string | number>;
    REQUIRED_HEADERS.forEach(h => {
      const val = String(copy[h] ?? "");
      // Formula injection protection
      if (/^[=+\-@]/.test(val)) {
        copy[h] = "'" + val;
      }
    });
    return copy;
  });

  return Papa.unparse(safeRecords, { columns: REQUIRED_HEADERS, quotes: true });
}
