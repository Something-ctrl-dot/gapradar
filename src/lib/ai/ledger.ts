import * as fs from "node:fs";
import path from "node:path";

const RUNTIME_DIR = path.join(process.cwd(), ".gapradar_runtime");
const LEDGER_FILE = path.join(RUNTIME_DIR, "ledger.json");

type LedgerData = {
  minuteTimestamps: number[];
  dayTimestamps: number[];
};

export class Ledger {
  private load(): LedgerData {
    if (!fs.existsSync(RUNTIME_DIR)) fs.mkdirSync(RUNTIME_DIR, { recursive: true });
    if (!fs.existsSync(LEDGER_FILE)) return { minuteTimestamps: [], dayTimestamps: [] };
    try {
      return JSON.parse(fs.readFileSync(LEDGER_FILE, "utf8"));
    } catch {
      return { minuteTimestamps: [], dayTimestamps: [] };
    }
  }

  private save(data: LedgerData) {
    fs.writeFileSync(LEDGER_FILE, JSON.stringify(data), "utf8");
  }

  public canRequest(): boolean {
    const now = Date.now();
    const oneMinAgo = now - 60 * 1000;
    const oneDayAgo = now - 24 * 60 * 60 * 1000;

    const data = this.load();
    data.minuteTimestamps = data.minuteTimestamps.filter(t => t > oneMinAgo);
    data.dayTimestamps = data.dayTimestamps.filter(t => t > oneDayAgo);

    const maxMin = parseInt(process.env.AI_MAX_REQUESTS_PER_MINUTE || "2", 10);
    const maxDay = parseInt(process.env.AI_MAX_REQUESTS_PER_DAY || "40", 10);

    return data.minuteTimestamps.length < maxMin && data.dayTimestamps.length < maxDay;
  }

  public recordRequest() {
    const now = Date.now();
    const data = this.load();
    data.minuteTimestamps.push(now);
    data.dayTimestamps.push(now);
    this.save(data);
  }
}
