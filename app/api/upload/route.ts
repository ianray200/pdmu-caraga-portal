import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";

function normalizePublicUrl(rawUrl?: string): string {
  if (!rawUrl) return "";

  const match = rawUrl.match(/https?:\/\/[^\s\]\)"'`]+/i);
  return (match ? match[0] : rawUrl)
    .trim()
    .replace(/^["'`]+|["'`]+$/g, "")
    .replace(/\/+$/, "");
}

function cleanEnvValue(rawValue?: string): string {
  if (!rawValue) return "";
  return rawValue.trim().replace(/^["'`]+|["'`]+$/g, "");
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function getSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service: string
): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

function sanitizeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

export async function POST(req: NextRequest) {
  try {
    const accountId = cleanEnvValue(
      process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID
    );
    const accessKeyId = cleanEnvValue(process.env.R2_ACCESS_KEY_ID);
    const secretAccessKey = cleanEnvValue(process.env.R2_SECRET_ACCESS_KEY);
    const bucketName = cleanEnvValue(process.env.R2_BUCKET_NAME);
    const publicBaseUrl = normalizePublicUrl(process.env.R2_PUBLIC_URL);

    if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
      return NextResponse.json(
        {
          error:
            "Missing required R2 environment variables (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME).",
        },
        { status: 500 }
      );
    }

    if (!publicBaseUrl) {
      return NextResponse.json(
        {
          error: "Missing or invalid R2_PUBLIC_URL environment variable.",
        },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const rawFiles = formData.getAll("files");
    const singleFile = formData.get("file");

    const files = [
      ...rawFiles,
      ...(singleFile ? [singleFile] : []),
    ].filter((item): item is File => item instanceof File && item.size > 0);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "No file provided in form-data." },
        { status: 400 }
      );
    }

    const urls: string[] = [];
    const keys: string[] = [];

    const region = "auto";
    const service = "s3";
    const host = `${accountId}.r2.cloudflarestorage.com`;

    for (const file of files) {
      const now = new Date();
      const amzDate = now
        .toISOString()
        .replace(/[-:]/g, "")
        .replace(/\.\d{3}Z$/, "Z");
      const dateStamp = amzDate.slice(0, 8);
      const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
      const signingKey = getSigningKey(
        secretAccessKey,
        dateStamp,
        region,
        service
      );

      const arrayBuffer = await file.arrayBuffer();
      const bodyBuffer = Buffer.from(arrayBuffer);
      const payloadHash = sha256Hex(bodyBuffer);

      const safeName = sanitizeFileName(file.name || "upload.jpg") || "upload.jpg";
      const randomPart = crypto.randomBytes(3).toString("hex");
      const objectKey = `activities/${Date.now()}-${randomPart}-${safeName}`;

      const encodedKey = objectKey
        .split("/")
        .map((segment) => encodeURIComponent(segment))
        .join("/");
      const canonicalUri = `/${encodeURIComponent(bucketName)}/${encodedKey}`;
      const endpoint = `https://${host}${canonicalUri}`;
      const contentType = file.type || "application/octet-stream";

      const canonicalHeaders =
        `content-type:${contentType}\n` +
        `host:${host}\n` +
        `x-amz-content-sha256:${payloadHash}\n` +
        `x-amz-date:${amzDate}\n`;

      const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";

      const canonicalRequest = [
        "PUT",
        canonicalUri,
        "",
        canonicalHeaders,
        signedHeaders,
        payloadHash,
      ].join("\n");

      const stringToSign = [
        "AWS4-HMAC-SHA256",
        amzDate,
        credentialScope,
        sha256Hex(canonicalRequest),
      ].join("\n");

      const signature = crypto
        .createHmac("sha256", signingKey)
        .update(stringToSign)
        .digest("hex");

      const authorization =
        `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, ` +
        `SignedHeaders=${signedHeaders}, Signature=${signature}`;

      const r2Response = await fetch(endpoint, {
        method: "PUT",
        headers: {
          Authorization: authorization,
          "Content-Type": contentType,
          "x-amz-content-sha256": payloadHash,
          "x-amz-date": amzDate,
        },
        body: new Uint8Array(bodyBuffer),
      });

      if (!r2Response.ok) {
        const errorText = await r2Response.text();
        return NextResponse.json(
          {
            error: `R2 upload failed (${r2Response.status}) on "${file.name}": ${errorText}`,
          },
          { status: r2Response.status }
        );
      }

      keys.push(objectKey);
      urls.push(`${publicBaseUrl}/${objectKey}`);
    }

    return NextResponse.json(
      {
        url: urls[0],
        urls,
        key: keys[0],
        keys,
      },
      { status: 200 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Unknown upload error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
