import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { run } from "../../../../db";
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ key: string }> },
) {
  const { key } = await params;
  if ((!process.env.LOCAL_MEDIA_DIR && process.env.DB_MEDIA !== "true") || !/^[a-f0-9]{64}\.webp$/.test(key))
    return new Response(null, { status: 404 });
  try {
    const image = process.env.LOCAL_MEDIA_DIR
      ? await readFile(join(process.env.LOCAL_MEDIA_DIR, key))
      : (await run(sql`select body from media_objects where key=${key}`))[0]?.body;
    if (!Buffer.isBuffer(image)) return new Response(null, { status: 404 });
    return new Response(new Uint8Array(image), {
      headers: {
        "Content-Type": "image/webp",
        "Cache-Control": "public, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
