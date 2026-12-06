import { NextRequest, NextResponse } from 'next/server';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const ACCOUNT_ID =
  process.env.R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID;
const ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const BUCKET_NAME = process.env.R2_BUCKET_NAME || 'pdmu-caraga-files';
const PUBLIC_URL = (process.env.R2_PUBLIC_URL || '').replace(/\/$/, '');

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

function getR2Client() {
  if (!ACCOUNT_ID || !ACCESS_KEY_ID || !SECRET_ACCESS_KEY) {
    throw new Error(
      'Missing R2 credentials. Set R2_ACCOUNT_ID (or CLOUDFLARE_ACCOUNT_ID), R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY in Vercel.'
    );
  }

  return new S3Client({
    region: 'auto',
    endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: ACCESS_KEY_ID,
      secretAccessKey: SECRET_ACCESS_KEY,
    },
  });
}

function sanitizeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function POST(req: NextRequest) {
  try {
    if (!PUBLIC_URL) {
      return NextResponse.json(
        { error: 'Missing R2_PUBLIC_URL environment variable in Vercel.' },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const rawFiles = formData.getAll('files');
    const singleFile = formData.get('file');

    const files = [
      ...rawFiles,
      ...(singleFile ? [singleFile] : []),
    ].filter((item): item is File => item instanceof File && item.size > 0);

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'No image files provided in request.' },
        { status: 400 }
      );
    }

    const client = getR2Client();
    const urls: string[] = [];

    for (const file of files) {
      if (!file.type.startsWith('image/')) {
        return NextResponse.json(
          { error: `Invalid file type for "${file.name}". Only images are allowed.` },
          { status: 400 }
        );
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: `"${file.name}" exceeds the 5 MB limit.` },
          { status: 400 }
        );
      }

      const arrayBuffer = await file.arrayBuffer();
      const buffer = Buffer.from(arrayBuffer);
      const safeName = sanitizeFileName(file.name) || 'photo.jpg';
      const key = `activities/${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`;

      await client.send(
        new PutObjectCommand({
          Bucket: BUCKET_NAME,
          Key: key,
          Body: buffer,
          ContentType: file.type || 'image/jpeg',
        })
      );

      urls.push(`${PUBLIC_URL}/${key}`);
    }

    return NextResponse.json({ urls, url: urls[0] }, { status: 200 });
  } catch (err) {
    console.error('POST /api/upload error:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Failed to upload photo(s) to Cloudflare R2.',
      },
      { status: 500 }
    );
  }
}
