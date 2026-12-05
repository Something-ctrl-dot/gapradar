import * as fs from "node:fs";
import path from "path";

const RUNTIME_DIR = path.join(process.cwd(), ".gapradar_runtime");
const LEDGER_FILE = path.join(RUNTIME_DIR, "ledger.json");

type LedgerData = {
  minuteTimestamps: number[];
  dayTimestamps: number[];
};

export class Ledger {
  private data: LedgerData;

  constructor() {
    this.data = this.load();
  }

  private load(): LedgerData {
    if (!fs.existsSync(RUNTIME_DIR)) fs.mkdirSync(RUNTIME_DIR, { recursive: true });
    if (!fs.existsSync(LEDGER_FILE)) return { minuteTimestamps: [], dayTimestamps: [] };
    try {
      return JSON.parse(fs.readFileSync(LEDGER_FILE, "utf8"));
    } catch {
      return { minuteTimestamps: [], dayTimestamps: [] };
    }
  }

  private save() {
    fs.writeFileSync(LEDGER_FILE, JSON.stringify(this.data), "utf8");
  }

  public canRequest(): boolean {
    const now = Date.now();
    const oneMinAgo = now - 60 * 1000;
    const oneDayAgo = now - 24 * 60 * 60 * 1000;

    this.data.minuteTimestamps = this.data.minuteTimestamps.filter(t => t > oneMinAgo);
    this.data.dayTimestamps = this.data.dayTimestamps.filter(t => t > oneDayAgo);

    const maxMin = parseInt(process.env.AI_MAX_REQUESTS_PER_MINUTE || "2", 10);
    const maxDay = parseInt(process.env.AI_MAX_REQUESTS_PER_DAY || "40", 10);

    return this.data.minuteTimestamps.length < maxMin && this.data.dayTimestamps.length < maxDay;
  }

  public recordRequest() {
    const now = Date.now();
    this.data.minuteTimestamps.push(now);
    this.data.dayTimestamps.push(now);
    this.save();
  }

  public getStats() {
    const now = Date.now();
    const oneDayAgo = now - 24 * 60 * 60 * 1000;
    return {
      usedMinute: this.data.minuteTimestamps.filter(t => t > now - 60000).length,
      usedDay: this.data.dayTimestamps.filter(t => t > oneDayAgo).length,
      maxDay: parseInt(process.env.AI_MAX_REQUESTS_PER_DAY || "40", 10)
    };
  }
}
