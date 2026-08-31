import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import { Storage, type File } from "@google-cloud/storage";

const SIDECAR = "http://127.0.0.1:1106";
const storage = new Storage({
  credentials: {
    audience: "replit",
    subject_token_type: "access_token",
    token_url: `${SIDECAR}/token`,
    type: "external_account",
    credential_source: {
      url: `${SIDECAR}/credential`,
      format: { type: "json", subject_token_field_name: "access_token" },
    },
    universe_domain: "googleapis.com",
  },
  projectId: "",
});

function parsePath(path: string) {
  const parts = path.replace(/^\/+/, "").split("/");
  if (parts.length < 2) throw new Error("Invalid object path");
  return { bucket: parts[0], object: parts.slice(1).join("/") };
}

export async function createCompanyAssetUpload() {
  const dir = process.env.PRIVATE_OBJECT_DIR;
  if (!dir) throw new Error("PRIVATE_OBJECT_DIR is not configured");
  const fullPath = `${dir.replace(/\/$/, "")}/company-assets/${randomUUID()}`;
  const { bucket, object } = parsePath(fullPath);
  const response = await fetch(`${SIDECAR}/object-storage/signed-object-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      bucket_name: bucket,
      object_name: object,
      method: "PUT",
      expires_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error("Unable to create upload URL");
  const data = (await response.json()) as { signed_url: string };
  return {
    uploadURL: data.signed_url,
    objectPath: `/objects/company-assets/${object.split("/").pop()}`,
  };
}

export async function getCompanyAsset(path: string): Promise<File> {
  if (!/^\/objects\/company-assets\/[a-f0-9-]+$/i.test(path)) {
    throw new Error("Invalid company asset path");
  }
  const dir = process.env.PRIVATE_OBJECT_DIR;
  if (!dir) throw new Error("PRIVATE_OBJECT_DIR is not configured");
  const { bucket, object } = parsePath(
    `${dir.replace(/\/$/, "")}/${path.replace(/^\/objects\//, "")}`,
  );
  const file = storage.bucket(bucket).file(object);
  const [exists] = await file.exists();
  if (!exists) throw new Error("Asset not found");
  return file;
}

export async function pipeCompanyAsset(file: File, res: import("express").Response) {
  const [metadata] = await file.getMetadata();
  res.setHeader("Content-Type", metadata.contentType || "application/octet-stream");
  res.setHeader("Cache-Control", "public, max-age=3600");
  if (metadata.size) res.setHeader("Content-Length", String(metadata.size));
  const stream = file.createReadStream();
  Readable.toWeb(stream);
  stream.pipe(res);
}