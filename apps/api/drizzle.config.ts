import { defineConfig } from 'drizzle-kit'

// `pnpm db:generate` only compares the schema with the migrations already written; it does not
// connect to a database. The address matters for commands that do (drizzle-kit studio).
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema/index.ts',
  out: './drizzle',
  casing: 'snake_case',
  dbCredentials: {
    url: process.env.DATABASE_URL || 'postgres://baseline@127.0.0.1:5433/baseline'
  }
})
