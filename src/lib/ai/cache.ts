import * as fs from "node:fs";
import path from "path";
import crypto from "crypto";
import { ClassificationResult } from "./schema";

const RUNTIME_DIR = path.join(process.cwd(), ".gapradar_runtime");
const CACHE_FILE = path.join(RUNTIME_DIR, "cache.json");

export class AICache {
  private data: Record<string, ClassificationResult>;

  constructor() {
    this.data = this.load();
  }

  private load(): Record<string, ClassificationResult> {
    if (!fs.existsSync(RUNTIME_DIR)) fs.mkdirSync(RUNTIME_DIR, { recursive: true });
    if (!fs.existsSync(CACHE_FILE)) return {};
    try {
      return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
    } catch {
      return {};
    }
  }

  private save() {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(this.data, null, 2), "utf8");
  }

  public getKey(provider: string, model: string, promptVersion: string, schemaVersion: string, reviewText: string) {
    return crypto.createHash("sha256").update(`${provider}|${model}|${promptVersion}|${schemaVersion}|${reviewText}`).digest("hex");
  }

  public get(key: string): ClassificationResult | null {
    return this.data[key] || null;
  }

  public set(key: string, result: ClassificationResult) {
    this.data[key] = result;
    this.save();
  }
}
