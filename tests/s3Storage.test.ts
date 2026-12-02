import { afterEach, describe, expect, it, vi } from "vitest";
import { s3Storage } from "../worker/lib/s3Storage";

const cfg = {
  accessKeyId: "AKID",
  secretAccessKey: "SECRET",
  endpoint: "https://s3.example.neon.tech/",
  region: "us-east-2",
  bucket: "uploads",
};

afterEach(() => vi.unstubAllGlobals());

describe("s3Storage (Neon Object Storage, path-style)", () => {
  it("PUTs to endpoint/bucket/key with the content type and a SigV4 signature", async () => {
    const seen: Request[] = [];
    vi.stubGlobal("fetch", async (req: Request) => (seen.push(req), new Response("", { status: 200 })));
    await s3Storage(cfg).put("receipts/u1/abc", new Uint8Array([1, 2]).buffer, "image/png");
    expect(seen).toHaveLength(1);
    expect(seen[0].method).toBe("PUT");
    expect(seen[0].url).toBe("https://s3.example.neon.tech/uploads/receipts/u1/abc");
    expect(seen[0].headers.get("content-type")).toBe("image/png");
    expect(seen[0].headers.get("authorization")).toMatch(/^AWS4-HMAC-SHA256 Credential=AKID\/\d{8}\/us-east-2\/s3\//);
  });

  it("GET returns the body and content type", async () => {
    vi.stubGlobal("fetch", async () => new Response("hello", { headers: { "content-type": "application/pdf" } }));
    const f = await s3Storage(cfg).get("receipts/u1/abc");
    expect(f?.mime).toBe("application/pdf");
    expect(await new Response(f!.body).text()).toBe("hello");
  });

  it("GET returns null on 404", async () => {
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    expect(await s3Storage(cfg).get("nope")).toBeNull();
  });

  it("PUT throws when the store refuses", async () => {
    vi.stubGlobal("fetch", async () => new Response("denied", { status: 403 }));
    await expect(s3Storage(cfg).put("k", new ArrayBuffer(1), "image/png")).rejects.toThrow(/403/);
  });
});
