import express from "express";
import { rateLimit } from "express-rate-limit";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import sharp from "sharp";
import { check, clean, profile, day, change, topics } from "./model.js";
import { database, DatabaseUnavailable } from "./database.js";
const app = express();
export default app;
const token = () => randomBytes(24).toString("hex");
const setup = process.env.SQUAD_SETUP_CODE;
const hosted = Boolean(process.env.VERCEL);
if (hosted) app.set("trust proxy", 1);
app.use("/api/auth", rateLimit({ windowMs: 60000, limit: 25 }));
app.use(express.json({ limit: "4mb" }));
async function state(query, user) {
  if (!user) return null;
  const rows = await query(
    "SELECT id,profile FROM users WHERE squad=? ORDER BY id",
    user.squad,
  );
  const people = rows.map(({ id, profile }) => {
    const p = JSON.parse(profile);
    const date = day(p.zone);
    if (id !== user.id)
      p.logs = {
        [date]: p.logs[date] || {},
        [day(p.zone, -1)]: p.logs[day(p.zone, -1)] || {},
      };
    return { id, ...p, date };
  });
  const posts = await query(
    "SELECT id,uid,topic,text,time,photo IS NOT NULL AS image,reply FROM posts WHERE squad=? ORDER BY id DESC LIMIT 400",
    user.squad,
  );
  for (const post of posts) post.time = Number(post.time);
  return { me: user.id, people, posts, invite: user.squad };
}
function route(handler) {
  return async (req, res) => {
    res.set("Cache-Control", "private, no-store");
    if (hosted) {
      const missing = [];
      if (!process.env.POSTGRES_URL && !process.env.DATABASE_URL)
        missing.push(
          "Connect Supabase under Vercel Storage to provide POSTGRES_URL or DATABASE_URL.",
        );
      if (!setup)
        missing.push(
          "Add SQUAD_SETUP_CODE under Settings → Environment Variables.",
        );
      if (missing.length)
        return res.status(503).json({
          error: [
            ...missing,
            "Apply to Production and redeploy the latest version.",
          ].join(" "),
        });
    }
    try {
      const sid =
        req.headers.cookie?.match(/(?:^|; *)sid=([a-f0-9]+)/)?.[1] || "";
      const result = await database(req.method === "POST", async (query) => {
        const [user] = sid
          ? await query(
              "SELECT users.* FROM users JOIN sessions ON uid=users.id WHERE token=? AND expires>?",
              sid,
              Date.now(),
            )
          : [];
        return handler(query, user, req, sid);
      });
      if (result.photoRequest) {
        if (!result.photo) return res.sendStatus(404);
        return res.type("jpeg").send(Buffer.from(result.photo));
      }
      if (result.sid)
        res.cookie("sid", result.sid, {
          maxAge: result.maxAge,
          httpOnly: true,
          sameSite: "lax",
          secure: hosted || process.env.SECURE_COOKIE === "1",
        });
      if (result.logout) res.clearCookie("sid");
      res.json(result.data);
    } catch (e) {
      if (e instanceof DatabaseUnavailable) {
        const code = e.cause?.code;
        console.error("Database initialization or connection failed", {
          code:
            typeof code === "string" && /^[A-Z0-9_]+$/.test(code)
              ? code
              : "UNKNOWN",
        });
        return res.status(503).json({ error: e.message });
      }
      if (e.code || e instanceof TypeError)
        return res.status(400).json({
          error:
            "Could not complete request. Check your entries and database connection.",
        });
      res.status(400).json({ error: e.message });
    }
  };
}
app.get(
  "/api/state",
  route(async (query, u) => ({ data: await state(query, u) })),
);
app.get(
  "/api/photo/:id",
  route(async (query, u, req) => {
    const [row] = await query(
      "SELECT photo FROM posts WHERE id=? AND squad=?",
      req.params.id,
      u?.squad || "",
    );
    return { photoRequest: true, photo: row?.photo };
  }),
);
app.post(
  "/api/auth",
  route(async (query, current, req, oldSid) => {
    const b = req.body;
    if (b.mode === "logout") {
      await query("DELETE FROM sessions WHERE token=?", oldSid);
      return { logout: true, data: null };
    }
    const email = clean(b.email, 200).toLowerCase();
    check(
      /^\S+@\S+\.\S+$/.test(email) &&
        typeof b.password === "string" &&
        b.password.length >= 8 &&
        b.password.length <= 256,
      "Enter a valid email and password of 8–256 characters",
    );
    let [user] = await query("SELECT * FROM users WHERE email=?", email);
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
        const [row] = await query(
          "SELECT count(*) n FROM users WHERE squad=?",
          squad || "",
        );
        check(
          row.n > 0 && row.n < 4,
          "Enter a valid setup or invite code. Squads have four places.",
        );
      }
      const salt = token();
      const p = profile(clean(b.name, 32), clean(b.zone));
      [user] = await query(
        "INSERT INTO users(squad,email,password,profile) VALUES(?,?,?,?) RETURNING *",
        squad,
        email,
        salt + ":" + scryptSync(b.password, salt, 64).toString("hex"),
        JSON.stringify(p),
      );
    }
    const sid = token(),
      maxAge = 30 * 86400000;
    await query(
      "DELETE FROM sessions WHERE token=? OR expires<=?",
      oldSid,
      Date.now(),
    );
    await query(
      "INSERT INTO sessions VALUES(?,?,?)",
      sid,
      user.id,
      Date.now() + maxAge,
    );
    return { sid, maxAge, data: await state(query, user) };
  }),
);
app.post(
  "/api/save",
  route(async (query, u, req) => {
    const b = req.body;
    check(u, "Sign in again");
    if (b.action === "post" || b.action === "nudge") {
      let photo = null;
      if (b.action === "nudge") {
        const [target] = await query(
          "SELECT profile FROM users WHERE squad=? AND id=?",
          u.squad,
          b.id,
        );
        check(target);
        const recent = await query(
          "SELECT id FROM posts WHERE uid=? AND topic='Nudge' AND time>?",
          u.id,
          Date.now() - 60000,
        );
        check(!recent.length, "Wait a minute before nudging again");
        b.topic = "Nudge";
        b.text = "nudged " + JSON.parse(target.profile).name + " to check in";
      } else {
        check(topics.includes(b.topic));
        if (b.photo) {
          photo = await sharp(Buffer.from(b.photo, "base64"), {
            limitInputPixels: 24000000,
          })
            .rotate()
            .resize({ width: 960, withoutEnlargement: true })
            .jpeg({ quality: 70 })
            .toBuffer();
          const [usage] = await query(
            "SELECT sum(length(photo)) bytes FROM posts",
          );
          check(
            Number(usage.bytes) + photo.length < 300000000,
            "Photo storage full",
          );
        }
      }
      if (b.reply)
        check(
          (
            await query(
              "SELECT id FROM posts WHERE squad=? AND id=?",
              u.squad,
              b.reply,
            )
          ).length,
        );
      const text = b.text ? clean(b.text, 1500) : photo ? "" : clean("");
      await query(
        "INSERT INTO posts(squad,uid,topic,text,time,photo,reply) VALUES(?,?,?,?,?,?,?)",
        u.squad,
        u.id,
        b.topic,
        text,
        Date.now(),
        photo,
        b.reply || null,
      );
    } else {
      const p = JSON.parse(u.profile);
      change(p, b);
      await query(
        "UPDATE users SET profile=? WHERE id=?",
        JSON.stringify(p),
        u.id,
      );
    }
    return { data: await state(query, u) };
  }),
);
