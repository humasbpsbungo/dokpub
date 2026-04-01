import { neon } from "@neondatabase/serverless";

let _sql: any = null;

export function getDb() {
  if (_sql) return _sql;

  // Prefer Netlify.env for production, fallback to process.env for local dev
  let databaseUrl: string | undefined;
  
  try {
    databaseUrl = Netlify.env.get("DATABASE_URL");
  } catch (e) {
    // Netlify.env might not be available in some local environments
  }
  
  if (!databaseUrl) {
    databaseUrl = process.env.DATABASE_URL;
  }

  if (!databaseUrl) {
    console.error("DATABASE_URL environment variable is not set");
    throw new Error("DATABASE_URL environment variable is not set");
  }

  _sql = neon(databaseUrl);
  return _sql;
}

export async function initDb() {
  const sql = getDb();
  
  console.log("Initializing database schema...");
  
  try {
    // Posts table
    await sql`
      CREATE TABLE IF NOT EXISTS posts (
        id SERIAL PRIMARY KEY,
        url TEXT NOT NULL,
        post_date DATE,
        topic TEXT,
        channel VARCHAR(50) NOT NULL,
        image_url TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;

    // Users table
    await sql`
      CREATE TABLE IF NOT EXISTS users (
        id SERIAL PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        token TEXT UNIQUE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;

    // Create default user if none exists
    const users = await sql`SELECT * FROM users LIMIT 1`;
    if (users.length === 0) {
      console.log("Creating default 'admin' user...");
      // Default admin:admin (User should change this or set in env)
      const defaultPassword = Netlify.env.get("ADMIN_PASSWORD") || process.env.ADMIN_PASSWORD || "admin";
      await sql`
        INSERT INTO users (username, password) 
        VALUES ('admin', ${defaultPassword})
      `;
    }
    console.log("Database initialized successfully.");
  } catch (error) {
    console.error("Database initialization error:", error);
    throw error;
  }
}

export async function verifyToken(req: Request) {
  const authHeader = req.headers.get("Authorization");
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return null;
  }

  const token = authHeader.split(" ")[1];
  const sql = getDb();

  try {
    const users = await sql`
      SELECT id, username FROM users 
      WHERE token = ${token}
    `;

    if (users.length === 0) {
      return null;
    }

    return users[0];
  } catch (error) {
    console.error("Token verification error:", error);
    return null;
  }
}
