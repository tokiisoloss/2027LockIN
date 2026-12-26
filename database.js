import pg from "pg";
import { mkdirSync } from "node:fs";
const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
const hosted = Boolean(process.env.VERCEL);
const schema = `
CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY,email TEXT UNIQUE,password TEXT,squad TEXT,profile TEXT,last_seen BIGINT DEFAULT 0,photo BYTEA);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires BIGINT,chat_unlock INTEGER DEFAULT 0,chat_view INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS posts(id SERIAL PRIMARY KEY,squad TEXT,uid INTEGER,topic TEXT,text TEXT,time BIGINT,photo BYTEA,reply INTEGER);
CREATE INDEX IF NOT EXISTS squad_posts ON posts(squad,id);
CREATE TABLE IF NOT EXISTS push_subscriptions(id SERIAL PRIMARY KEY,uid INTEGER,endpoint TEXT UNIQUE,p256dh TEXT,auth TEXT,created BIGINT);
CREATE INDEX IF NOT EXISTS push_subscriptions_uid ON push_subscriptions(uid);
CREATE TABLE IF NOT EXISTS password_resets(token TEXT PRIMARY KEY,uid INTEGER,expires BIGINT);
CREATE TABLE IF NOT EXISTS chats(id SERIAL PRIMARY KEY,squad TEXT,name TEXT,created BIGINT,created_by INTEGER);
CREATE TABLE IF NOT EXISTS chat_members(chat INTEGER,uid INTEGER,PRIMARY KEY(chat,uid));
CREATE TABLE IF NOT EXISTS chat_messages(id SERIAL PRIMARY KEY,chat INTEGER,uid INTEGER,text TEXT,time BIGINT,photo BYTEA);
CREATE INDEX IF NOT EXISTS chat_messages_chat ON chat_messages(chat,id);
CREATE TABLE IF NOT EXISTS typing(chat INTEGER,uid INTEGER,until BIGINT,PRIMARY KEY(chat,uid));
CREATE TABLE IF NOT EXISTS friendships(a INTEGER,b INTEGER,status TEXT,requested_by INTEGER,created BIGINT,PRIMARY KEY(a,b));
CREATE TABLE IF NOT EXISTS typing_alerts(uid INTEGER,chat INTEGER,time BIGINT,PRIMARY KEY(uid,chat));
CREATE TABLE IF NOT EXISTS chat_reads(uid INTEGER,chat INTEGER,last_id INTEGER,PRIMARY KEY(uid,chat));
CREATE TABLE IF NOT EXISTS journal_entries(
  id SERIAL PRIMARY KEY,
  uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK (visibility IN ('private', 'shared')),
  created BIGINT NOT NULL,
  updated BIGINT NOT NULL,
  memo BYTEA,
  memo_type TEXT
);
CREATE INDEX IF NOT EXISTS journal_entries_owner ON journal_entries(uid,id);
CREATE INDEX IF NOT EXISTS journal_entries_shared ON journal_entries(id) WHERE visibility='shared';
CREATE INDEX IF NOT EXISTS journal_entries_created ON journal_entries(created,id);
CREATE TABLE IF NOT EXISTS journal_memo_chunks(
  uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  upload TEXT NOT NULL,
  part INTEGER NOT NULL,
  content BYTEA NOT NULL,
  created BIGINT NOT NULL,
  PRIMARY KEY(uid,upload,part)
);
CREATE INDEX IF NOT EXISTS journal_memo_chunks_created ON journal_memo_chunks(created);
CREATE TABLE IF NOT EXISTS body_measurements(
  uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  measured_on TEXT NOT NULL,
  weight DOUBLE PRECISION NOT NULL,
  body_fat DOUBLE PRECISION,
  waist DOUBLE PRECISION,
  PRIMARY KEY(uid,measured_on)
);
CREATE TABLE IF NOT EXISTS finance_months(
  uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  month TEXT NOT NULL,
  currency TEXT NOT NULL,
  budget BIGINT,
  savings BIGINT,
  PRIMARY KEY(uid,month,currency)
);
CREATE TABLE IF NOT EXISTS finance_entries(
  id SERIAL PRIMARY KEY,
  uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entered_on TEXT NOT NULL,
  currency TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('income','expense')),
  amount BIGINT NOT NULL,
  category TEXT NOT NULL,
  description TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS finance_entries_owner ON finance_entries(uid,currency,entered_on,id);
`;
export const community = "lockin";
const squadCount = `SELECT count(*) AS count FROM (
  SELECT squad FROM users UNION SELECT squad FROM posts UNION SELECT squad FROM chats
) AS squads`;
function verifySingleSquad(row) {
  if (Number(row.count) > 1) {
    const error = new Error("This release requires one squad");
    error.code = "MULTIPLE_SQUADS";
    throw error;
  }
}
const columns = [
  ["sessions", "chat_unlock", "INTEGER DEFAULT 0"],
  ["sessions", "chat_view", "INTEGER DEFAULT 0"],
  ["users", "last_seen", "BIGINT DEFAULT 0"],
  ["users", "photo", "BYTEA"],
  ["journal_entries", "memo", "BYTEA"],
  ["journal_entries", "memo_type", "TEXT"],
];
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
    if (code === "MULTIPLE_SQUADS")
      message =
        "This release supports one squad. Existing squads have been kept separate.";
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
    if (!pool) {
      pool = new pg.Pool({
        connectionString: url.href,
        ssl: ca ? { ca, rejectUnauthorized: true } : undefined,
        max: 2,
        idleTimeoutMillis: 5000,
        connectionTimeoutMillis: 12000,
      });
      pool.on("error", () => console.error("Idle database connection closed"));
    }
    // Keep credentials and media outside the schemas exposed by Supabase's REST API.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(492027)");
      await client.query("CREATE SCHEMA IF NOT EXISTS lockin");
      await client.query("REVOKE ALL ON SCHEMA lockin FROM PUBLIC");
      await client.query("SET LOCAL search_path TO lockin");
      await client.query(schema);
      verifySingleSquad((await client.query(squadCount)).rows[0]);
      for (const [table, column, type] of columns) {
        await client.query(
          `ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${type}`,
        );
      }
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  } else {
    if (hosted) throw Error("Connect Supabase to this Vercel project");
    const { DatabaseSync } = await import("node:sqlite");
    const dir = process.env.DATA_DIR || "data";
    mkdirSync(dir, { recursive: true });
    const db = new DatabaseSync(dir + "/lock.db");
    try {
      db.exec("PRAGMA journal_mode=WAL; BEGIN");
      db.exec(schema.replaceAll("SERIAL", "INTEGER"));
      verifySingleSquad(db.prepare(squadCount).get());
      for (const [table, column, type] of columns) {
        const existing = db.prepare(`PRAGMA table_info(${table})`).all();
        if (!existing.some((item) => item.name === column))
          db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
      }
      db.exec("COMMIT");
      sqlite = db;
    } catch (error) {
      db.close();
      throw error;
    }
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
    // Serialize community writes, including friend requests and profile edits.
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
