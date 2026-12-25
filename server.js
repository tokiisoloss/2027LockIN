import express from "express";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import sharp from "sharp";
import { check, clean, profile, day, change, topics } from "./model.js";
const app = express();
const dir = process.env.DATA_DIR || "data";
mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(dir + "/lock.db");
db.exec(`PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,email TEXT UNIQUE,password TEXT,squad TEXT,profile TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,uid INTEGER,expires INTEGER);
CREATE TABLE IF NOT EXISTS posts(id INTEGER PRIMARY KEY,squad TEXT,uid INTEGER,topic TEXT,text TEXT,time INTEGER,photo BLOB,reply INTEGER);`);
const query = (sql) => db.prepare(sql);
const token = () => randomBytes(24).toString("hex");
const setup = process.env.SQUAD_SETUP_CODE;
if (process.env.RENDER && !setup)
  throw Error("Set SQUAD_SETUP_CODE before deploying");
function state(user) {
  if (!user) return null;
  const people = query("SELECT id,profile FROM users WHERE squad=?")
    .all(user.squad)
    .map(({ id, profile }) => {
      const p = JSON.parse(profile);
      const date = day(p.zone);
      if (id !== user.id)
        p.logs = {
          [date]: p.logs[date] || {},
          [day(p.zone, -1)]: p.logs[day(p.zone, -1)] || {},
        };
      return { id, ...p, date };
    });
  const posts = query(
    "SELECT id,uid,topic,text,time,photo IS NOT NULL AS image,reply FROM posts WHERE squad=? ORDER BY id DESC LIMIT 400",
  ).all(user.squad);
  return { me: user.id, people, posts, invite: user.squad };
}
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  req.sid = req.headers.cookie?.match(/(?:^|; *)sid=([a-f0-9]+)/)?.[1] || "";
  req.user = query(
    "SELECT users.* FROM users JOIN sessions ON uid=users.id WHERE token=? AND expires>?",
  ).get(req.sid, Date.now());
  next();
});
app.get("/api/state", (req, res) => res.json(state(req.user)));
app.get("/api/photo/:id", (req, res) => {
  const photo = query("SELECT photo FROM posts WHERE id=? AND squad=?").get(
    req.params.id,
    req.user?.squad || "",
  )?.photo;
  if (!photo) return res.sendStatus(404);
  res.type("jpeg").send(Buffer.from(photo));
});
app.use("/api/auth", rateLimit({ windowMs: 60000, limit: 25 }));
app.use(express.json({ limit: "4mb" }));
app.post("/api/auth", (req, res) => {
  try {
    const b = req.body;
    if (b.mode === "logout") {
      query("DELETE FROM sessions WHERE token=?").run(req.sid);
      res.clearCookie("sid");
      return res.json(null);
    }
    const email = clean(b.email, 200).toLowerCase();
    check(
      /^\S+@\S+\.\S+$/.test(email) &&
        typeof b.password === "string" &&
        b.password.length >= 8 &&
        b.password.length <= 256,
      "Enter a valid email and password of 8–256 characters",
    );
    let user = query("SELECT * FROM users WHERE email=?").get(email);
    if (b.mode === "login") {
      check(user, "Check email and password");
      const [salt, hash] = user.password.split(":");
      check(
        timingSafeEqual(
          scryptSync(b.password, salt, 64),
          Buffer.from(hash, "hex"),
        ),
        "Check email and password",
      );
    } else {
      check(!user, "Email already registered");
      let squad = b.invite?.trim();
      if (squad === (setup || "")) squad = token().slice(0, 16);
      else {
        const count = query("SELECT count(*) n FROM users WHERE squad=?").get(
          squad || "",
        ).n;
        check(
          count > 0 && count < 4,
          "Enter a valid setup or invite code. Squads have four places.",
        );
      }
      const salt = token();
      const p = profile(clean(b.name, 32), clean(b.zone));
      query(
        "INSERT INTO users(squad,email,password,profile) VALUES(?,?,?,?)",
      ).run(
        squad,
        email,
        salt + ":" + scryptSync(b.password, salt, 64).toString("hex"),
        JSON.stringify(p),
      );
      user = query("SELECT * FROM users WHERE email=?").get(email);
    }
    const sid = token(),
      maxAge = 30 * 86400000;
    query("DELETE FROM sessions WHERE token=? OR expires<=?").run(
      req.sid,
      Date.now(),
    );
    query("INSERT INTO sessions VALUES(?,?,?)").run(
      sid,
      user.id,
      Date.now() + maxAge,
    );
    res.cookie("sid", sid, {
      maxAge,
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.SECURE_COOKIE === "1",
    });
    res.json(state(user));
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});
app.post("/api/save", async (req, res) => {
  try {
    const b = req.body,
      u = req.user;
    check(u, "Sign in again");
    if (b.action === "post" || b.action === "nudge") {
      let photo = null;
      if (b.action === "nudge") {
        const target = query(
          "SELECT profile FROM users WHERE squad=? AND id=?",
        ).get(u.squad, b.id);
        check(target);
        check(
          !query(
            "SELECT id FROM posts WHERE uid=? AND topic='Nudge' AND time>?",
          ).get(u.id, Date.now() - 60000),
          "Wait a minute before nudging again",
        );
        b.topic = "Nudge";
        b.text = "nudged " + JSON.parse(target.profile).name + " to check in";
      } else {
        check(topics.includes(b.topic));
        if (b.photo) {
          photo = await sharp(Buffer.from(b.photo, "base64"), {
            limitInputPixels: 24000000,
          })
            .rotate()
            .resize({ width: 1200, withoutEnlargement: true })
            .jpeg()
            .toBuffer();
          check(
            query("SELECT sum(length(photo)) bytes FROM posts").get().bytes <
              700000000,
            "Photo storage full",
          );
        }
      }
      if (b.reply)
        check(
          query("SELECT id FROM posts WHERE squad=? AND id=?").get(
            u.squad,
            b.reply,
          ),
        );
      const text = b.text ? clean(b.text, 1500) : photo ? "" : clean("");
      query(
        "INSERT INTO posts(squad,uid,topic,text,time,photo,reply) VALUES(?,?,?,?,?,?,?)",
      ).run(u.squad, u.id, b.topic, text, Date.now(), photo, b.reply || null);
    } else {
      const p = JSON.parse(u.profile);
      change(p, b);
      query("UPDATE users SET profile=? WHERE id=?").run(
        JSON.stringify(p),
        u.id,
      );
    }
    res.json(state(u));
  } catch (e) {
    res
      .status(400)
      .json({ error: e.code ? "Could not save entry" : e.message });
  }
});
app.use(express.static("dist"));
app.listen(process.env.PORT || 3000, "0.0.0.0");
