import pg from "pg";
import { mkdirSync } from "node:fs";
const connectionString = process.env.POSTGRES_URL || process.env.DATABASE_URL;
const hosted = Boolean(process.env.VERCEL);
const schema = `
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,email TEXT UNIQUE,password TEXT,squad TEXT,profile TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires BIGINT);
CREATE TABLE IF NOT EXISTS posts(id SERIAL PRIMARY KEY,squad TEXT,uid INTEGER,topic TEXT,text TEXT,time BIGINT,photo BYTEA,reply INTEGER);
CREATE INDEX IF NOT EXISTS squad_posts ON posts(squad,id);
`;
let pool, ready, sqlite;
async function init() {
  if (connectionString) {
    const url = new URL(connectionString);
    const local = ["localhost", "127.0.0.1"].includes(url.hostname);
    if (!local) url.searchParams.set("sslmode", "verify-full");
    pool ??= new pg.Pool({
      connectionString: url.href,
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
    throw error;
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
  const client = await pool.connect();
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
