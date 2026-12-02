import "dotenv/config";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const BUCKET = process.env.S3_BUCKET_NAME;
const REGION = process.env.AWS_REGION ?? "us-east-1";
const PREFIX = (process.env.S3_KEY_PREFIX ?? "").replace(/\/+$/, "");

async function main() {
  if (!BUCKET) {
    console.error("S3_BUCKET_NAME is required");
    process.exit(1);
  }
  const useSsl =
    process.env.DATABASE_SSL === "true" ||
    Boolean(process.env.DATABASE_URL?.includes("sslmode=require"));
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
  });
  const adapter = new PrismaPg(pool);
  const prisma = new PrismaClient({ adapter });

  try {
    const filePath = join(process.cwd(), "public", "images", "payment-qr.jpeg");
    const buffer = await readFile(filePath);

    const s3Client = new S3Client({
      region: REGION,
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY ?? "",
      },
    });

    const key = PREFIX ? `${PREFIX}/settings/payment-qr.jpeg` : "settings/payment-qr.jpeg";

    console.log(`Uploading QR image to S3: s3://${BUCKET}/${key}...`);
    await s3Client.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: key,
        Body: buffer,
        ContentType: "image/jpeg",
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );

    const baseUrl = process.env.S3_PUBLIC_BASE_URL ?? process.env.NEXT_PUBLIC_S3_PUBLIC_BASE_URL;
    const publicUrl = baseUrl
      ? `${baseUrl.replace(/\/+$/, "")}/${key}`
      : `/api/uploads/file?key=${encodeURIComponent(key)}`;

    console.log(`Uploaded successfully! Public URL: ${publicUrl}`);

    console.log("Updating payment_qr_url in database Setting table...");
    await prisma.setting.upsert({
      where: { key: "payment_qr_url" },
      update: { value: publicUrl },
      create: { key: "payment_qr_url", value: publicUrl },
    });

    console.log("Done! payment_qr_url configured successfully.");
  } catch (err) {
    console.error("Error uploading QR to S3:", err);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main();
