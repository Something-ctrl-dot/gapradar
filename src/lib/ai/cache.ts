import * as fs from "node:fs";
import path from "node:path";
import crypto from "crypto";
import { supabase } from "../supabase";

const RUNTIME_DIR = path.join(process.cwd(), ".gapradar_runtime");
const CACHE_FILE = path.join(RUNTIME_DIR, "cache.json");

export class AICache {
  private data: Record<string, unknown>;

  constructor() {
    this.data = this.load();
  }

  private load(): Record<string, unknown> {
    if (process.env.ENABLE_DATABASE === "true") return {};
    if (!fs.existsSync(RUNTIME_DIR)) fs.mkdirSync(RUNTIME_DIR, { recursive: true });
    if (!fs.existsSync(CACHE_FILE)) return {};
    try {
      return JSON.parse(fs.readFileSync(CACHE_FILE, "utf8"));
    } catch {
      return {};
    }
  }

  private save() {
    if (process.env.ENABLE_DATABASE === "true") return;
    fs.writeFileSync(CACHE_FILE, JSON.stringify(this.data, null, 2), "utf8");
  }

  public getKey(provider: string, model: string, promptVersion: string, schemaVersion: string, reviewText: string) {
    return crypto.createHash("sha256").update(`${provider}|${model}|${promptVersion}|${schemaVersion}|${reviewText}`).digest("hex");
  }

  public async get(key: string): Promise<unknown | null> {
    if (process.env.ENABLE_DATABASE === "true" && supabase) {
      const { data, error } = await supabase.from('analysis_cache').select('result').eq('cache_key', key).single();
      if (error || !data) return null;
      return data.result;
    }
    return this.data[key] || null;
  }

  public async set(
    key: string,
    result: unknown,
    metadata?: { provider: string; model: string }
  ) {
    if (process.env.ENABLE_DATABASE === "true" && supabase) {
      await supabase.from('analysis_cache').upsert({ 
        cache_key: key, 
        result, 
        provider: metadata?.provider ||
          (result as { provider?: string } | null)?.provider ||
          "unknown",
        model: metadata?.model ||
          (result as { model?: string } | null)?.model ||
          "unknown" 
      });
      return;
    }
    this.data[key] = result;
    this.save();
  }
}
