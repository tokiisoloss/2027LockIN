import pg from "pg";
import { mkdirSync } from "node:fs";
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const hosted = Boolean(process.env.VERCEL);
const schema = `
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,email TEXT UNIQUE,password TEXT,squad TEXT,profile TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires BIGINT);
CREATE TABLE IF NOT EXISTS posts(id SERIAL PRIMARY KEY,squad TEXT,uid INTEGER,topic TEXT,text TEXT,time BIGINT,photo BYTEA,reply INTEGER);
CREATE INDEX IF NOT EXISTS squad_posts ON posts(squad,id);
`;
let pool, ready, sqlite;
export class DatabaseUnavailable extends Error {
  constructor(error) {
    const code = error.code;
    let message =
      "Vercel could not connect to Supabase. Check that the project is active and the connection uses the Supabase transaction pooler.";
    if (code === "28P01" || code === "28000" || code === "XX000")
      message =
        "Supabase rejected the database connection. Check the pooler username and database password in Vercel.";
    if (code === "42501")
      message =
        "The database role cannot initialize the app schema. Use the database owner’s Supabase pooler connection.";
    if (/CERT|SELF_SIGNED|VERIFY_LEAF/.test(code || ""))
      message = process.env.DATABASE_CA_CERT
        ? "Vercel could not verify the database certificate. Check that DATABASE_CA_CERT came from your Supabase project and that the connection uses its exact pooler hostname."
        : "Vercel could not verify the database certificate. Add the certificate from Supabase Database Settings as DATABASE_CA_CERT in Vercel Production, then redeploy.";
    if (code === "ERR_INVALID_URL")
      message =
        "The database URL in Vercel is invalid. Copy the Supabase transaction pooler URI and URL-encode its password.";
    super(message, { cause: error });
  }
}
async function init() {
  if (connectionString) {
    const url = new URL(connectionString);
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    if (!local) url.searchParams.set("sslmode", "verify-full");
    const ca = process.env.DATABASE_CA_CERT?.trim().replaceAll("\\n", "\n");
    if (ca) {
      // node-postgres replaces explicit TLS options if the URL contains SSL options.
      for (const key of [
        "ssl",
        "sslmode",
        "sslcert",
        "sslkey",
        "sslrootcert",
      ]) {
        url.searchParams.delete(key);
      }
    }
    pool ??= new pg.Pool({
      connectionString: url.href,
      ssl: ca ? { ca, rejectUnauthorized: true } : undefined,
      max: 2,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 12000,
    });
    // Keep credentials and media outside the schemas exposed by Supabase's REST API.
    await pool
      .query(
        `BEGIN;
 SELECT pg_advisory_xact_lock(492027);
 CREATE SCHEMA IF NOT EXISTS lockin;
 REVOKE ALL ON SCHEMA lockin FROM PUBLIC;
 SET LOCAL search_path TO lockin;
 ${schema}
 COMMIT;`,
      )
      .catch(async (error) => {
        await pool.end();
        pool = null;
        throw error;
      });
  } else {
    if (hosted) throw Error("Connect Supabase to this Vercel project");
    const { DatabaseSync } = await import("node:sqlite");
    const dir = process.env.DATA_DIR || "data";
    mkdirSync(dir, { recursive: true });
    sqlite = new DatabaseSync(dir + "/lock.db");
    sqlite.exec(
      "PRAGMA journal_mode=WAL;" + schema.replaceAll("SERIAL", "INTEGER"),
    );
  }
}
let localQueue = Promise.resolve();
export async function database(write, fn) {
  await (ready ??= init().catch((error) => {
    ready = null;
    throw new DatabaseUnavailable(error);
  }));
  if (sqlite) {
    const run = localQueue.then(async () => {
      const query = async (sql, ...args) => sqlite.prepare(sql).all(...args);
      sqlite.exec("BEGIN");
      try {
        const result = await fn(query);
        sqlite.exec("COMMIT");
        return result;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    });
    localQueue = run.catch(() => {});
    return run;
  }
  const client = await pool.connect().catch((error) => {
    throw new DatabaseUnavailable(error);
  });
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL search_path TO lockin");
    // Serialize the four friends' writes, including the final invite slot and profile edits.
    if (write) await client.query("SELECT pg_advisory_xact_lock(492028)");
    const query = async (sql, ...args) => {
      let index = 0;
      const result = await client.query(
        sql.replaceAll("?", () => "$" + ++index),
        args,
      );
      return result.rows;
    };
    const result = await fn(query);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
