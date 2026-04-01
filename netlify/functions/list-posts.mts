import type { Context, Config } from "@netlify/functions";
import { getDb, verifyToken } from "./lib/db.mts";

export default async (req: Request, context: Context) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type, Authorization",
        "Access-Control-Allow-Methods": "GET, OPTIONS",
      },
    });
  }

  // Auth check
  const userToken = await verifyToken(req);
  if (!userToken) {
    return new Response(JSON.stringify({ error: "Unauthorized" }), { 
      status: 401,
      headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } 
    });
  }

  try {
    const sql = getDb();

    const url = new URL(req.url);
    const channel = url.searchParams.get("channel");
    const search = url.searchParams.get("search");
    const page = parseInt(url.searchParams.get("page") || "1");
    const limit = parseInt(url.searchParams.get("limit") || "20");
    const offset = (page - 1) * limit;

    const month = url.searchParams.get("month") || null;
    const channelParam = channel || null;
    const searchParam = search ? `%${search}%` : null;

    const posts = await sql`
      SELECT * FROM posts 
      WHERE (${channelParam}::text IS NULL OR channel = ${channelParam})
        AND (${searchParam}::text IS NULL OR topic ILIKE ${searchParam} OR url ILIKE ${searchParam})
        AND (${month}::text IS NULL OR TO_CHAR(COALESCE(post_date, created_at), 'YYYY-MM') = ${month})
      ORDER BY created_at DESC 
      LIMIT ${limit} OFFSET ${offset}
    `;

    const total = await sql`
      SELECT COUNT(*) as count FROM posts 
      WHERE (${channelParam}::text IS NULL OR channel = ${channelParam})
        AND (${searchParam}::text IS NULL OR topic ILIKE ${searchParam} OR url ILIKE ${searchParam})
        AND (${month}::text IS NULL OR TO_CHAR(COALESCE(post_date, created_at), 'YYYY-MM') = ${month})
    `;

    return new Response(
      JSON.stringify({
        success: true,
        data: posts,
        pagination: {
          page,
          limit,
          total: parseInt(total[0].count),
          totalPages: Math.ceil(parseInt(total[0].count) / limit),
        },
      }),
      {
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  } catch (error: any) {
    console.error("Error listing posts:", error);
    return new Response(
      JSON.stringify({ error: error.message || "Internal server error" }),
      {
        status: 500,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      }
    );
  }
};

export const config: Config = {
  path: "/api/list",
};
