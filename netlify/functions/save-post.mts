import type { Context, Config } from "@netlify/functions";
import { getDb, verifyToken } from "./lib/db.mts";
import { uploadScreenshot } from "./lib/imagekit.mts";

export default async (req: Request, context: Context) => {
  const start = Date.now();
  console.log(`[save-post] Starting request at ${new Date().toISOString()}`);

  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
      },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
    });
  }

  try {
    // 1. Auth Check (First DB hit)
    console.log("[save-post] Verifying token...");
    const authStart = Date.now();
    const user = await verifyToken(req);
    console.log(`[save-post] Auth took ${Date.now() - authStart}ms`);

    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { 
        status: 401,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } 
      });
    }

    // 2. Parse Body
    console.log("[save-post] Parsing body...");
    const parseStart = Date.now();
    const body = await req.json();
    console.log(`[save-post] Body parsing took ${Date.now() - parseStart}ms (Body size: ${JSON.stringify(body).length} chars)`);

    let { url, post_date, topic, channel, screenshot } = body;
    
    // Remove icons/emojis from topic
    if (topic) {
      topic = topic.replace(/[\u{1F300}-\u{1F9FF}]|[\u{2700}-\u{27BF}]|[\u{2600}-\u{26FF}]|[\u{1FA00}-\u{1FAFF}]/gu, '').replace(/[\uFE00-\uFE0F\u200D]/g, '').replace(/\s+/g, ' ').trim();
    }

    if (!url || !channel) {
      return new Response(JSON.stringify({ error: "url and channel are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    // 2.5 Duplicate Check (Before expensive image upload!)
    console.log("[save-post] Checking for duplicates...");
    const checkStart = Date.now();
    const sql = getDb();
    const existing = await sql`SELECT id FROM posts WHERE url = ${url} LIMIT 1`;
    console.log(`[save-post] Duplicate check took ${Date.now() - checkStart}ms`);
    
    if (existing.length > 0) {
      return new Response(JSON.stringify({ error: "This URL has already been documented." }), {
        status: 409, // Conflict
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    // 3. ImageKit Upload
    let image_url = null;
    if (screenshot) {
      console.log(`[save-post] Uploading screenshot to ImageKit...`);
      const uploadStart = Date.now();
      const sanitizedChannel = channel.replace(/[^a-zA-Z0-9]/g, "_");
      try {
        image_url = await uploadScreenshot(screenshot, sanitizedChannel);
        console.log(`[save-post] ImageKit upload took ${Date.now() - uploadStart}ms. URL: ${image_url}`);
      } catch (uploadError: any) {
        console.error("[save-post] ImageKit upload failed:", uploadError);
        throw new Error(`Screenshot upload failed: ${uploadError.message}`);
      }
    }

    // 4. Database Insert
    console.log("[save-post] Inserting into DB...");
    const dbStart = Date.now();
    const result = await sql`
      INSERT INTO posts (url, post_date, topic, channel, image_url)
      VALUES (${url}, ${post_date || null}, ${topic || null}, ${channel}, ${image_url})
      RETURNING id, url, post_date, topic, channel, image_url, created_at
    `;
    console.log(`[save-post] DB insert took ${Date.now() - dbStart}ms`);

    const totalTime = Date.now() - start;
    console.log(`[save-post] Success! Total time: ${totalTime}ms`);

    return new Response(
      JSON.stringify({ success: true, data: result[0] }),
      {
        status: 201,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      }
    );
  } catch (error: any) {
    console.error("[save-post] Fatal error:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Internal server error" }),
      {
        status: 500,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      }
    );
  }
};

export const config: Config = {
  path: "/api/posts",
};
