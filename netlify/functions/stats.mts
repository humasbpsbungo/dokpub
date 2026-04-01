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

    // Run queries in parallel for better performance
    const [totalPostsRes, channelCounts, recentPosts, thisMonthRes] = await Promise.all([
      sql`SELECT COUNT(*) as count FROM posts`,
      sql`
        SELECT channel, COUNT(*) as count 
        FROM posts 
        GROUP BY channel 
        ORDER BY count DESC
      `,
      sql`
        SELECT * FROM posts 
        ORDER BY created_at DESC 
        LIMIT 5
      `,
      sql`
        SELECT COUNT(*) as count FROM posts 
        WHERE created_at >= date_trunc('month', CURRENT_DATE)
      `
    ]);

    return new Response(
      JSON.stringify({
        success: true,
        data: {
          totalPosts: parseInt(totalPostsRes[0].count),
          thisMonth: parseInt(thisMonthRes[0].count),
          channelCounts,
          recentPosts,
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
    console.error("Error fetching stats:", error);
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
  path: "/api/stats",
};
