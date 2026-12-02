import type { ReceiptReading } from "../../shared/types";
import type { Storage } from "../../worker/deps";
import type { GetSession, SessionUser } from "../../worker/middleware";

export function fakeSession(user: SessionUser | null): GetSession {
  return async () => (user ? { user } : null);
}

export function memoryStorage(): Storage & { files: Map<string, { body: ArrayBuffer; mime: string }> } {
  const files = new Map<string, { body: ArrayBuffer; mime: string }>();
  return {
    files,
    async put(key, body, mime) {
      files.set(key, { body, mime });
    },
    async get(key) {
      const f = files.get(key);
      if (!f) return null;
      return { body: new Blob([f.body]).stream(), mime: f.mime };
    },
  };
}

export function fakeAi(reading: ReceiptReading | null) {
  return async (_bytes: ArrayBuffer, mime: string) => (mime === "application/pdf" ? null : reading);
}
