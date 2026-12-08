import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const STORAGE_BUCKET = 'activities';

function sanitizeFileName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function POST(req: NextRequest) {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return NextResponse.json(
      {
        error:
          'Missing SUPABASE_URL or SUPABASE_ANON_KEY environment variables.',
      },
      { status: 500 }
    );
  }

  try {
    const formData = await req.formData();
    const rawFiles = formData.getAll('files');
    const singleFile = formData.get('file');

    const files = [...rawFiles, ...(singleFile ? [singleFile] : [])].filter(
      (item): item is File => item instanceof File && item.size > 0
    );

    if (files.length === 0) {
      return NextResponse.json(
        { error: 'No file provided in form-data.' },
        { status: 400 }
      );
    }

    const baseUrl = SUPABASE_URL.replace(/\/+$/, '');
    const urls: string[] = [];
    const keys: string[] = [];

    for (const file of files) {
      const safeName =
        sanitizeFileName(file.name || 'upload.jpg') || 'upload.jpg';
      const randomPart = crypto.randomBytes(3).toString('hex');
      const objectKey = `posts/${Date.now()}-${randomPart}-${safeName}`;

      const encodedKey = objectKey
        .split('/')
        .map((segment) => encodeURIComponent(segment))
        .join('/');

      const uploadEndpoint = `${baseUrl}/storage/v1/object/${STORAGE_BUCKET}/${encodedKey}`;
      const arrayBuffer = await file.arrayBuffer();
      const bodyBuffer = new Uint8Array(arrayBuffer);
      const contentType = file.type || 'application/octet-stream';

      const uploadRes = await fetch(uploadEndpoint, {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': contentType,
          'x-upsert': 'true',
        },
        body: bodyBuffer,
      });

      if (!uploadRes.ok) {
        const errText = await uploadRes.text();
        return NextResponse.json(
          {
            error: `Supabase Storage upload failed (${uploadRes.status}) on "${file.name}": ${errText}`,
          },
          { status: uploadRes.status }
        );
      }

      const publicUrl = `${baseUrl}/storage/v1/object/public/${STORAGE_BUCKET}/${encodedKey}`;
      keys.push(objectKey);
      urls.push(publicUrl);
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
    const message = err instanceof Error ? err.message : 'Unknown upload error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
