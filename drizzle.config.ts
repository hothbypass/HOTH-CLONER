import { defineConfig } from "drizzle-kit";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required to run drizzle commands");
}

export default defineConfig({
  schema: "./drizzle/schema.ts",
  out: "./drizzle/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: connectionString,
  },
  // Supabase uses a connection pooler on port 6543 for transactions.
  // Set ssl: true so drizzle-kit works with both direct and pooler URLs.
  verbose: true,
  strict: true,
});
