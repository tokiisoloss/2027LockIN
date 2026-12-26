import express from "express";
import { rateLimit } from "express-rate-limit";
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import sharp from "sharp";
import {
  check,
  clean,
  profile,
  day,
  change,
  topics,
  score,
  shareFitness,
  shareCalories,
  shift,
} from "./model.js";
import { database, DatabaseUnavailable, community } from "./database.js";
import {
  pushConfigured,
  vapidPublicKey,
  deliverPush,
  isPushEndpoint,
} from "./push.js";
import { waitUntil } from "@vercel/functions";
import { readTracker, writeTracker } from "./tracker-data.js";
const app = express();
export default app;
// Users with a timed test still sending, so a double tap cannot stack bursts.
const bursts = new Map();
// Only explicitly configured accounts can access delegated tools.
const operatorId = Number(process.env.POST_AS_USER_ID);
const delegatedIds = new Set(
  (process.env.DELEGATED_ACCOUNT_IDS || "")
    .split(",")
    .map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0),
);
function canPostAs(user) {
  return user.id === operatorId && delegatedIds.size > 0;
}
function canAccessAccount(user, id) {
  return canPostAs(user) && delegatedIds.has(Number(id));
}
const setupCode = process.env.SQUAD_SETUP_CODE;
const token = () => randomBytes(24).toString("hex");
const hashToken = (value) => createHash("sha256").update(value).digest("hex");
const avatars = ["🔥", "💪", "🏃", "🧠", "🌙", "⭐", "🎯", "🍀"];
const chatAccessPassword = process.env.DAMZ_CHAT_PASSWORD || "";
function passwordMatches(given, expected) {
  const left = hashToken(String(given || ""));
  const right = hashToken(String(expected || ""));
  return timingSafeEqual(Buffer.from(left), Buffer.from(right));
}
function viewingChat(user) {
  return Boolean(
    user &&
    canAccessAccount(user, user.chat_view) &&
    chatAccessPassword &&
    Number(user.chat_unlock),
  );
}
const hosted = Boolean(process.env.VERCEL);
async function sendResetEmail(email, code) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESET_FROM_EMAIL;
  if (!key || !from) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Lock In reset code",
        text:
          "Your Lock In reset code is " + code + ". It expires in 30 minutes.",
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
function pair(a, b) {
  return a < b ? [a, b] : [b, a];
}
async function friendship(query, a, b) {
  const [x, y] = pair(a, b);
  const [row] = await query(
    "SELECT status,requested_by FROM friendships WHERE a=? AND b=?",
    x,
    y,
  );
  return row;
}
async function areFriends(query, a, b) {
  const row = await friendship(query, a, b);
  return row?.status === "accepted";
}
async function pushUser(query, uid, payload) {
  if (!pushConfigured) return [];
  const rows = await query(
    "SELECT endpoint,p256dh,auth FROM push_subscriptions WHERE uid=?",
    uid,
  );
  return rows.length ? [{ rows, payload }] : [];
}
const avatarColors = ["#6ba8ff", "#bb9bff", "#ffad64", "#60bcff"];
function xmlText(value) {
  return String(value).replace(
    /[&<>"']/g,
    (ch) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[ch],
  );
}
function personPayload(_user, payload) {
  return { ...payload, icon: "/icon.png" };
}
async function avatarImage(query, id) {
  const uid = Number(id);
  if (!Number.isInteger(uid) || uid < 1) return null;
  const [row] = await query(
    "SELECT id,profile,photo FROM users WHERE id=?",
    uid,
  );
  if (!row) return null;
  if (row.photo) return Buffer.from(row.photo);
  let name = "LI";
  try {
    name = JSON.parse(row.profile).name || name;
  } catch {}
  const initials = xmlText(
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((word) => word[0] || "")
      .join("")
      .toUpperCase() || "LI",
  );
  const color = avatarColors[(uid - 1) % avatarColors.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192"><rect width="192" height="192" rx="96" fill="#0e1521"/><circle cx="96" cy="96" r="90" fill="${color}" fill-opacity="0.22" stroke="${color}" stroke-opacity="0.45" stroke-width="6"/><text x="96" y="112" text-anchor="middle" font-family="Arial, sans-serif" font-size="72" font-weight="700" fill="${color}">${initials}</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
}
async function readPhoto(b) {
  if (!b.photo) return null;
  return sharp(Buffer.from(b.photo, "base64"), {
    limitInputPixels: 24000000,
  })
    .rotate()
    .resize({ width: 960, withoutEnlargement: true })
    .jpeg({ quality: 70 })
    .toBuffer();
}
async function photoRoom(query, extra) {
  const [posts] = await query(
    "SELECT COALESCE(sum(length(photo)),0) bytes FROM posts",
  );
  const [chats] = await query(
    "SELECT COALESCE(sum(length(photo)),0) bytes FROM chat_messages",
  );
  const [users] = await query(
    "SELECT COALESCE(sum(length(photo)),0) bytes FROM users",
  );
  check(
    Number(posts.bytes) + Number(chats.bytes) + Number(users.bytes) + extra <
      300000000,
    "Photo storage full",
  );
}
if (hosted) app.set("trust proxy", 1);
app.use("/api/auth", rateLimit({ windowMs: 60000, limit: 25 }));
app.use("/api/save", rateLimit({ windowMs: 60000, limit: 180 }));
app.use("/api/journal", rateLimit({ windowMs: 60000, limit: 90 }));
app.use("/api/trackers", rateLimit({ windowMs: 60000, limit: 90 }));
app.use(express.json({ limit: "4mb" }));
async function state(query, user) {
  if (!user) return null;
  await query("UPDATE users SET last_seen=? WHERE id=?", Date.now(), user.id);
  const rows = await query(
    "SELECT id,profile,last_seen,photo IS NOT NULL AS photo FROM users ORDER BY id",
  );
  const rels = await query(
    "SELECT a,b,status,requested_by FROM friendships WHERE a=? OR b=?",
    user.id,
    user.id,
  );
  const relation = new Map();
  for (const row of rels) {
    const other = row.a === user.id ? row.b : row.a;
    relation.set(
      other,
      row.status === "accepted"
        ? "friend"
        : row.requested_by === user.id
          ? "outgoing"
          : "incoming",
    );
  }
  const people = rows.map(({ id, profile, last_seen, photo }) => {
    const p = JSON.parse(profile);
    const date = day(p.zone);
    p.id = id;
    p.photo = Boolean(photo);
    p.active = Number(last_seen) > Date.now() - 90000;
    if (id !== user.id)
      p.logs = {
        [date]: p.logs[date] || {},
        [day(p.zone, -1)]: p.logs[day(p.zone, -1)] || {},
      };
    shareFitness(p, user.id);
    shareCalories(p, user.id);
    p.friend = id === user.id ? "self" : relation.get(id) || "none";
    return { ...p, date };
  });
  const posts = await query(
    "SELECT id,uid,topic,text,time,photo IS NOT NULL AS image,reply FROM posts ORDER BY id DESC LIMIT 400",
  );
  for (const post of posts) post.time = Number(post.time);
  const squadChat = posts.find((post) => post.topic === "Chat");
  const squadTyping = await query(
    "SELECT uid FROM typing WHERE chat=0 AND until>?",
    Date.now(),
  );
  const chatOwner = viewingChat(user) ? Number(user.chat_view) : user.id;
  const reads = await query(
    "SELECT chat,last_id FROM chat_reads WHERE uid=?",
    chatOwner,
  );
  const readMap = new Map(
    reads.map((row) => [Number(row.chat), Number(row.last_id)]),
  );
  const privateChats = await query(
    "SELECT c.id,c.name,c.created FROM chats c JOIN chat_members m ON m.chat=c.id WHERE m.uid=? ORDER BY c.id DESC",
    chatOwner,
  );
  const [squadUnread] = await query(
    "SELECT count(*) AS n FROM posts WHERE topic='Chat' AND id>? AND uid<>?",
    readMap.get(0) || 0,
    chatOwner,
  );
  const loadedChat = posts.filter((post) => post.topic === "Chat");
  const [oldestChat] = await query(
    "SELECT id FROM posts WHERE topic='Chat' ORDER BY id ASC LIMIT 1",
  );
  const chats = [
    {
      id: "squad",
      name: "Everyone",
      members: people.map((p) => p.id),
      preview: squadChat
        ? squadChat.text || (squadChat.image ? "Photo" : "Everyone")
        : "Everyone",
      time: squadChat ? squadChat.time : 0,
      typing: squadTyping
        .map((row) => row.uid)
        .filter((id) => id !== chatOwner),
      unread: Number(squadUnread?.n || 0),
      hasOlder: Boolean(
        oldestChat &&
        loadedChat.length &&
        Number(oldestChat.id) < Number(loadedChat.at(-1).id),
      ),
    },
  ];
  for (const chat of privateChats) {
    const members = await query(
      "SELECT uid FROM chat_members WHERE chat=? ORDER BY uid",
      chat.id,
    );
    const [last] = await query(
      "SELECT uid,text,time,photo IS NOT NULL AS image FROM chat_messages WHERE chat=? ORDER BY id DESC LIMIT 1",
      chat.id,
    );
    const typing = await query(
      "SELECT uid FROM typing WHERE chat=? AND until>?",
      chat.id,
      Date.now(),
    );
    const [unread] = await query(
      "SELECT count(*) AS n FROM chat_messages WHERE chat=? AND id>? AND uid<>?",
      chat.id,
      readMap.get(Number(chat.id)) || 0,
      chatOwner,
    );
    const [total] = await query(
      "SELECT count(*) AS n FROM chat_messages WHERE chat=?",
      chat.id,
    );
    const others = members
      .map((row) => row.uid)
      .filter((id) => id !== chatOwner)
      .map((id) => people.find((p) => p.id === id)?.name.split(" ")[0])
      .filter(Boolean);
    chats.push({
      id: chat.id,
      name: chat.name || others.join(", ") || "Chat",
      members: members.map((row) => row.uid),
      preview: last
        ? last.text || (last.image ? "Photo" : "New message")
        : "No messages yet",
      time: last ? Number(last.time) : Number(chat.created),
      typing: typing.map((row) => row.uid).filter((id) => id !== chatOwner),
      unread: Number(unread?.n || 0),
      hasOlder: Number(total?.n || 0) > 200,
      group: members.length > 2 || Boolean(chat.name),
    });
  }
  chats.sort((a, b) => b.time - a.time);
  const chatMessages = {};
  for (const chat of privateChats) {
    const rows = await query(
      "SELECT id,uid,text,time,photo IS NOT NULL AS image FROM chat_messages WHERE chat=? ORDER BY id DESC LIMIT 200",
      chat.id,
    );
    chatMessages[chat.id] = rows
      .map((row) => ({ ...row, time: Number(row.time) }))
      .reverse();
  }
  return {
    me: user.id,
    people,
    posts,
    chats,
    chatMessages,
    friends: people.filter((p) => p.friend === "friend").map((p) => p.id),
    push: pushConfigured ? { key: vapidPublicKey } : null,
    postAs: canPostAs(user),
    delegatedIds: canPostAs(user) ? [...delegatedIds] : [],
    chatUnlocked: Boolean(
      chatAccessPassword && canPostAs(user) && Number(user.chat_unlock),
    ),
    viewAs: chatOwner !== user.id ? chatOwner : null,
    avatars,
  };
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
      const result = await database(
        req.method === "POST" || Boolean(sid),
        async (query) => {
          const [user] = sid
            ? await query(
                "SELECT users.*, sessions.chat_unlock, sessions.chat_view FROM users JOIN sessions ON uid=users.id WHERE token=? AND expires>?",
                sid,
                Date.now(),
              )
            : [];
          return handler(query, user, req, sid);
        },
      );
      if (result.photoRequest) {
        if (!result.photo) return res.sendStatus(404);
        return res.type("jpeg").send(Buffer.from(result.photo));
      }
      if (result.memoRequest) {
        if (!result.size) return res.sendStatus(404);
        res.set("Accept-Ranges", "bytes");
        res.set("X-Content-Type-Options", "nosniff");
        if (!result.memo) {
          res.set("Content-Range", "bytes */" + result.size);
          return res.sendStatus(416);
        }
        res.type(result.mime);
        if (result.partial) {
          res.set(
            "Content-Range",
            `bytes ${result.start}-${result.end}/${result.size}`,
          );
          res.status(206);
        }
        return res.send(Buffer.from(result.memo));
      }
      if (result.sid)
        res.cookie("sid", result.sid, {
          maxAge: result.maxAge,
          httpOnly: true,
          sameSite: "lax",
          secure: hosted || process.env.SECURE_COOKIE === "1",
        });
      if (result.logout) res.clearCookie("sid");
      // Push goes out after the write commits so a slow or dead endpoint can
      // never delay or roll back the squad's own request.
      if (result.push?.length) {
        let outcome = { sent: 0, failed: 0, dead: [] };
        try {
          outcome = await deliverPush(result.push);
        } catch {
          console.error("Push delivery failed");
        }
        if (outcome.dead.length) {
          try {
            await database(true, async (query) => {
              for (const endpoint of outcome.dead)
                await query(
                  "DELETE FROM push_subscriptions WHERE endpoint=?",
                  endpoint,
                );
            });
          } catch {
            console.error("Could not remove expired push subscriptions");
          }
        }
        if (result.pushResult)
          result.data = {
            ...result.data,
            pushResult: { sent: outcome.sent, failed: outcome.failed },
          };
      }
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
  "/api/trackers",
  route(async (query, user, req) => {
    check(
      user && !viewingChat(user),
      "Sign in to your own account to view this tracker",
    );
    return { data: await readTracker(query, user, req.query) };
  }),
);
app.post(
  "/api/trackers",
  route(async (query, user, req) => {
    check(
      user && !viewingChat(user),
      "Sign in to your own account to update this tracker",
    );
    check(req.is("application/json"), "Use JSON");
    await writeTracker(query, user, req.body);
    return { data: { saved: true } };
  }),
);
function journalDayStart(date, zone) {
  // Find the first instant of the local date, including daylight-saving changes.
  const guess = Date.parse(date);
  const format = new Intl.DateTimeFormat("sv-SE", {
    timeZone: zone,
    dateStyle: "short",
  });
  let low = guess - 86400000;
  let high = guess + 86400000;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (format.format(mid) < date) low = mid + 1;
    else high = mid;
  }
  return low;
}

const memoTypes = {
  "audio/webm": (bytes) =>
    bytes.subarray(0, 4).equals(Buffer.from("1a45dfa3", "hex")),
  "audio/ogg": (bytes) => bytes.toString("ascii", 0, 4) === "OggS",
  "audio/mp4": (bytes) => bytes.toString("ascii", 4, 8) === "ftyp",
};
const memoChunkSize = 1024 * 1024;
const memoParts = 24;
const memoTotalLimit = 100000000;
const memoUploadPattern = /^[a-f0-9-]{36}$/i;

async function storeMemoChunk(query, user, body) {
  const { upload, part, data } = body;
  check(
    typeof upload === "string" &&
      memoUploadPattern.test(upload) &&
      Number.isInteger(part) &&
      part >= 0 &&
      part < memoParts &&
      typeof data === "string" &&
      data.length <= Math.ceil(memoChunkSize / 3) * 4,
    "Invalid voice memo upload",
  );
  const chunk = Buffer.from(data, "base64");
  check(
    chunk.length > 0 && chunk.length <= memoChunkSize,
    "Invalid voice memo chunk",
  );
  const now = Date.now();
  await query(
    "DELETE FROM journal_memo_chunks WHERE created<?",
    now - 86400000,
  );
  const [usage] = await query(
    "SELECT COALESCE(sum(length(content)),0) AS bytes FROM journal_memo_chunks WHERE uid=?",
    user.id,
  );
  const [stored] = await query(
    "SELECT COALESCE(sum(length(memo)),0) AS bytes FROM journal_entries",
  );
  const [previous] = await query(
    "SELECT length(content) AS bytes FROM journal_memo_chunks WHERE uid=? AND upload=? AND part=?",
    user.id,
    upload,
    part,
  );
  const [staged] = await query(
    "SELECT COALESCE(sum(length(content)),0) AS bytes FROM journal_memo_chunks",
  );
  const increment = chunk.length - Number(previous?.bytes || 0);
  check(
    Number(usage.bytes) + increment <= 2 * memoParts * memoChunkSize &&
      Number(staged.bytes) + Number(stored.bytes) + increment <= memoTotalLimit,
    "Voice memo storage is full",
  );
  await query(
    `INSERT INTO journal_memo_chunks(uid,upload,part,content,created) VALUES(?,?,?,?,?)
     ON CONFLICT(uid,upload,part) DO UPDATE SET content=excluded.content,created=excluded.created`,
    user.id,
    upload,
    part,
    chunk,
    now,
  );
  return { data: { part } };
}

app.get(
  "/api/journal-audio/:id",
  route(async (query, user, req) => {
    const id = Number(req.params.id);
    if (
      !user ||
      viewingChat(user) ||
      !Number.isInteger(id) ||
      id < 1 ||
      id > 2147483647
    )
      return { memoRequest: true };
    const readable = `FROM journal_entries entry JOIN users author ON author.id=entry.uid
      WHERE entry.id=? AND (entry.uid=? OR (entry.visibility='shared' AND author.squad=?))`;
    const [entry] = await query(
      `SELECT length(entry.memo) AS size,entry.memo_type AS mime ${readable}`,
      id,
      user.id,
      user.squad,
    );
    const size = Number(entry?.size || 0);
    if (!size) return { memoRequest: true };
    const ranges = req.range(size);
    const range =
      ranges?.type === "bytes" && ranges.length === 1 ? ranges[0] : null;
    if (ranges === -1 || (!range && size > 2 * memoChunkSize))
      return { memoRequest: true, size };
    const start = range?.start ?? 0;
    const end = range
      ? Math.min(range.end, start + memoChunkSize - 1)
      : size - 1;
    const [payload] = await query(
      `SELECT substr(entry.memo,?,?) AS memo ${readable}`,
      start + 1,
      end - start + 1,
      id,
      user.id,
      user.squad,
    );
    return {
      memoRequest: true,
      size,
      memo: payload?.memo,
      mime: entry.mime,
      start,
      end,
      partial: Boolean(range),
    };
  }),
);
app.get(
  "/api/journal",
  route(async (query, user, req) => {
    check(user, "Sign in to read the journal");
    check(
      !viewingChat(user),
      "Exit delegated chat access before using the journal",
    );
    const scope = req.query.scope ?? "mine";
    check(scope === "mine" || scope === "shared", "Invalid journal view");
    const before = Number(req.query.before ?? 2147483648);
    check(Number.isSafeInteger(before) && before > 0, "Invalid journal page");
    const filter =
      scope === "mine"
        ? "entry.uid=?"
        : "entry.visibility='shared' AND author.squad=?";
    const params = [scope === "mine" ? user.id : user.squad, before];
    const date = req.query.date;
    if (date !== undefined) {
      check(
        typeof date === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          Number.isFinite(Date.parse(date)) &&
          shift(date, 0) === date,
        "Choose a valid date",
      );
      const zone = JSON.parse(user.profile).zone;
      params.push(
        journalDayStart(date, zone),
        journalDayStart(shift(date, 1), zone),
      );
    }
    const rows = await query(
      `SELECT entry.id,entry.uid,entry.title,entry.body,entry.visibility,entry.created,entry.updated,
        entry.memo IS NOT NULL AS has_memo,length(entry.memo) AS memo_bytes,author.profile
       FROM journal_entries entry JOIN users author ON author.id=entry.uid
       WHERE ${filter} AND entry.id<CAST(? AS BIGINT)
       ${date !== undefined ? "AND entry.created>=? AND entry.created<?" : ""}
       ORDER BY entry.id DESC LIMIT 31`,
      ...params,
    );
    return {
      data: {
        entries: rows
          .slice(0, 30)
          .map(({ profile, created, updated, memo_bytes, ...entry }) => ({
            ...entry,
            author: JSON.parse(profile).name,
            created: Number(created),
            updated: Number(updated),
            memo_bytes: Number(memo_bytes || 0),
          })),
        next: rows.length > 30 ? rows[29].id : null,
      },
    };
  }),
);
app.post(
  "/api/journal",
  route(async (query, user, req) => {
    check(user, "Sign in to write an entry");
    check(
      !viewingChat(user),
      "Exit delegated chat access before using the journal",
    );
    check(req.is("application/json"), "Use JSON");
    const { action, id, title, body, visibility, memo } = req.body;
    if (action === "memo-chunk") return storeMemoChunk(query, user, req.body);
    check(
      ["create", "edit", "delete"].includes(action),
      "Invalid journal action",
    );
    if (action !== "create")
      check(Number.isSafeInteger(id) && id > 0, "Invalid entry");
    if (action === "delete") {
      const rows = await query(
        "DELETE FROM journal_entries WHERE id=? AND uid=? RETURNING id",
        id,
        user.id,
      );
      check(rows.length, "Entry unavailable");
      return { data: { id } };
    }
    check(
      visibility === "private" || visibility === "shared",
      "Choose who can see the entry",
    );
    const heading =
      typeof title === "string" && !title.trim() ? "" : clean(title, 100);
    check(
      typeof body === "string" && body.length <= 8000,
      "Keep text under 8,000 characters",
    );
    const content = body.trim();
    let audio = null;
    let mime = null;
    if (memo) {
      check(Object.hasOwn(memoTypes, memo.type), "Unsupported voice recording");
      if (memo.upload !== undefined) {
        check(
          typeof memo.upload === "string" &&
            memoUploadPattern.test(memo.upload) &&
            Number.isInteger(memo.parts) &&
            memo.parts >= 1 &&
            memo.parts <= memoParts,
          "Invalid voice memo upload",
        );
        const chunks = await query(
          "SELECT part,content FROM journal_memo_chunks WHERE uid=? AND upload=? AND created>=? ORDER BY part",
          user.id,
          memo.upload,
          Date.now() - 86400000,
        );
        check(
          chunks.length === memo.parts &&
            chunks.every((chunk, i) => chunk.part === i),
          "Voice memo upload incomplete. Try saving again.",
        );
        audio = Buffer.concat(chunks.map((chunk) => chunk.content));
      } else {
        check(
          typeof memo.data === "string" &&
            memo.data.length <= 2 * memoChunkSize,
          "Invalid voice memo",
        );
        audio = Buffer.from(memo.data, "base64");
      }
      check(
        audio.length <= memoParts * memoChunkSize &&
          memoTypes[memo.type](audio),
        "Invalid voice recording",
      );
      mime = memo.type;
      const [usage] = await query(
        "SELECT COALESCE(sum(length(memo)),0) AS bytes FROM journal_entries",
      );
      check(
        Number(usage.bytes) + audio.length <= memoTotalLimit,
        "Voice memo storage is full",
      );
    }
    const keepMemo = action === "edit" && memo === undefined;
    if (!content && !audio) {
      const [existing] = keepMemo
        ? await query(
            "SELECT id FROM journal_entries WHERE id=? AND uid=? AND memo IS NOT NULL",
            id,
            user.id,
          )
        : [];
      check(existing, "Write an entry or record a voice memo");
    }
    const time = Date.now();
    const rows =
      action === "create"
        ? await query(
            "INSERT INTO journal_entries(uid,title,body,visibility,created,updated,memo,memo_type) VALUES(?,?,?,?,?,?,?,?) RETURNING id,created",
            user.id,
            heading,
            content,
            visibility,
            time,
            time,
            audio,
            mime,
          )
        : await query(
            `UPDATE journal_entries SET title=?,body=?,visibility=?,updated=?
             ${keepMemo ? "" : ",memo=?,memo_type=?"}
             WHERE id=? AND uid=? RETURNING id,created`,
            heading,
            content,
            visibility,
            time,
            ...(keepMemo ? [] : [audio, mime]),
            id,
            user.id,
          );
    check(rows.length, "Entry unavailable");
    if (memo?.upload)
      await query(
        "DELETE FROM journal_memo_chunks WHERE uid=? AND upload=?",
        user.id,
        memo.upload,
      );
    return { data: { id: rows[0].id, created: Number(rows[0].created) } };
  }),
);
app.get(
  "/api/photo/:id",
  route(async (query, u, req) => {
    if (!u) return { photoRequest: true, photo: null };
    const [row] = await query(
      "SELECT photo FROM posts WHERE id=?",
      req.params.id,
    );
    return { photoRequest: true, photo: row?.photo };
  }),
);
app.get(
  "/api/avatar/:id",
  route(async (query, u, req) => {
    if (!u) return { photoRequest: true, photo: null };
    return {
      photoRequest: true,
      photo: await avatarImage(query, req.params.id),
    };
  }),
);
app.get(
  "/api/chat-photo/:id",
  route(async (query, u, req) => {
    if (!u) return { photoRequest: true, photo: null };
    const viewer = viewingChat(u) ? Number(u.chat_view) : u.id;
    const [row] = await query(
      "SELECT m.photo FROM chat_messages m JOIN chat_members c ON c.chat=m.chat WHERE m.id=? AND c.uid=?",
      req.params.id,
      viewer,
    );
    return { photoRequest: true, photo: row?.photo };
  }),
);
app.get("/api/remind", async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.authorization || "";
  if (hosted && (!secret || auth !== "Bearer " + secret))
    return res.status(401).json({ error: "Unauthorized" });
  if (!hosted && secret && auth !== "Bearer " + secret)
    return res.status(401).json({ error: "Unauthorized" });
  try {
    const sent = await database(true, async (query) => {
      if (!pushConfigured) return 0;
      const users = await query("SELECT id,profile FROM users");
      let count = 0;
      for (const row of users) {
        const p = JSON.parse(row.profile);
        const date = day(p.zone);
        if (p.reminded === date) continue;
        const s = score({ ...p, date }, date);
        if (!s.total || s.pct === 100) continue;
        const rows = await query(
          "SELECT endpoint,p256dh,auth FROM push_subscriptions WHERE uid=?",
          row.id,
        );
        if (!rows.length) continue;
        const outcome = await deliverPush([
          {
            rows,
            payload: {
              title: "Lock In · still open today",
              body:
                s.done +
                " of " +
                s.total +
                " habits done. Finish today’s check-in.",
              tab: "Today",
              tag: "remind-" + date,
            },
          },
        ]);
        if (outcome.dead.length)
          for (const endpoint of outcome.dead)
            await query(
              "DELETE FROM push_subscriptions WHERE endpoint=?",
              endpoint,
            );
        if (outcome.sent) {
          p.reminded = date;
          await query(
            "UPDATE users SET profile=? WHERE id=?",
            JSON.stringify(p),
            row.id,
          );
          count += outcome.sent;
        }
      }
      return count;
    });
    res.json({ sent });
  } catch (e) {
    console.error("Daily reminder failed");
    res.status(500).json({ error: "Reminder failed" });
  }
});
app.post(
  "/api/auth",
  route(async (query, current, req, oldSid) => {
    const b = req.body;
    if (b.mode === "logout") {
      await query("DELETE FROM sessions WHERE token=?", oldSid);
      return { logout: true, data: null };
    }
    if (b.mode === "recover") {
      const email = clean(b.email, 200).toLowerCase();
      check(/^\S+@\S+\.\S+$/.test(email), "Enter a valid email");
      const [user] = await query("SELECT * FROM users WHERE email=?", email);
      let resetCode = "";
      let emailed = false;
      if (user) {
        const code = token().slice(0, 10);
        await query("DELETE FROM password_resets WHERE uid=?", user.id);
        await query(
          "INSERT INTO password_resets(token,uid,expires) VALUES(?,?,?)",
          hashToken(code),
          user.id,
          Date.now() + 30 * 60000,
        );
        resetCode = code;
        emailed = await sendResetEmail(email, code);
      }
      const data = {
        recover: true,
        message: emailed
          ? "If that email is registered, a reset code was sent. Enter it below."
          : hosted
            ? "If that email is registered, a reset code is ready. Ask the admin if email delivery is not set up, then enter the code below."
            : "If that email is registered, a reset code is ready. Enter it below.",
      };
      if (!hosted && resetCode) {
        data.resetCode = resetCode;
        data.message = "Reset code: " + resetCode + " · expires in 30 minutes";
      }
      return { data };
    }
    if (b.mode === "reset") {
      const email = clean(b.email, 200).toLowerCase();
      check(
        typeof b.code === "string" &&
          b.code.trim().length >= 8 &&
          typeof b.password === "string" &&
          b.password.length >= 8 &&
          b.password.length <= 256,
        "Enter the reset code and a password of 8–256 characters",
      );
      const [user] = await query("SELECT * FROM users WHERE email=?", email);
      const hashed = hashToken(b.code.trim().toLowerCase());
      const [reset] = user
        ? await query(
            "SELECT token FROM password_resets WHERE token=? AND uid=? AND expires>?",
            hashed,
            user.id,
            Date.now(),
          )
        : [];
      check(user && reset, "Check the email and reset code");
      const salt = token();
      await query(
        "UPDATE users SET password=? WHERE id=?",
        salt + ":" + scryptSync(b.password, salt, 64).toString("hex"),
        user.id,
      );
      await query("DELETE FROM password_resets WHERE uid=?", user.id);
      await query("DELETE FROM sessions WHERE uid=?", user.id);
      const sid = token(),
        maxAge = 30 * 86400000;
      await query(
        "INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)",
        sid,
        user.id,
        Date.now() + maxAge,
      );
      return { sid, maxAge, data: await state(query, user) };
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
      check(
        !hosted || (setupCode && passwordMatches(b.invite, setupCode)),
        "Enter a valid squad signup code",
      );
      const [existingSquad] = await query(
        "SELECT squad FROM users UNION SELECT squad FROM posts UNION SELECT squad FROM chats LIMIT 1",
      );
      const salt = token();
      const p = profile(clean(b.name, 32), clean(b.zone));
      [user] = await query(
        "INSERT INTO users(squad,email,password,profile) VALUES(?,?,?,?) RETURNING *",
        existingSquad?.squad || community,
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
      "INSERT INTO sessions(token,uid,expires) VALUES(?,?,?)",
      sid,
      user.id,
      Date.now() + maxAge,
    );
    return { sid, maxAge, data: await state(query, user) };
  }),
);
app.post(
  "/api/save",
  route(async (query, u, req, sid) => {
    const b = req.body;
    check(u, "Sign in again");
    if (b.action === "account-delete") {
      check(
        typeof b.password === "string" && b.password.length >= 8,
        "Enter your password",
      );
      check(
        String(b.confirm || "")
          .trim()
          .toUpperCase() === "DELETE",
        "Type DELETE to confirm",
      );
      const [salt, hash] = u.password.split(":");
      check(
        timingSafeEqual(
          scryptSync(b.password, salt, 64),
          Buffer.from(hash, "hex"),
        ),
        "Check your password",
      );
      const id = u.id;
      await query("DELETE FROM password_resets WHERE uid=?", id);
      await query("DELETE FROM sessions WHERE uid=?", id);
      await query("DELETE FROM push_subscriptions WHERE uid=?", id);
      await query("DELETE FROM typing WHERE uid=?", id);
      await query("DELETE FROM typing_alerts WHERE uid=?", id);
      await query("DELETE FROM chat_reads WHERE uid=?", id);
      await query("DELETE FROM friendships WHERE a=? OR b=?", id, id);
      await query("DELETE FROM chat_messages WHERE uid=?", id);
      const memberships = await query(
        "SELECT chat FROM chat_members WHERE uid=?",
        id,
      );
      await query("DELETE FROM chat_members WHERE uid=?", id);
      for (const row of memberships) {
        const [left] = await query(
          "SELECT count(*) AS n FROM chat_members WHERE chat=?",
          row.chat,
        );
        if (!Number(left?.n)) {
          await query("DELETE FROM chat_messages WHERE chat=?", row.chat);
          await query("DELETE FROM typing WHERE chat=?", row.chat);
          await query("DELETE FROM typing_alerts WHERE chat=?", row.chat);
          await query("DELETE FROM chat_reads WHERE chat=?", row.chat);
          await query("DELETE FROM chats WHERE id=?", row.chat);
        }
      }
      await query("DELETE FROM posts WHERE uid=?", id);
      await query("DELETE FROM journal_entries WHERE uid=?", id);
      await query("DELETE FROM journal_memo_chunks WHERE uid=?", id);
      await query("DELETE FROM body_measurements WHERE uid=?", id);
      await query("DELETE FROM finance_entries WHERE uid=?", id);
      await query("DELETE FROM finance_months WHERE uid=?", id);
      await query("DELETE FROM users WHERE id=?", id);
      return { logout: true, data: null };
    }
    if (b.action === "chat-unlock") {
      check(
        canPostAs(u),
        "Delegated chat access is unavailable for this account",
      );
      check(
        chatAccessPassword &&
          typeof b.password === "string" &&
          passwordMatches(b.password, chatAccessPassword),
        "Wrong password",
      );
      await query("UPDATE sessions SET chat_unlock=1 WHERE token=?", sid);
      u.chat_unlock = 1;
      return { data: await state(query, u) };
    }
    if (b.action === "chat-lock") {
      check(
        canPostAs(u),
        "Delegated chat access is unavailable for this account",
      );
      await query(
        "UPDATE sessions SET chat_unlock=0, chat_view=0 WHERE token=?",
        sid,
      );
      u.chat_unlock = 0;
      u.chat_view = 0;
      return { data: await state(query, u) };
    }
    if (b.action === "chat-view") {
      check(
        canPostAs(u),
        "Delegated chat access is unavailable for this account",
      );
      check(Number(u.chat_unlock), "Enter the password first");
      const id = Number(b.id) || 0;
      if (id) {
        check(
          canAccessAccount(u, id),
          "This account is outside your delegation",
        );
        const [other] = await query("SELECT id FROM users WHERE id=?", id);
        check(other && id !== u.id, "Choose another account");
      }
      await query("UPDATE sessions SET chat_view=? WHERE token=?", id, sid);
      u.chat_view = id;
      return { data: await state(query, u) };
    }
    if (b.action === "avatar-photo") {
      const photo = await readPhoto(b);
      check(photo, "Choose a photo");
      await photoRoom(query, photo.length);
      const p = JSON.parse(u.profile);
      p.photoAt = Date.now();
      await query(
        "UPDATE users SET photo=?, profile=? WHERE id=?",
        photo,
        JSON.stringify(p),
        u.id,
      );
      u.profile = JSON.stringify(p);
      return { data: await state(query, u) };
    }
    if (b.action === "avatar-clear") {
      const p = JSON.parse(u.profile);
      p.photoAt = 0;
      await query(
        "UPDATE users SET photo=NULL, profile=? WHERE id=?",
        JSON.stringify(p),
        u.id,
      );
      u.profile = JSON.stringify(p);
      return { data: await state(query, u) };
    }
    if (b.action === "profile-post") {
      const photo = await readPhoto(b);
      if (photo) await photoRoom(query, photo.length);
      const text = b.text ? clean(b.text, 1500) : photo ? "" : clean("");
      await query(
        "INSERT INTO posts(squad,uid,topic,text,time,photo,reply) VALUES(?,?,?,?,?,?,?)",
        u.squad,
        u.id,
        "Profile",
        text,
        Date.now(),
        photo,
        null,
      );
      return { data: await state(query, u) };
    }
    if (b.action === "profile-post-delete") {
      const id = Number(b.id);
      const [post] = await query(
        "SELECT id FROM posts WHERE id=? AND uid=? AND topic=?",
        id,
        u.id,
        "Profile",
      );
      check(post, "You can only delete your own profile posts");
      await query("DELETE FROM posts WHERE id=?", id);
      return { data: await state(query, u) };
    }
    if (b.action === "friend-request") {
      const id = Number(b.id);
      check(Number.isInteger(id) && id !== u.id, "Choose someone to add");
      const [other] = await query("SELECT id FROM users WHERE id=?", id);
      check(other, "That account is not here");
      const existing = await friendship(query, u.id, id);
      if (existing?.status === "accepted")
        return { data: await state(query, u) };
      if (existing?.status === "pending" && existing.requested_by === id) {
        const [x, y] = pair(u.id, id);
        await query(
          "UPDATE friendships SET status=? WHERE a=? AND b=?",
          "accepted",
          x,
          y,
        );
        const name = JSON.parse(u.profile).name;
        return {
          data: await state(query, u),
          push: await pushUser(
            query,
            id,
            personPayload(u, {
              title: name,
              body: "accepted your friend request",
              tab: "Chat",
              tag: "friend-accept-" + u.id,
            }),
          ),
        };
      }
      check(!existing, "Friend request already sent");
      const [x, y] = pair(u.id, id);
      await query(
        "INSERT INTO friendships(a,b,status,requested_by,created) VALUES(?,?,?,?,?)",
        x,
        y,
        "pending",
        u.id,
        Date.now(),
      );
      const name = JSON.parse(u.profile).name;
      return {
        data: await state(query, u),
        push: await pushUser(
          query,
          id,
          personPayload(u, {
            title: name,
            body: "sent you a friend request",
            tab: "Chat",
            tag: "friend-request-" + u.id,
          }),
        ),
      };
    }
    if (b.action === "friend-accept" || b.action === "friend-decline") {
      const id = Number(b.id);
      const existing = await friendship(query, u.id, id);
      check(
        existing?.status === "pending" && existing.requested_by === id,
        "No friend request from that person",
      );
      const [x, y] = pair(u.id, id);
      if (b.action === "friend-accept") {
        await query(
          "UPDATE friendships SET status=? WHERE a=? AND b=?",
          "accepted",
          x,
          y,
        );
        const name = JSON.parse(u.profile).name;
        return {
          data: await state(query, u),
          push: await pushUser(
            query,
            id,
            personPayload(u, {
              title: name,
              body: "accepted your friend request",
              tab: "Chat",
              tag: "friend-accept-" + u.id,
            }),
          ),
        };
      }
      await query("DELETE FROM friendships WHERE a=? AND b=?", x, y);
      return { data: await state(query, u) };
    }
    if (b.action === "friend-remove") {
      const id = Number(b.id);
      const [x, y] = pair(u.id, id);
      await query("DELETE FROM friendships WHERE a=? AND b=?", x, y);
      return { data: await state(query, u) };
    }
    if (b.action === "friend-message") {
      check(!viewingChat(u), "Viewing another account is read only");
      const id = Number(b.id);
      check(Number.isInteger(id) && id !== u.id, "Choose someone to message");
      const [other] = await query("SELECT id FROM users WHERE id=?", id);
      check(other, "That account is not here");
      const existing = await query(
        "SELECT c.id FROM chats c JOIN chat_members m1 ON m1.chat=c.id AND m1.uid=? JOIN chat_members m2 ON m2.chat=c.id AND m2.uid=? WHERE (SELECT count(*) FROM chat_members WHERE chat=c.id)=2 LIMIT 1",
        u.id,
        id,
      );
      if (existing[0])
        return {
          data: { ...(await state(query, u)), openChat: existing[0].id },
        };
      const [chat] = await query(
        "INSERT INTO chats(squad,name,created,created_by) VALUES(?,?,?,?) RETURNING *",
        u.squad,
        "",
        Date.now(),
        u.id,
      );
      await query(
        "INSERT INTO chat_members(chat,uid) VALUES(?,?)",
        chat.id,
        u.id,
      );
      await query(
        "INSERT INTO chat_members(chat,uid) VALUES(?,?)",
        chat.id,
        id,
      );
      return { data: { ...(await state(query, u)), openChat: chat.id } };
    }
    if (b.action === "reset-issue") {
      const id = Number(b.id);
      check(canAccessAccount(u, id), "This account is outside your delegation");
      const [member] = await query("SELECT id FROM users WHERE id=?", id);
      check(member, "Choose a member");
      const code = token().slice(0, 10);
      await query("DELETE FROM password_resets WHERE uid=?", id);
      await query(
        "INSERT INTO password_resets(token,uid,expires) VALUES(?,?,?)",
        hashToken(code),
        id,
        Date.now() + 30 * 60000,
      );
      return {
        data: { ...(await state(query, u)), resetCode: code, resetFor: id },
      };
    }
    if (b.action === "typing") {
      check(!viewingChat(u), "Viewing another account is read only");
      const chat = b.chat === "squad" ? 0 : Number(b.chat);
      if (chat !== 0) {
        const [member] = await query(
          "SELECT uid FROM chat_members WHERE chat=? AND uid=?",
          chat,
          u.id,
        );
        check(member, "Open a chat you belong to");
      }
      await query("DELETE FROM typing WHERE until<?", Date.now());
      const [was] = await query(
        "SELECT until FROM typing WHERE chat=? AND uid=? AND until>?",
        chat,
        u.id,
        Date.now(),
      );
      await query("DELETE FROM typing WHERE chat=? AND uid=?", chat, u.id);
      const push = [];
      if (b.on) {
        await query(
          "INSERT INTO typing(chat,uid,until) VALUES(?,?,?)",
          chat,
          u.id,
          Date.now() + 5000,
        );
        if (!was && pushConfigured) {
          const [alert] = await query(
            "SELECT time FROM typing_alerts WHERE uid=? AND chat=?",
            u.id,
            chat,
          );
          if (!alert || Number(alert.time) < Date.now() - 180000) {
            await query(
              "DELETE FROM typing_alerts WHERE uid=? AND chat=?",
              u.id,
              chat,
            );
            await query(
              "INSERT INTO typing_alerts(uid,chat,time) VALUES(?,?,?)",
              u.id,
              chat,
              Date.now(),
            );
            const author = JSON.parse(u.profile).name;
            let rows = [];
            let groupName = "";
            if (chat === 0) {
              groupName = "Everyone";
              rows = await query(
                "SELECT p.endpoint,p.p256dh,p.auth FROM push_subscriptions p JOIN friendships f ON f.status='accepted' AND ((f.a=? AND f.b=p.uid) OR (f.b=? AND f.a=p.uid)) WHERE p.uid<>?",
                u.id,
                u.id,
                u.id,
              );
            } else {
              const members = await query(
                "SELECT uid FROM chat_members WHERE chat=?",
                chat,
              );
              const [info] = await query(
                "SELECT name FROM chats WHERE id=?",
                chat,
              );
              if (members.length > 2 || info?.name)
                groupName = info?.name || "Group chat";
              rows = await query(
                "SELECT p.endpoint,p.p256dh,p.auth FROM push_subscriptions p JOIN chat_members m ON m.uid=p.uid WHERE m.chat=? AND p.uid<>?",
                chat,
                u.id,
              );
            }
            if (rows.length)
              push.push({
                rows,
                payload: personPayload(u, {
                  title: author,
                  body: groupName
                    ? "is typing in " + groupName + "…"
                    : "is typing…",
                  tab: "Chat",
                  chat: chat || "squad",
                  tag: "typing-" + chat + "-" + u.id,
                }),
              });
          }
        }
      }
      return { data: await state(query, u), push };
    }
    if (b.action === "chat-create") {
      check(!viewingChat(u), "Viewing another account is read only");
      const ids = [...new Set((b.members || []).map(Number))].filter(
        (id) => Number.isInteger(id) && id !== u.id,
      );
      check(ids.length, "Add at least one friend");
      for (const id of ids)
        check(await areFriends(query, u.id, id), "Message friends only");
      if (ids.length === 1) {
        const existing = await query(
          "SELECT c.id FROM chats c JOIN chat_members m1 ON m1.chat=c.id AND m1.uid=? JOIN chat_members m2 ON m2.chat=c.id AND m2.uid=? WHERE (SELECT count(*) FROM chat_members WHERE chat=c.id)=2 LIMIT 1",
          u.id,
          ids[0],
        );
        if (existing[0])
          return {
            data: { ...(await state(query, u)), openChat: existing[0].id },
          };
      }
      const name = b.name ? clean(b.name, 40) : "";
      const [chat] = await query(
        "INSERT INTO chats(squad,name,created,created_by) VALUES(?,?,?,?) RETURNING *",
        u.squad,
        name,
        Date.now(),
        u.id,
      );
      await query(
        "INSERT INTO chat_members(chat,uid) VALUES(?,?)",
        chat.id,
        u.id,
      );
      for (const id of ids)
        await query(
          "INSERT INTO chat_members(chat,uid) VALUES(?,?)",
          chat.id,
          id,
        );
      return { data: { ...(await state(query, u)), openChat: chat.id } };
    }
    if (b.action === "chat-read") {
      check(!viewingChat(u), "Viewing another account is read only");
      const chat = b.chat === "squad" ? 0 : Number(b.chat);
      if (chat !== 0) {
        const [member] = await query(
          "SELECT uid FROM chat_members WHERE chat=? AND uid=?",
          chat,
          u.id,
        );
        check(member, "Open a chat you belong to");
      }
      let last = 0;
      if (chat === 0) {
        const [row] = await query(
          "SELECT id FROM posts WHERE topic='Chat' ORDER BY id DESC LIMIT 1",
        );
        last = Number(row?.id || 0);
      } else {
        const [row] = await query(
          "SELECT id FROM chat_messages WHERE chat=? ORDER BY id DESC LIMIT 1",
          chat,
        );
        last = Number(row?.id || 0);
      }
      await query("DELETE FROM chat_reads WHERE uid=? AND chat=?", u.id, chat);
      await query(
        "INSERT INTO chat_reads(uid,chat,last_id) VALUES(?,?,?)",
        u.id,
        chat,
        last,
      );
      return { data: await state(query, u) };
    }
    if (b.action === "chat-history") {
      const before = Number(b.before);
      check(Number.isInteger(before) && before > 0, "Choose a message");
      const chatOwner = viewingChat(u) ? Number(u.chat_view) : u.id;
      if (b.chat === "squad") {
        const rows = await query(
          "SELECT id,uid,topic,text,time,photo IS NOT NULL AS image,reply FROM posts WHERE topic='Chat' AND id<? ORDER BY id DESC LIMIT 100",
          before,
        );
        const data = await state(query, u);
        const seen = new Set(data.posts.map((post) => post.id));
        data.posts = [
          ...rows
            .filter((row) => !seen.has(row.id))
            .map((row) => ({ ...row, time: Number(row.time) })),
          ...data.posts,
        ].sort((a, b) => b.id - a.id);
        const oldest = data.posts
          .filter((post) => post.topic === "Chat")
          .at(-1);
        const [first] = await query(
          "SELECT id FROM posts WHERE topic='Chat' ORDER BY id ASC LIMIT 1",
        );
        const everyone = data.chats.find((chat) => chat.id === "squad");
        if (everyone)
          everyone.hasOlder = Boolean(
            first && oldest && Number(first.id) < Number(oldest.id),
          );
        return { data };
      }
      const chat = Number(b.chat);
      const [member] = await query(
        "SELECT uid FROM chat_members WHERE chat=? AND uid=?",
        chat,
        chatOwner,
      );
      check(member, "Open a chat you belong to");
      const rows = await query(
        "SELECT id,uid,text,time,photo IS NOT NULL AS image FROM chat_messages WHERE chat=? AND id<? ORDER BY id DESC LIMIT 100",
        chat,
        before,
      );
      const data = await state(query, u);
      const older = rows
        .map((row) => ({ ...row, time: Number(row.time) }))
        .reverse();
      const current = data.chatMessages[chat] || [];
      const seen = new Set(current.map((row) => row.id));
      data.chatMessages[chat] = [
        ...older.filter((row) => !seen.has(row.id)),
        ...current,
      ];
      const thread = data.chats.find((item) => item.id === chat);
      if (thread) {
        const [first] = await query(
          "SELECT id FROM chat_messages WHERE chat=? ORDER BY id ASC LIMIT 1",
          chat,
        );
        thread.hasOlder = Boolean(
          first &&
          data.chatMessages[chat][0] &&
          Number(first.id) < Number(data.chatMessages[chat][0].id),
        );
      }
      return { data };
    }
    if (b.action === "chat-rename") {
      check(!viewingChat(u), "Viewing another account is read only");
      const chat = Number(b.chat);
      const [member] = await query(
        "SELECT uid FROM chat_members WHERE chat=? AND uid=?",
        chat,
        u.id,
      );
      check(member, "Open a chat you belong to");
      const members = await query(
        "SELECT uid FROM chat_members WHERE chat=?",
        chat,
      );
      const [info] = await query("SELECT name FROM chats WHERE id=?", chat);
      check(members.length > 2 || info?.name, "Rename a group chat");
      const name = clean(b.name, 40);
      await query("UPDATE chats SET name=? WHERE id=?", name, chat);
      return { data: await state(query, u) };
    }
    if (b.action === "chat-leave") {
      check(!viewingChat(u), "Viewing another account is read only");
      const chat = Number(b.chat);
      const [member] = await query(
        "SELECT uid FROM chat_members WHERE chat=? AND uid=?",
        chat,
        u.id,
      );
      check(member, "Open a chat you belong to");
      const members = await query(
        "SELECT uid FROM chat_members WHERE chat=?",
        chat,
      );
      const [info] = await query("SELECT name FROM chats WHERE id=?", chat);
      check(members.length > 2 || info?.name, "Leave a group chat");
      await query(
        "DELETE FROM chat_members WHERE chat=? AND uid=?",
        chat,
        u.id,
      );
      await query("DELETE FROM chat_reads WHERE uid=? AND chat=?", u.id, chat);
      await query("DELETE FROM typing WHERE chat=? AND uid=?", chat, u.id);
      const [left] = await query(
        "SELECT count(*) AS n FROM chat_members WHERE chat=?",
        chat,
      );
      if (!Number(left?.n)) {
        await query("DELETE FROM chat_messages WHERE chat=?", chat);
        await query("DELETE FROM typing WHERE chat=?", chat);
        await query("DELETE FROM typing_alerts WHERE chat=?", chat);
        await query("DELETE FROM chat_reads WHERE chat=?", chat);
        await query("DELETE FROM chats WHERE id=?", chat);
      }
      return { data: await state(query, u) };
    }
    if (b.action === "chat-post") {
      check(!viewingChat(u), "Viewing another account is read only");
      const chat = Number(b.chat);
      const [member] = await query(
        "SELECT uid FROM chat_members WHERE chat=? AND uid=?",
        chat,
        u.id,
      );
      check(member, "Open a chat you belong to");
      let photo = null;
      if (b.photo) {
        photo = await sharp(Buffer.from(b.photo, "base64"), {
          limitInputPixels: 24000000,
        })
          .rotate()
          .resize({ width: 960, withoutEnlargement: true })
          .jpeg({ quality: 70 })
          .toBuffer();
        const [usage] = await query(
          "SELECT COALESCE(sum(length(photo)),0) bytes FROM posts",
        );
        const [chatUsage] = await query(
          "SELECT COALESCE(sum(length(photo)),0) bytes FROM chat_messages",
        );
        check(
          Number(usage.bytes) + Number(chatUsage.bytes) + photo.length <
            300000000,
          "Photo storage full",
        );
      }
      const text = b.text ? clean(b.text, 1500) : photo ? "" : clean("");
      await query(
        "INSERT INTO chat_messages(chat,uid,text,time,photo) VALUES(?,?,?,?,?)",
        chat,
        u.id,
        text,
        Date.now(),
        photo,
      );
      await query("DELETE FROM typing WHERE chat=? AND uid=?", chat, u.id);
      const push = [];
      if (pushConfigured) {
        const author = JSON.parse(u.profile).name;
        const rows = await query(
          "SELECT p.endpoint,p.p256dh,p.auth FROM push_subscriptions p JOIN chat_members m ON m.uid=p.uid WHERE m.chat=? AND p.uid<>?",
          chat,
          u.id,
        );
        push.push({
          rows,
          payload: personPayload(u, {
            title: author,
            body: text
              ? text.slice(0, 180)
              : photo
                ? "Sent a photo"
                : "New message",
            tab: "Chat",
            chat,
            tag: "chat-" + chat,
          }),
        });
      }
      return { data: await state(query, u), push };
    }
    if (b.action === "push-subscribe") {
      check(pushConfigured, "Notifications are not configured yet");
      const s = b.subscription;
      check(
        s &&
          typeof s.endpoint === "string" &&
          isPushEndpoint(s.endpoint) &&
          s.endpoint.length <= 2048 &&
          s.keys &&
          typeof s.keys.p256dh === "string" &&
          s.keys.p256dh.length > 0 &&
          s.keys.p256dh.length <= 255 &&
          typeof s.keys.auth === "string" &&
          s.keys.auth.length > 0 &&
          s.keys.auth.length <= 255,
        "Invalid notification subscription",
      );
      // One browser endpoint belongs to whoever enabled it last.
      await query(
        "DELETE FROM push_subscriptions WHERE endpoint=?",
        s.endpoint,
      );
      const [{ n }] = await query(
        "SELECT count(*) n FROM push_subscriptions WHERE uid=?",
        u.id,
      );
      if (Number(n) >= 10) {
        const old = await query(
          "SELECT endpoint FROM push_subscriptions WHERE uid=? ORDER BY id",
          u.id,
        );
        for (const row of old.slice(0, Number(n) - 9))
          await query(
            "DELETE FROM push_subscriptions WHERE endpoint=?",
            row.endpoint,
          );
      }
      await query(
        "INSERT INTO push_subscriptions(uid,endpoint,p256dh,auth,created) VALUES(?,?,?,?,?)",
        u.id,
        s.endpoint,
        s.keys.p256dh,
        s.keys.auth,
        Date.now(),
      );
      return { data: await state(query, u) };
    }
    if (b.action === "push-unsubscribe") {
      if (typeof b.endpoint === "string" && b.endpoint.length <= 2048)
        await query(
          "DELETE FROM push_subscriptions WHERE uid=? AND endpoint=?",
          u.id,
          b.endpoint,
        );
      return { data: await state(query, u) };
    }
    if (b.action === "push-test") {
      check(pushConfigured, "Notifications are not configured yet");
      const rows = await query(
        "SELECT endpoint,p256dh,auth FROM push_subscriptions WHERE uid=?",
        u.id,
      );
      check(rows.length, "Turn on notifications on this device first");
      return {
        data: await state(query, u),
        push: [
          {
            rows,
            payload: {
              title: "Lock In notifications are on",
              body: "You’ll get alerts here when your squad posts or nudges you.",
              tab: "Today",
              tag: "push-test",
            },
          },
        ],
        pushResult: true,
      };
    }
    if (b.action === "push-burst") {
      check(pushConfigured, "Notifications are not configured yet");
      const count = Number(b.count ?? 20),
        gap = Number(b.gap ?? 14);
      check(
        Number.isInteger(count) &&
          count >= 1 &&
          count <= 20 &&
          Number.isInteger(gap) &&
          gap >= 10 &&
          gap <= 60 &&
          (count - 1) * gap <= 280,
        "Timed tests allow 1–20 alerts and must finish within five minutes",
      );
      check(
        !(bursts.get(u.id) > Date.now()),
        "A timed test is already running",
      );
      const rows = await query(
        "SELECT endpoint,p256dh,auth FROM push_subscriptions WHERE uid=?",
        u.id,
      );
      check(rows.length, "Turn on notifications on this device first");
      const text = clean(b.text || "tester", 60);
      const ends = Date.now() + (count - 1) * gap * 1000;
      bursts.set(u.id, ends);
      let live = rows;
      const run = async () => {
        const start = Date.now();
        const burstId = start.toString(36);
        for (let i = 0; i < count && live.length; i++) {
          const wait = start + i * gap * 1000 - Date.now();
          if (wait > 0) await new Promise((done) => setTimeout(done, wait));
          let outcome;
          try {
            outcome = await deliverPush([
              {
                rows: live,
                payload: {
                  title: "Lock In · Test " + (i + 1) + "/" + count,
                  body: text,
                  tab: "Today",
                  tag: "timed-" + burstId + "-" + i,
                },
              },
            ]);
          } catch {
            continue;
          }
          if (outcome.dead.length) {
            live = live.filter((row) => !outcome.dead.includes(row.endpoint));
            try {
              await database(true, async (query) => {
                for (const endpoint of outcome.dead)
                  await query(
                    "DELETE FROM push_subscriptions WHERE endpoint=?",
                    endpoint,
                  );
              });
            } catch {
              console.error("Could not remove expired push subscriptions");
            }
          }
        }
        if (bursts.get(u.id) === ends) bursts.delete(u.id);
      };
      // Keeps the function alive after the response so alerts can arrive over
      // the next few minutes; outside Vercel the promise simply runs in-process.
      const task = run().catch(() => console.error("Timed test failed"));
      try {
        waitUntil(task);
      } catch {}
      return {
        data: { ...(await state(query, u)), burst: { count, gap } },
      };
    }
    if (b.action === "post" || b.action === "nudge") {
      if (b.action === "post" && b.topic === "Chat")
        check(!viewingChat(u), "Viewing another account is read only");
      let photo = null;
      let target = null;
      let poster = u;
      if (b.action === "post" && b.as != null) {
        const asId = Number(b.as);
        check(Number.isInteger(asId), "Choose a member");
        if (asId !== u.id) {
          check(
            canAccessAccount(u, asId),
            "This account is outside your delegation",
          );
          [poster] = await query("SELECT * FROM users WHERE id=?", asId);
          check(poster, "Choose a member");
        }
      }
      if (b.action === "nudge") {
        [target] = await query("SELECT profile FROM users WHERE id=?", b.id);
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
        check((await query("SELECT id FROM posts WHERE id=?", b.reply)).length);
      if (b.action === "post" && b.topic === "Chat")
        await query("DELETE FROM typing WHERE chat=0 AND uid=?", u.id);
      const text = b.text ? clean(b.text, 1500) : photo ? "" : clean("");
      await query(
        "INSERT INTO posts(squad,uid,topic,text,time,photo,reply) VALUES(?,?,?,?,?,?,?)",
        u.squad,
        poster.id,
        b.topic,
        text,
        Date.now(),
        photo,
        b.reply || null,
      );
      const push = [];
      if (pushConfigured) {
        const author = JSON.parse(poster.profile).name;
        if (b.action === "nudge") {
          const rows = await query(
            "SELECT endpoint,p256dh,auth FROM push_subscriptions WHERE uid=?",
            b.id,
          );
          push.push({
            rows,
            payload: personPayload(u, {
              title: author + " nudged you",
              body: "Your squad is waiting. Check in and log today’s habits.",
              tab: "Today",
              tag: "nudge-" + u.id,
            }),
          });
        } else {
          const rows = await query(
            "SELECT endpoint,p256dh,auth FROM push_subscriptions WHERE uid<>?",
            poster.id,
          );
          push.push({
            rows,
            payload: personPayload(poster, {
              title: (b.reply ? author + " replied" : author) + " · " + b.topic,
              body: text
                ? text.slice(0, 180)
                : photo
                  ? "Sent a photo"
                  : "New post",
              tab: b.topic,
              tag: "squad-" + b.topic.toLowerCase().replace(/\s+/g, "-"),
            }),
          });
        }
      }
      return { data: await state(query, u), push };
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
