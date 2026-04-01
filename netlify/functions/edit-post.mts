import type { Context, Config } from "@netlify/functions";
import { getDb, verifyToken } from "./lib/db.mts";
import { uploadScreenshot } from "./lib/imagekit.mts";

export default async (req: Request, context: Context) => {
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
    const user = await verifyToken(req);
    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { 
        status: 401,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } 
      });
    }

    const body = await req.json();
    let { id, post_date, topic, channel, screenshot } = body;
    
    // Remove icons/emojis from topic
    if (topic) {
      topic = topic.replace(/[\u{1F300}-\u{1F9FF}]|[\u{2700}-\u{27BF}]|[\u{2600}-\u{26FF}]|[\u{1FA00}-\u{1FAFF}]/gu, '').replace(/[\uFE00-\uFE0F\u200D]/g, '').replace(/\s+/g, ' ').trim();
    }

    if (!id || !channel) {
      return new Response(JSON.stringify({ error: "id and channel are required" }), {
        status: 400,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    const sql = getDb();

    let image_url = null;
    if (screenshot) {
      const sanitizedChannel = channel.replace(/[^a-zA-Z0-9]/g, "_");
      try {
        image_url = await uploadScreenshot(screenshot, sanitizedChannel);
      } catch (uploadError: any) {
        throw new Error(`Screenshot upload failed: ${uploadError.message}`);
      }
    }

    let result;
    if (image_url) {
      result = await sql`
        UPDATE posts 
        SET post_date = ${post_date || null}, 
            topic = ${topic || null}, 
            channel = ${channel}, 
            image_url = ${image_url}
        WHERE id = ${id}
        RETURNING *
      `;
    } else {
      result = await sql`
        UPDATE posts 
        SET post_date = ${post_date || null}, 
            topic = ${topic || null}, 
            channel = ${channel}
        WHERE id = ${id}
        RETURNING *
      `;
    }

    if (result.length === 0) {
      return new Response(JSON.stringify({ error: "Post not found" }), {
        status: 404,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      });
    }

    return new Response(
      JSON.stringify({ success: true, data: result[0] }),
      {
        status: 200,
        headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" },
      }
    );
  } catch (error: any) {
    console.error("Edit error:", error);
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
  path: "/api/edit",
};
