import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';

const r2Client = new S3Client({
  region: 'auto',
  endpoint: process.env.R2_ENDPOINT,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID!,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
  },
  forcePathStyle: true,
});

const r2 = r2Client;
const BUCKET = process.env.R2_BUCKET!;

export async function r2Put(key: string, body: string, contentType = 'application/json'): Promise<void> {
  await r2.send(new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    Body: body,
    ContentType: contentType,
  }));
}

export async function r2Get<T>(key: string): Promise<T | null> {
  try {
    const res = await r2.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    const text = await res.Body?.transformToString();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch (err: unknown) {
    if ((err as { name?: string }).name === 'NoSuchKey') return null;
    return null;
  }
}

// Like r2Get, but only a missing object counts as empty. Any other failure throws, so a
// read-modify-write never mistakes a passing storage error for an empty file and overwrites it.
export async function r2GetStrict<T>(key: string): Promise<T | null> {
  try {
    const res = await r2.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    const text = await res.Body?.transformToString();
    if (!text) return null;
    return JSON.parse(text) as T;
  } catch (err: unknown) {
    if ((err as { name?: string }).name === 'NoSuchKey') return null;
    throw err;
  }
}

// For counters: r2GetTagged returns the value and its ETag, and r2PutIfTag writes only if the file is still at
// that ETag (or still missing, when the tag is null). It returns false when someone else wrote first.
export async function r2GetTagged<T>(key: string): Promise<{ value: T | null; tag: string | null }> {
  try {
    const res = await r2.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    const text = await res.Body?.transformToString();
    return { value: text ? (JSON.parse(text) as T) : null, tag: res.ETag ?? null };
  } catch (err: unknown) {
    if ((err as { name?: string }).name === 'NoSuchKey') return { value: null, tag: null };
    throw err;
  }
}

export async function r2PutIfTag(key: string, value: unknown, tag: string | null): Promise<boolean> {
  try {
    await r2.send(new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: JSON.stringify(value),
      ContentType: 'application/json',
      ...(tag ? { IfMatch: tag } : { IfNoneMatch: '*' }),
    }));
    return true;
  } catch (err: unknown) {
    const e = err as { name?: string; $metadata?: { httpStatusCode?: number } };
    const code = e.$metadata?.httpStatusCode;
    if (code === 412 || code === 409 || e.name === 'PreconditionFailed') return false;
    throw err;
  }
}

export async function r2Del(keys: string | string[]): Promise<void> {
  const arr = Array.isArray(keys) ? keys : [keys];
  if (arr.length === 0) return;
  if (arr.length === 1) {
    await r2.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: arr[0] })).catch(() => {});
  } else {
    await r2.send(new DeleteObjectsCommand({
      Bucket: BUCKET,
      Delete: { Objects: arr.map(Key => ({ Key })) },
    })).catch(() => {});
  }
}

export async function r2PutBytes(key: string, body: Buffer, contentType: string): Promise<void> {
  await r2.send(new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType }));
}

export async function r2GetBytes(key: string): Promise<Buffer | null> {
  try {
    const res = await r2.send(new GetObjectCommand({ Bucket: BUCKET, Key: key }));
    if (!res.Body) return null;
    return Buffer.from(await res.Body.transformToByteArray());
  } catch {
    return null;
  }
}

export async function r2List(prefix: string): Promise<string[]> {
  const res = await r2.send(new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix }));
  return (res.Contents ?? []).map(obj => obj.Key!).filter(Boolean);
}
