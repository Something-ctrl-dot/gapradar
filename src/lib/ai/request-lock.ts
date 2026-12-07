import * as fs from "node:fs";
import path from "node:path";
import type { Ledger } from "./ledger";

export async function withProviderAttempt<T>(
  ledger: Ledger,
  task: () => Promise<T>
): Promise<T> {
  const runtimeDir = path.join(
    process.cwd(),
    ".gapradar_runtime"
  );

  fs.mkdirSync(runtimeDir, { recursive: true });

  const lockName = process.env.NODE_ENV === "test"
    ? `provider-test-${process.pid}-${process.env.VITEST_WORKER_ID || "0"}.lock`
    : "provider.lock";

  const lockPath = path.join(runtimeDir, lockName);

  let fd: number;

  try {
    fd = fs.openSync(lockPath, "wx");
  } catch (err) {
    if (
      (err as NodeJS.ErrnoException).code === "EEXIST"
    ) {
      throw new Error(
        "AI provider request already running"
      );
    }

    throw err;
  }

  try {
    if (!ledger.canRequest()) {
      throw new Error("Rate limit exceeded");
    }

    ledger.recordRequest();

    return await task();
  } finally {
    fs.closeSync(fd);
    fs.unlinkSync(lockPath);
  }
}
