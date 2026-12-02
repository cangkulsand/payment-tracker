import { AwsClient } from "aws4fetch";
import type { Storage } from "../deps";

export interface S3Config {
  accessKeyId: string;
  secretAccessKey: string;
  endpoint: string; // AWS_ENDPOINT_URL_S3
  region: string;
  bucket: string;
}

/** Neon Object Storage (S3 API, path-style, SigV4). aws4fetch keeps the Worker small. */
export function s3Storage(cfg: S3Config): Storage {
  const aws = new AwsClient({
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    region: cfg.region,
    service: "s3",
  });
  const base = cfg.endpoint.replace(/\/+$/, "");
  const url = (key: string) => `${base}/${cfg.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`;

  return {
    async put(key, body, mime) {
      const res = await aws.fetch(url(key), { method: "PUT", body, headers: { "content-type": mime } });
      if (!res.ok) throw new Error(`Storage upload failed: ${res.status} ${await res.text()}`);
    },
    async get(key) {
      const res = await aws.fetch(url(key), { method: "GET" });
      if (res.status === 404) return null;
      if (!res.ok || !res.body) throw new Error(`Storage read failed: ${res.status}`);
      return { body: res.body, mime: res.headers.get("content-type") ?? "application/octet-stream" };
    },
  };
}
