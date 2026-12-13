import "server-only";

import {
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

let client: S3Client | null = null;
let ready: Promise<string> | null = null;

function required(name: string) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`Object storage is not configured: ${name} is missing.`);
  }
  return value;
}

function bucketName() {
  return required("S3_BUCKET");
}

function s3() {
  if (!client) {
    client = new S3Client({
      endpoint: required("S3_ENDPOINT"),
      region: process.env.S3_REGION?.trim() || "us-east-1",
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === "true",
      credentials: {
        accessKeyId: required("S3_ACCESS_KEY_ID"),
        secretAccessKey: required("S3_SECRET_ACCESS_KEY"),
      },
    });
  }
  return client;
}

function errorMeta(error: unknown) {
  return error as {
    name?: string;
    Code?: string;
    $metadata?: { httpStatusCode?: number };
  };
}

export function isMissingObject(error: unknown) {
  const meta = errorMeta(error);
  return (
    meta.$metadata?.httpStatusCode === 404 ||
    meta.name === "NoSuchKey" ||
    meta.name === "NotFound" ||
    meta.Code === "NoSuchKey"
  );
}

async function ensureBucket() {
  if (!ready) {
    ready = (async () => {
      const name = bucketName();
      try {
        await s3().send(new HeadBucketCommand({ Bucket: name }));
      } catch (error) {
        const status = errorMeta(error).$metadata?.httpStatusCode;
        const code = errorMeta(error).name;
        if (status !== 404 && code !== "NotFound") throw error;
        try {
          await s3().send(new CreateBucketCommand({ Bucket: name }));
        } catch (createError) {
          const createCode = errorMeta(createError).name;
          if (createCode !== "BucketAlreadyOwnedByYou") throw createError;
        }
      }
      return name;
    })().catch((error) => {
      ready = null;
      throw error;
    });
  }
  return ready;
}

export async function putObject(
  key: string,
  body: Uint8Array,
  contentType: string,
) {
  const bucket = await ensureBucket();
  await s3().send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "private, max-age=3600",
    }),
  );
}

export async function getObject(key: string) {
  const bucket = await ensureBucket();
  const object = await s3().send(
    new GetObjectCommand({ Bucket: bucket, Key: key }),
  );
  if (!object.Body) throw new Error("Stored object has no body.");
  return {
    bytes: await object.Body.transformToByteArray(),
    contentType: object.ContentType ?? "application/octet-stream",
  };
}

export async function deleteObject(key: string) {
  const bucket = await ensureBucket();
  await s3().send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function deletePrefix(prefix: string) {
  const bucket = await ensureBucket();
  let token: string | undefined;

  do {
    const page = await s3().send(
      new ListObjectsV2Command({
        Bucket: bucket,
        Prefix: prefix,
        ContinuationToken: token,
      }),
    );
    const keys = (page.Contents ?? [])
      .map((object) => object.Key)
      .filter((key): key is string => Boolean(key));
    if (keys.length > 0) {
      await s3().send(
        new DeleteObjectsCommand({
          Bucket: bucket,
          Delete: {
            Objects: keys.map((key) => ({ Key: key })),
            Quiet: true,
          },
        }),
      );
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
}
