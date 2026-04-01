import { getDb, initDb } from "./lib/db.mts";

export default async (req: Request) => {
  // CORS 
  if (req.method === "OPTIONS") {
    return new Response(null, {
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), { status: 405 });
  }

  try {
    const { username, password } = await req.json();
    
    // Auto-init tables on login if they don't exist
    await initDb();
    
    const sql = getDb();

    // Find user with password check
    const users = await sql`
      SELECT id, username, token FROM users 
      WHERE username = ${username} AND password = ${password}
    `;

    if (users.length === 0) {
      return new Response(JSON.stringify({ success: false, error: "Invalid credentials" }), {
        status: 401,
        headers: {
          "Content-Type": "application/json",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    const user = users[0];
    
    // Generate new token on every login for simplicity/security
    const newToken = crypto.randomUUID();
    await sql`UPDATE users SET token = ${newToken} WHERE id = ${user.id}`;

    return new Response(JSON.stringify({ 
      success: true, 
      user: { username: user.username },
      token: newToken
    }), {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });

  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: {
        "Content-Type": "application/json",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }
};

export const config = {
  path: "/api/login",
};
