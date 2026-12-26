import React, { useState, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  House,
  UsersRound,
  MessageCircle,
  ChartNoAxesColumn,
  Bell,
  Plus,
  Flame,
  CalendarDays,
  Check,
  Dumbbell,
  Brain,
  Footprints,
  BookOpen,
  Droplets,
  Salad,
  Moon,
  Activity,
  ChevronRight,
  X,
  Timer,
  Camera,
  Pencil,
  Target,
  Send,
  MessagesSquare,
  NotebookPen,
  Menu,
  ArrowUpRight,
  Minus,
  Lock,
  Trophy,
  Wallet,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import {
  demo,
  topics,
  score,
  shift,
  scheduled,
  change,
  day,
  canLogDate,
  numericHabit,
  habitStep,
  weekStats,
  dayMinutes,
  leaderboard,
  sessionsOf,
  lifts,
  liftById,
} from "./model";
import { CalorieLog } from "./calories.jsx";
import { ChatApp } from "./chat.jsx";
import { Journal } from "./journal.jsx";
import { BodyComposition, Finance, TrackerSignIn } from "./trackers.jsx";
import {
  PushSettings,
  disablePushDevice,
  ios,
  standalone,
} from "./notifications.jsx";
import "./style.css";
const icons = [
  Target,
  Dumbbell,
  Brain,
  Salad,
  Droplets,
  Footprints,
  Activity,
  BookOpen,
  Moon,
];
const colors = [
  "#5a9aff",
  "#6ba8ff",
  "#bb9bff",
  "#ffad64",
  "#60bcff",
  "#52dfc2",
  "#ff8078",
  "#ff91b3",
  "#9caaff",
];
const tabs = {
  Today: House,
  Squad: UsersRound,
  Chat: MessageCircle,
  Progress: ChartNoAxesColumn,
  Journal: BookOpen,
  "Body composition": Activity,
  Finance: Wallet,
  Training: Dumbbell,
  Meals: Salad,
  Dilemmas: MessagesSquare,
  "Weekly review": NotebookPen,
};
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const offline = location.protocol === "file:" || window.standaloneDemo;
const brand = (
  <strong>
    <i />
    LOCK <em>IN</em>
  </strong>
);
function Avatar({ p }) {
  return (
    <i className="avatar-wrap">
      <b className="avatar" style={{ "--c": colors[((p.id - 1) % 4) + 1] }}>
        {p.photo ? (
          <img alt="" src={"/api/avatar/" + p.id + "?v=" + (p.photoAt || 1)} />
        ) : (
          p.avatar ||
          p.name
            .split(/\s+/)
            .slice(0, 2)
            .map((w) => w[0])
        )}
      </b>
      {p.active && <em className="active-dot" title="Active now" />}
    </i>
  );
}
function history(p) {
  let streak = 0,
    broken = false,
    days = [];
  for (let date = p.date; date >= p.start; date = shift(date, -1)) {
    const s = score(p, date);
    if (days.length < 30) days.push({ ...s, date });
    if (s.total && !broken) {
      if (s.pct === 100) streak++;
      else if (date !== p.date) broken = true;
    }
  }
  return { streak, days };
}
function FitnessChart({ points }) {
  const max = Math.max(30, ...points.map((p) => p.minutes));
  const width = 280,
    height = 96,
    pad = 6,
    bar = (width - pad * 2) / points.length;
  return (
    <svg
      className="fitness-chart"
      viewBox={"0 0 " + width + " " + height}
      role="img"
      aria-label="Training minutes over the last 14 days"
    >
      {points.map((point, i) => {
        const h = Math.round((point.minutes / max) * 68);
        return (
          <rect
            key={point.date}
            x={pad + i * bar + 2}
            y={height - 16 - h}
            width={Math.max(6, bar - 5)}
            height={Math.max(h, point.minutes ? 3 : 2)}
            rx="3"
            fill={point.minutes ? "#3988ff" : "#293243"}
          />
        );
      })}
    </svg>
  );
}
function LiftIcon({ id }) {
  const paths = {
    bench: (
      <>
        <path d="M3 14h18" />
        <path d="M6 14v5" />
        <path d="M18 14v5" />
        <circle cx="8" cy="9" r="2" />
        <path d="M10 10h8" />
      </>
    ),
    squat: (
      <>
        <circle cx="12" cy="5" r="2" />
        <path d="M8 20l2-6h4l2 6" />
        <path d="M7 11h10" />
        <path d="M9 11V8" />
        <path d="M15 11V8" />
      </>
    ),
    deadlift: (
      <>
        <circle cx="12" cy="5" r="2" />
        <path d="M12 7v5" />
        <path d="M8 20l4-8 4 8" />
        <path d="M5 18h14" />
      </>
    ),
    ohp: (
      <>
        <circle cx="12" cy="8" r="2" />
        <path d="M12 10v10" />
        <path d="M7 6h10" />
        <path d="M9 6V4" />
        <path d="M15 6V4" />
      </>
    ),
    row: (
      <>
        <circle cx="8" cy="7" r="2" />
        <path d="M9 9l5 4" />
        <path d="M6 20l3-7 6 2" />
        <path d="M14 13h6" />
      </>
    ),
    pullup: (
      <>
        <path d="M4 5h16" />
        <circle cx="12" cy="9" r="2" />
        <path d="M12 11v5" />
        <path d="M8 8l4 3 4-3" />
        <path d="M9 20l3-4 3 4" />
      </>
    ),
    pulldown: (
      <>
        <path d="M12 3v4" />
        <path d="M7 7h10" />
        <circle cx="12" cy="12" r="2" />
        <path d="M8 11l4 3 4-3" />
        <path d="M9 21l3-5 3 5" />
      </>
    ),
    lunge: (
      <>
        <circle cx="10" cy="5" r="2" />
        <path d="M10 7v5l-4 8" />
        <path d="M10 12l6 3 2 5" />
      </>
    ),
    legpress: (
      <>
        <path d="M5 19h8" />
        <path d="M7 19V9l10-4" />
        <circle cx="16" cy="8" r="2" />
        <path d="M13 19l5-8" />
      </>
    ),
    hipthrust: (
      <>
        <path d="M4 16h6" />
        <path d="M10 16l4-6 6 2" />
        <circle cx="18" cy="8" r="2" />
        <path d="M8 16v4" />
      </>
    ),
    curl: (
      <>
        <circle cx="12" cy="5" r="2" />
        <path d="M12 7v6" />
        <path d="M12 13c4 0 5 3 3 6" />
        <path d="M8 11h3" />
      </>
    ),
    pushdown: (
      <>
        <path d="M12 3v5" />
        <circle cx="12" cy="11" r="2" />
        <path d="M12 13v4" />
        <path d="M9 21l3-4 3 4" />
      </>
    ),
    lateral: (
      <>
        <circle cx="12" cy="6" r="2" />
        <path d="M12 8v12" />
        <path d="M4 12h16" />
      </>
    ),
    plank: (
      <>
        <circle cx="6" cy="10" r="2" />
        <path d="M8 11h10" />
        <path d="M18 11v5" />
        <path d="M8 11v5" />
      </>
    ),
    run: (
      <>
        <circle cx="14" cy="5" r="2" />
        <path d="M8 21l3-6 3 2 3-5" />
        <path d="M11 15l-3-3 5-2" />
      </>
    ),
    bike: (
      <>
        <circle cx="7" cy="16" r="3" />
        <circle cx="17" cy="16" r="3" />
        <path d="M7 16l4-7h4l2 7" />
        <path d="M11 9l3 7" />
      </>
    ),
    walk: (
      <>
        <circle cx="12" cy="5" r="2" />
        <path d="M12 7v6" />
        <path d="M12 13l-3 7" />
        <path d="M12 13l4 7" />
        <path d="M9 10h6" />
      </>
    ),
  };
  return (
    <svg
      className="lift-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[id] || paths.bench}
    </svg>
  );
}
function liftSummary(item) {
  const lift = liftById(item.id);
  if (!lift) return item.id;
  if (lift.load === "distance")
    return lift.name + " · " + item.distance + " km";
  if (lift.load === "time")
    return lift.name + " · " + item.sets + "×" + item.reps + "s";
  return (
    lift.name +
    " · " +
    item.sets +
    "×" +
    item.reps +
    (item.weight != null ? " · " + item.weight + " kg" : "")
  );
}
function defaultLiftDraft(id) {
  const lift = liftById(id);
  if (lift?.load === "distance") return { sets: 1, reps: 1, distance: 5 };
  if (lift?.load === "time") return { sets: 3, reps: 45 };
  return { sets: 3, reps: 8, weight: 40 };
}
function mergeHistory(prev, next) {
  if (!next || !prev || prev.me !== next.me) return next;
  if (prev.chatMessages && next.chatMessages) {
    for (const id of Object.keys(next.chatMessages)) {
      const incoming = next.chatMessages[id] || [];
      const floor = incoming[0]?.id || Infinity;
      const older = (prev.chatMessages[id] || []).filter(
        (row) => row.id < floor,
      );
      if (older.length) next.chatMessages[id] = [...older, ...incoming];
    }
  }
  if (prev.posts && next.posts?.length) {
    const floor = next.posts.at(-1).id;
    const older = prev.posts.filter((post) => post.id < floor);
    if (older.length) next.posts = [...next.posts, ...older];
  }
  return next;
}
async function api(path, body) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  if (res.status === 429) throw Error("Slow down and try in a minute");
  const result = await res.json();
  if (!res.ok) throw Error(result.error || "Try again");
  return result;
}
async function compress(file) {
  if (!file) throw Error("Choose a photo");
  try {
    const img = await createImageBitmap(file);
    const canvas = document.createElement("canvas"),
      ratio = Math.min(1, 1200 / Math.max(img.width, img.height));
    canvas.width = img.width * ratio;
    canvas.height = img.height * ratio;
    canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  } catch {
    if (file.type && !file.type.startsWith("image/"))
      throw Error("Choose a photo");
    if (file.size > 3500000) throw Error("That photo is too large");
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i++)
      binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
}
function App() {
  const [data, set] = useState(offline ? demo : null),
    [tab, go] = useState(() => {
      const wanted = new URLSearchParams(location.search).get("tab");
      return wanted && tabs[wanted] ? wanted : "Today";
    }),
    [modal, open] = useState(""),
    [error, fail] = useState(""),
    [selected, select] = useState(),
    [reply, respond] = useState(null),
    [clock, tick] = useState(Date.now()),
    [photo, attach] = useState(null),
    [actAs, setActAs] = useState(""),
    [chatPass, setChatPass] = useState(""),
    [chatId, setChatId] = useState(() => {
      const wanted = new URLSearchParams(location.search).get("chat");
      return wanted === "squad" || /^\d+$/.test(wanted || "")
        ? wanted === "squad"
          ? "squad"
          : Number(wanted)
        : null;
    }),
    [setup, setSetup] = useState(
      () => localStorage.getItem("lockin-setup") !== "1",
    ),
    [resetNote, setResetNote] = useState(""),
    [recoverNote, setRecoverNote] = useState(""),
    [recoverEmail, setRecoverEmail] = useState(""),
    [logDate, setLogDate] = useState(""),
    [board, setBoard] = useState("minutes"),
    [picked, setPicked] = useState([]),
    [liftDraft, setLiftDraft] = useState({});
  const version = useRef(0),
    busy = useRef(false),
    profilePhoto = useRef(null);
  const [photoNote, setPhotoNote] = useState("");
  useEffect(() => {
    if (offline) return;
    async function load() {
      const id = version.current;
      if (busy.current || document.hidden) return;
      try {
        const result = await api("state");
        if (id === version.current) {
          if (result) set((prev) => mergeHistory(prev, result));
          else if (!data) set(demo());
          else if (!data.preview) {
            set(demo());
            open("Sign in");
          }
        }
      } catch (error) {
        fail(error.message);
      }
    }
    load();
    if (!data || data.preview) return;
    const interval = setInterval(load, tab === "Chat" && chatId ? 1500 : 4000);
    return () => clearInterval(interval);
  }, [data?.me, data?.preview, tab, chatId]);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    document.body.classList.toggle("chat-mode", tab === "Chat");
    return () => document.body.classList.remove("chat-mode");
  }, [tab]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const sync = () => {
      const keyboard = Math.max(
        0,
        window.innerHeight - viewport.height - viewport.offsetTop,
      );
      document.documentElement.style.setProperty(
        "--vvh",
        Math.round(viewport.height) + "px",
      );
      document.documentElement.style.setProperty(
        "--vv-top",
        Math.round(viewport.offsetTop) + "px",
      );
      document.documentElement.style.setProperty(
        "--keyboard",
        Math.round(keyboard) + "px",
      );
    };
    sync();
    viewport.addEventListener("resize", sync);
    viewport.addEventListener("scroll", sync);
    return () => {
      viewport.removeEventListener("resize", sync);
      viewport.removeEventListener("scroll", sync);
    };
  }, []);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    const receive = (event) => {
      const name = event.data?.tab;
      if (event.data?.type === "open-tab" && tabs[name]) {
        go(name);
        if (event.data.chat)
          setChatId(
            event.data.chat === "squad" ? "squad" : Number(event.data.chat),
          );
        respond(null);
        attach(null);
        open("");
        window.scrollTo(0, 0);
      }
    };
    navigator.serviceWorker.addEventListener("message", receive);
    return () =>
      navigator.serviceWorker.removeEventListener("message", receive);
  }, []);
  const warning = error && (
    <button className="warning" onClick={() => fail("")}>
      {error} ×
    </button>
  );
  if (!data)
    return (
      <section style={{ maxWidth: 480, margin: "12vh auto", width: "92%" }}>
        {brand}
        {error ? (
          <>
            <p style={{ lineHeight: 1.7 }}>{error}</p>
            <button className="primary" onClick={() => location.reload()}>
              Check again
            </button>
          </>
        ) : (
          <p>Connecting…</p>
        )}
      </section>
    );
  const { people, posts, me, preview, postAs } = data;
  const person = (id) => people.find((p) => p.id === id);
  const allowedDelegates = new Set(data.delegatedIds || []);
  const actingAs =
    postAs && allowedDelegates.has(Number(actAs)) && person(Number(actAs))
      ? Number(actAs)
      : me;
  const user = person(me),
    { total, done, pct } = score(user),
    { days, streak } = history(user),
    week = weekStats(user, user.date);
  const member = person(selected) || user;
  const elapsed = Math.floor(
    ((user.elapsed || 0) + (user.timer ? clock - user.timer : 0)) / 1000,
  );
  const missed = people.flatMap((p) => {
    const yesterday = shift(p.date, -1);
    return scheduled(p, yesterday)
      .filter((h) => !(p.logs[yesterday]?.[h.id] >= h.target))
      .map((h) => p.name + " missed " + h.title + " yesterday");
  });
  function navigate(name) {
    go(name);
    if (name !== "Chat") setChatId(null);
    respond(null);
    attach(null);
    open("");
    window.scrollTo(0, 0);
  }
  async function pingTyping(chat, on) {
    if (preview || offline || !chat) return;
    try {
      const result = await api("save", { action: "typing", chat, on });
      if (result) set(result);
    } catch {}
  }
  async function save(b) {
    if (busy.current) return;
    busy.current = true;
    version.current++;
    try {
      if (b.mode && b.action === "auth") {
        if (offline) throw Error("Accounts require the hosted version");
        if (b.mode === "logout") await disablePushDevice(pushRequest);
        if (b.mode === "recover") {
          const next = await api("auth", { ...b, zone });
          setRecoverEmail(b.email || "");
          setRecoverNote(next?.message || "Enter the reset code");
          open("Reset password");
          fail("");
          return true;
        }
        const next = (await api("auth", { ...b, zone })) || demo();
        set(next);
        if (b.mode !== "logout") setSetup(true);
        navigate("Today");
      } else if (b.action === "account-delete") {
        if (offline) throw Error("Accounts require the hosted version");
        await disablePushDevice(pushRequest);
        await api("save", b);
        set(demo());
        navigate("Today");
        fail("");
        open("Sign in");
        return true;
      } else if (preview) {
        const next = structuredClone(data);
        next.chats ??= [];
        next.chatMessages ??= {};
        next.friends ??= [];
        if (b.action === "friend-request") {
          const target = next.people.find((p) => p.id === b.id);
          if (target?.friend === "incoming") {
            target.friend = "friend";
            next.friends = [...new Set([...next.friends, b.id])];
          } else if (target) target.friend = "outgoing";
        } else if (b.action === "friend-accept") {
          const target = next.people.find((p) => p.id === b.id);
          if (target) target.friend = "friend";
          next.friends = [...new Set([...next.friends, b.id])];
        } else if (
          b.action === "friend-decline" ||
          b.action === "friend-remove"
        ) {
          const target = next.people.find((p) => p.id === b.id);
          if (target) target.friend = "none";
          next.friends = next.friends.filter((id) => id !== b.id);
        } else if (b.action === "friend-message") {
          const existing = next.chats.find(
            (chat) =>
              chat.id !== "squad" &&
              chat.members.length === 2 &&
              chat.members.includes(b.id),
          );
          if (existing) next.openChat = existing.id;
          else {
            const id = Date.now();
            next.chats.unshift({
              id,
              name: person(b.id).name.split(" ")[0],
              members: [me, b.id],
              preview: "No messages yet",
              time: Date.now(),
              typing: [],
            });
            next.chatMessages[id] = [];
            next.openChat = id;
          }
        } else if (b.action === "chat-create") {
          const id = Date.now();
          const members = [me, ...(b.members || [])];
          next.chats.unshift({
            id,
            name:
              b.name ||
              members
                .filter((uid) => uid !== me)
                .map((uid) => person(uid).name.split(" ")[0])
                .join(", "),
            members,
            preview: "No messages yet",
            time: Date.now(),
            typing: [],
          });
          next.chatMessages[id] = [];
          next.openChat = id;
        } else if (b.action === "chat-post") {
          const message = {
            id: Date.now(),
            uid: me,
            text: b.text,
            time: Date.now(),
            photo: b.photo,
          };
          next.chatMessages[b.chat] = [
            ...(next.chatMessages[b.chat] || []),
            message,
          ];
          const chat = next.chats.find((c) => c.id === b.chat);
          if (chat) {
            chat.preview = b.text || "Photo";
            chat.time = message.time;
            chat.typing = [];
          }
        } else if (b.action === "typing") {
          const chat = next.chats.find((c) => c.id === b.chat);
          if (chat) chat.typing = [];
        } else if (b.action === "post" || b.action === "nudge") {
          if (b.action === "nudge") {
            b.topic = "Nudge";
            b.text = "nudged " + person(b.id).name + " to check in";
          }
          next.posts.unshift({
            ...b,
            id: Date.now(),
            uid: me,
            time: Date.now(),
          });
          if (b.topic === "Chat") {
            const everyone = next.chats.find((c) => c.id === "squad");
            if (everyone) {
              everyone.preview = b.text || "Photo";
              everyone.time = Date.now();
              everyone.typing = [];
            }
          }
        } else if (b.action === "chat-rename") {
          const chat = next.chats.find((c) => c.id === b.chat);
          if (chat) chat.name = b.name;
        } else if (b.action === "chat-leave") {
          next.chats = next.chats.filter((c) => c.id !== b.chat);
          delete next.chatMessages[b.chat];
        } else if (b.action === "chat-read") {
          const chat = next.chats.find((c) => c.id === b.chat);
          if (chat) chat.unread = 0;
        } else change(next.people[0], b);
        set(next);
        if (next.openChat) {
          go("Chat");
          setChatId(next.openChat);
        }
      } else {
        const next = await api("save", b);
        set((prev) => mergeHistory(prev, next));
        if (next.resetCode)
          setResetNote(
            "Reset code for " +
              (person(next.resetFor)?.name || "member") +
              ": " +
              next.resetCode +
              " · expires in 30 minutes",
          );
        if (next.openChat) {
          go("Chat");
          setChatId(next.openChat);
        }
      }
      fail("");
      if (
        ![
          "timer",
          "log",
          "typing",
          "reset-issue",
          "friend-request",
          "friend-accept",
          "friend-decline",
          "friend-remove",
          "friend-message",
          "chat-unlock",
          "chat-lock",
          "profile-post",
          "profile-post-delete",
          "avatar-photo",
          "avatar-clear",
          "calorie-add",
          "calorie-update",
          "calorie-delete",
          "chat-read",
          "chat-history",
          "chat-rename",
          "chat-leave",
          "steps-import",
        ].includes(b.action) ||
        b.mode === "Finish"
      )
        open("");
      return true;
    } catch (e) {
      fail(e.message);
    } finally {
      busy.current = false;
    }
  }
  async function pushRequest(body) {
    const result = await api("save", body);
    if (result) set(result);
    return result;
  }
  function form(action, fields, submit, extra = {}) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.target);
          const b = { action, ...Object.fromEntries(f), ...extra };
          if (action === "habit") {
            b.target = +b.target;
            b.days = f.getAll("days").join("");
          }
          if (action === "log") b.value = +b.value;
          if (action === "fitness-log") {
            b.minutes = +b.minutes;
            if (b.distance === "") delete b.distance;
            else b.distance = +b.distance;
          }
          save(b);
        }}
      >
        {fields}
        <button className="primary">{submit}</button>
      </form>
    );
  }
  function dialog(title, children) {
    return (
      <div
        className="veil"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) open("");
        }}
      >
        <section className="dialog" role="dialog" aria-label={title}>
          <div className="line">
            <h2>{title}</h2>
            <button aria-label="Close" onClick={() => open("")}>
              <X />
            </button>
          </div>
          {children}
        </section>
      </div>
    );
  }
  function habits(p, training = false, date = p.date, remaining = false) {
    const items = scheduled(p, date).filter(
      (h) =>
        (!training || [1, 5, 6].includes(h.type)) &&
        (!remaining || !((p.logs[date]?.[h.id] || 0) >= h.target)),
    );
    return items.length ? (
      items.map((h) => {
        const Icon = icons[h.type],
          value = p.logs[date]?.[h.id] || 0,
          complete = value >= h.target,
          numeric = numericHabit(h),
          step = habitStep(h);
        return (
          <div
            className={
              numeric && p.id === me ? "habit habit-with-stepper" : "habit"
            }
            key={h.id + date}
          >
            <button
              disabled={p.id !== me}
              onClick={() => {
                select(h);
                setLogDate(date);
                open("Habit");
              }}
            >
              <span className="tile" style={{ "--c": colors[h.type] }}>
                <Icon />
              </span>
              <span>{h.title}</span>
            </button>
            {numeric && p.id === me ? (
              <div className="stepper">
                <button
                  aria-label={"Decrease " + h.title}
                  onClick={() =>
                    save({
                      action: "log",
                      id: h.id,
                      value: Math.max(
                        0,
                        Math.round((value - step) * 100) / 100,
                      ),
                      date,
                    })
                  }
                >
                  <Minus size={16} />
                </button>
                <small>
                  {value.toLocaleString()} / {h.target.toLocaleString()}{" "}
                  {h.unit}
                </small>
                <button
                  aria-label={"Increase " + h.title}
                  onClick={() =>
                    save({
                      action: "log",
                      id: h.id,
                      value: Math.round((value + step) * 100) / 100,
                      date,
                    })
                  }
                >
                  <Plus size={16} />
                </button>
              </div>
            ) : (
              <small>
                {numeric
                  ? value.toLocaleString() +
                    " / " +
                    h.target.toLocaleString() +
                    " " +
                    h.unit
                  : ""}
              </small>
            )}
            <button
              disabled={p.id !== me}
              className={"box " + (complete ? "checked" : "")}
              aria-label={"Toggle " + h.title}
              aria-pressed={complete}
              onClick={() =>
                save({
                  action: "log",
                  id: h.id,
                  value: complete ? 0 : h.target,
                  date,
                })
              }
            >
              {complete && <Check size={17} strokeWidth={3} />}
            </button>
          </div>
        );
      })
    ) : (
      <p>{remaining ? "All done for now." : "Rest day"}</p>
    );
  }
  const squad = (
    <section>
      <div className="line">
        <h2>Everyone</h2>
        <button
          className="link"
          onClick={() =>
            tab === "Today" ? navigate("Squad") : navigate("Chat")
          }
        >
          {tab === "Today" ? "View all" : "Friends"}
          <ChevronRight size={15} />
        </button>
      </div>
      {people.map((p) => (
        <button
          key={p.id}
          className="person"
          onClick={() => {
            select(p.id);
            open("Member");
          }}
        >
          <Avatar p={p} />
          <span>
            {p.name.split(" ")[0]}
            {p.id === me && <small> (You)</small>}
          </span>
          <div className="bar">
            <div style={{ width: score(p).pct + "%" }} />
          </div>
          <b>{score(p).total ? score(p).pct + "%" : "Rest"}</b>
        </button>
      ))}
    </section>
  );
  const ranked = leaderboard(people, user.date, board);
  const fitnessBoard = (
    <section>
      <div className="line">
        <h2>
          <Trophy size={18} /> Weekly board
        </h2>
        <div className="board-toggle">
          <button
            className={board === "minutes" ? "active" : ""}
            onClick={() => setBoard("minutes")}
          >
            Minutes
          </button>
          <button
            className={board === "sessions" ? "active" : ""}
            onClick={() => setBoard("sessions")}
          >
            Sessions
          </button>
        </div>
      </div>
      {ranked.length ? (
        ranked.map((row, i) => {
          const p = person(row.id);
          const max = ranked[0][board] || 1;
          return (
            <div className="leader" key={row.id}>
              <b>{i + 1}</b>
              <Avatar p={p} />
              <span>
                {p.name.split(" ")[0]}
                {p.id === me && <small> (You)</small>}
              </span>
              <div className="bar">
                <div style={{ width: (100 * row[board]) / max + "%" }} />
              </div>
              <b>{board === "minutes" ? row.minutes + "m" : row.sessions}</b>
            </div>
          );
        })
      ) : (
        <p>No public training stats yet.</p>
      )}
      {user.fitnessPrivate && (
        <p className="privacy-note">
          <Lock size={14} /> Your stats stay private and off this board.
        </p>
      )}
    </section>
  );
  const recentSessions = sessionsOf(user)
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : b.id - a.id))
    .slice(0, 8);
  const fitnessTracker = (
    <>
      <section>
        <div className="line">
          <h2>This week</h2>
          <button
            className="link"
            onClick={() =>
              save({
                action: "fitness-privacy",
                private: !user.fitnessPrivate,
              })
            }
          >
            <Lock size={15} />
            {user.fitnessPrivate ? "Make public" : "Keep private"}
          </button>
        </div>
        <div className="fitness-stats">
          <div>
            <small>Sessions</small>
            <b>{week.sessions}</b>
          </div>
          <div>
            <small>Minutes</small>
            <b>{week.minutes}</b>
          </div>
          <div>
            <small>Distance</small>
            <b>{week.distance} km</b>
          </div>
        </div>
        <FitnessChart points={dayMinutes(user, user.date)} />
        <p>
          {user.fitnessPrivate
            ? "Private: only you can see these sessions, and you stay off the squad leaderboard."
            : "Public: everyone can see weekly totals on the leaderboard."}
        </p>
      </section>
      <section>
        <h2>Log a workout</h2>
        <p>Tap a lift icon, then enter sets, reps and weight.</p>
        <div className="lift-grid">
          {lifts.map((lift) => (
            <button
              key={lift.id}
              type="button"
              className={
                "lift-pick" + (picked.includes(lift.id) ? " active" : "")
              }
              aria-pressed={picked.includes(lift.id)}
              onClick={() => {
                setPicked((list) =>
                  list.includes(lift.id)
                    ? list.filter((id) => id !== lift.id)
                    : [...list, lift.id],
                );
                setLiftDraft((draft) =>
                  draft[lift.id]
                    ? draft
                    : { ...draft, [lift.id]: defaultLiftDraft(lift.id) },
                );
              }}
            >
              <LiftIcon id={lift.id} />
              {lift.name}
            </button>
          ))}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!picked.length) return fail("Choose at least one lift");
            const f = new FormData(e.target);
            const ok = await save({
              action: "fitness-log",
              date: f.get("date"),
              minutes: +f.get("minutes"),
              notes: f.get("notes"),
              lifts: picked.map((id) => ({ id, ...liftDraft[id] })),
            });
            if (ok) {
              setPicked([]);
              setLiftDraft({});
              e.target.reset();
            }
          }}
        >
          {picked.map((id) => {
            const lift = liftById(id);
            const draft = liftDraft[id] || defaultLiftDraft(id);
            return (
              <div className="lift-log" key={id}>
                <div className="lift-log-title">
                  <LiftIcon id={id} />
                  <b>{lift.name}</b>
                </div>
                <div className="fitness-fields">
                  <label>
                    Sets
                    <input
                      type="number"
                      min="1"
                      max="20"
                      required
                      value={draft.sets}
                      onChange={(e) =>
                        setLiftDraft((current) => ({
                          ...current,
                          [id]: { ...draft, sets: +e.target.value },
                        }))
                      }
                    />
                  </label>
                  <label>
                    {lift.load === "time" ? "Seconds" : "Reps"}
                    <input
                      type="number"
                      min="1"
                      max="100"
                      required
                      value={draft.reps}
                      onChange={(e) =>
                        setLiftDraft((current) => ({
                          ...current,
                          [id]: { ...draft, reps: +e.target.value },
                        }))
                      }
                    />
                  </label>
                </div>
                {lift.load === "weight" && (
                  <label>
                    Weight kg
                    <input
                      type="number"
                      min="0"
                      max="500"
                      step="0.5"
                      required
                      value={draft.weight}
                      onChange={(e) =>
                        setLiftDraft((current) => ({
                          ...current,
                          [id]: { ...draft, weight: +e.target.value },
                        }))
                      }
                    />
                  </label>
                )}
                {lift.load === "distance" && (
                  <label>
                    Distance km
                    <input
                      type="number"
                      min="0.1"
                      max="500"
                      step="0.1"
                      required
                      value={draft.distance}
                      onChange={(e) =>
                        setLiftDraft((current) => ({
                          ...current,
                          [id]: { ...draft, distance: +e.target.value },
                        }))
                      }
                    />
                  </label>
                )}
              </div>
            );
          })}
          <div className="fitness-fields">
            <label>
              Minutes
              <input
                name="minutes"
                type="number"
                min="1"
                max="600"
                required
                defaultValue="45"
              />
            </label>
            <label>
              Date
              <input
                name="date"
                type="date"
                defaultValue={user.date}
                max={user.date}
                min={user.start}
              />
            </label>
          </div>
          <input name="notes" maxLength="200" placeholder="Notes (optional)" />
          <button className="primary">Save workout</button>
        </form>
      </section>
      <section>
        <h2>Recent workouts</h2>
        {recentSessions.length ? (
          recentSessions.map((session) => (
            <div className="session" key={session.id}>
              <span className="lift-stack">
                {(session.lifts?.length
                  ? session.lifts.slice(0, 3)
                  : [{ id: "bench" }]
                ).map((item) => (
                  <span
                    className="tile"
                    style={{ "--c": "#6ba8ff" }}
                    key={item.id}
                  >
                    <LiftIcon id={item.id} />
                  </span>
                ))}
              </span>
              <div>
                <b>
                  {session.lifts?.length
                    ? session.lifts.map(liftSummary).join(" · ")
                    : session.type + " · " + session.minutes + " min"}
                </b>
                <small>
                  {session.date} · {session.minutes} min
                  {session.notes ? " · " + session.notes : ""}
                </small>
              </div>
              <button
                aria-label="Delete workout"
                onClick={() =>
                  save({ action: "fitness-delete", id: session.id })
                }
              >
                <X size={16} />
              </button>
            </div>
          ))
        ) : (
          <p>Log a workout to start your graph.</p>
        )}
      </section>
      {fitnessBoard}
    </>
  );
  function feed(entries, interactive = false) {
    return entries.length ? (
      entries.map((a) => {
        const minutes = Math.max(0, Math.floor((clock - a.time) / 60000));
        const parent = posts.find((x) => x.id === a.reply);
        return (
          <article key={a.id}>
            <Avatar p={person(a.uid)} />
            <div>
              <b>{person(a.uid).name}</b>{" "}
              <small>
                {a.topic} ·{" "}
                {minutes < 1
                  ? "now"
                  : minutes < 60
                    ? minutes + "m"
                    : minutes < 1440
                      ? Math.floor(minutes / 60) + "h"
                      : Math.floor(minutes / 1440) + "d"}
              </small>
              {parent && <blockquote>{parent.text || "Photo"}</blockquote>}
              <div>{a.text}</div>
              {(a.image || a.photo) && (
                <img
                  alt={a.topic}
                  className="snap"
                  src={
                    a.photo
                      ? "data:image/jpeg;base64," + a.photo
                      : "/api/photo/" + a.id
                  }
                />
              )}{" "}
              {interactive && (
                <button
                  className="link"
                  onClick={() => {
                    respond(a);
                    window.scrollTo(0, 0);
                  }}
                >
                  Reply
                </button>
              )}
            </div>
          </article>
        );
      })
    ) : (
      <p>Nothing shared yet.</p>
    );
  }
  const nav = ([name, Icon]) => (
    <button
      key={name}
      className={tab === name ? "active" : ""}
      onClick={() => navigate(name)}
    >
      <Icon size={20} />
      {name}
    </button>
  );
  const date = new Date(user.date + "T12:00:00").toLocaleDateString("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  const habitButton = (
    <button
      className="link"
      onClick={() => {
        select(null);
        open("Edit");
      }}
    >
      <Plus size={16} />
      Add habit
    </button>
  );
  const timerButton = (
    <button className="link" onClick={() => open("Focus timer")}>
      <Timer size={18} />
      {user.timer ? "Timer running" : "Focus timer"}
    </button>
  );
  const yesterday = shift(user.date, -1);
  const yesterdayOpen = canLogDate(user, yesterday);
  const yesterdayScore = score(user, yesterday);
  const yesterdayButton =
    yesterdayOpen && yesterdayScore.done < yesterdayScore.total ? (
      <button className="link" onClick={() => open("Yesterday")}>
        Log yesterday
      </button>
    ) : null;
  const postsForm = (
    <form
      key={tab}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = e.target;
        const text =
          tab === "Weekly review" && !reply
            ? ["Biggest win", "Lesson", "Next week"]
                .map((k, i) => k + ": " + f.elements[i].value)
                .join("\n")
            : f.message.value.trim();
        if (!text && !photo) return fail("Add a message or photo");
        if (
          await save({
            action: "post",
            topic: tab,
            text,
            photo,
            reply: reply?.id,
            as: actingAs !== me ? actingAs : undefined,
          })
        ) {
          f.reset();
          attach(null);
          respond(null);
        }
      }}
    >
      {reply && (
        <button type="button" onClick={() => respond(null)}>
          Replying to {person(reply.uid).name} <X />
        </button>
      )}
      {postAs && (
        <label className="post-as">
          <span>Post as</span>
          <select
            value={actingAs}
            onChange={(e) => setActAs(Number(e.target.value))}
          >
            {people
              .filter((p) => p.id === me || allowedDelegates.has(p.id))
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.id === me ? " (you)" : ""}
                </option>
              ))}
          </select>
        </label>
      )}
      {tab === "Weekly review" && !reply ? (
        ["Biggest win", "What did you learn?", "Goals for next week"].map(
          (label) => (
            <textarea
              key={label}
              placeholder={label}
              maxLength={440}
              required
            />
          ),
        )
      ) : (
        <textarea
          name="message"
          maxLength={1500}
          placeholder={
            {
              Chat: "Message everyone",
              Meals: "What’s on your plate?",
              Training: "Workout, duration, distance…",
              Dilemmas: "What do you need advice on?",
            }[tab] || "Reply"
          }
        />
      )}
      {photo && (
        <button type="button" onClick={() => attach(null)}>
          <img width="80" src={"data:image/jpeg;base64," + photo} />
          <X />
        </button>
      )}
      <div className="line">
        <label className="link">
          <Camera size={20} /> Add photo
          <input
            hidden
            type="file"
            accept="image/*"
            onChange={async (e) => {
              try {
                attach(await compress(e.target.files[0]));
              } catch {
                fail("Choose a supported image");
              }
            }}
          />
        </label>
        <button className="primary">
          <Send size={17} />
          Send
        </button>
      </div>
    </form>
  );
  return (
    <>
      <aside className="sidebar">
        {brand}
        <nav>{Object.entries(tabs).map(nav)}</nav>
        <button className="profile" onClick={() => open("Profile")}>
          <Avatar p={user} />
          <span>
            {user.name}
            <small>{preview ? "Demo profile" : "Profile"}</small>
          </span>
        </button>
      </aside>
      <main className={tab === "Chat" ? "chat-screen" : ""}>
        <header>
          {brand}
          <span className="header-date">
            <CalendarDays size={16} />
            {date}
          </span>
          <div className="actions">
            {preview && (
              <>
                <button
                  className="primary"
                  onClick={() => open(offline ? "Create account" : "Sign in")}
                >
                  {offline ? "Demo" : "Sign in"}
                </button>
                {!offline && (
                  <button
                    className="link"
                    onClick={() => open("Create account")}
                  >
                    Sign up
                  </button>
                )}
              </>
            )}
            <button aria-label="Notifications" onClick={() => open("Activity")}>
              <Bell size={21} />
              {missed.length > 0 && <em>{missed.length}</em>}
            </button>
            <button aria-label="Profile" onClick={() => open("Profile")}>
              <Avatar p={user} />
            </button>
          </div>
        </header>
        {tab !== "Chat" && (
          <div className="heading">
            <h1>
              {tab}
              <em>.</em>
            </h1>
            {!["Journal", "Body composition", "Finance"].includes(tab) && (
              <button className="primary" onClick={() => open("Check in")}>
                <Plus />
                Check in
              </button>
            )}
          </div>
        )}
        {!preview && setup && tab !== "Chat" && (
          <section className="setup">
            <div className="line">
              <h2>Set up this phone</h2>
              <button
                className="link"
                onClick={() => {
                  localStorage.setItem("lockin-setup", "1");
                  setSetup(false);
                }}
              >
                Done
              </button>
            </div>
            <p>
              {ios() && !standalone()
                ? "On iPhone, tap Share, then Add to Home Screen. Open Lock In from that icon, then enable notifications."
                : standalone()
                  ? "You’re in the installed app. Turn on notifications so squad posts and reminders can reach you."
                  : "Install Lock In to your Home Screen, then enable notifications for posts, nudges and daily reminders."}
            </p>
            <button className="primary" onClick={() => open("Activity")}>
              Enable notifications
            </button>
          </section>
        )}
        {tab === "Today" && (
          <>
            <div className="hero">
              <div className="ring" style={{ "--pct": pct + "%" }}>
                <div>
                  {pct}
                  <sub>%</sub>
                </div>
              </div>
              <div>
                <span className="eyebrow">Daily progress</span>
                <h3>
                  {done} of {total} habits
                </h3>
                <div className="streak">
                  <Flame size={18} fill="#ff984c" />
                  {streak} day streak
                </div>
              </div>
            </div>
            <div className="grid">
              <section>
                <div className="line">
                  <h2>Today’s habits</h2>
                  {habitButton}
                </div>
                {habits(user)}
                <div className="line habit-actions">
                  {timerButton}
                  {yesterdayButton}
                  <button onClick={() => open("Schedule")}>
                    Manage schedule
                  </button>
                </div>
              </section>
              <div className="stack">
                {squad}
                <section>
                  <div className="line">
                    <h2>Everyone chat</h2>
                    <button
                      aria-label="Open chat"
                      onClick={() => navigate("Chat")}
                    >
                      <ArrowUpRight size={20} />
                    </button>
                  </div>
                  {(data.chats || [])
                    .filter((c) => c.typing?.length)
                    .slice(0, 1)
                    .map((c) => (
                      <div className="typing-preview" key={c.id}>
                        {c.typing.map((id) => (
                          <Avatar key={id} p={person(id)} />
                        ))}
                        <small>typing…</small>
                      </div>
                    ))}
                  {feed(posts.filter((x) => x.topic === "Chat").slice(0, 3))}
                </section>
              </div>
            </div>
          </>
        )}
        {tab === "Squad" && (
          <div className="grid">
            {squad}
            <div className="stack">
              {fitnessBoard}
              <section>
                <h2>Recent activity</h2>
                {feed(posts.filter((a) => a.topic !== "Profile").slice(0, 8))}
              </section>
            </div>
          </div>
        )}
        {tab === "Progress" && (
          <section>
            <div className="line">
              <h2>Six-month goal</h2>
              <button onClick={() => open("Profile")}>
                <Pencil />
              </button>
            </div>
            <p>{user.goal || "Set your goal in Profile"}</p>
            <p>
              1 Jan – 30 Jun 2027 ·{" "}
              {Math.max(
                0,
                Math.min(
                  181,
                  1 +
                    (Date.parse(user.date) - Date.parse("2027-01-01")) /
                      86400000,
                ),
              )}{" "}
              / 181 days
            </p>
            <h2>{streak} day streak</h2>
            <details className="steps-import">
              <summary>Import steps</summary>
              <p>Enter one day per line as date, steps.</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const rows = e.target.rows.value
                    .split(/\n+/)
                    .map((line) => line.trim())
                    .filter(Boolean)
                    .map((line) => {
                      const [date, steps] = line.split(/[,\s]+/);
                      return { date, steps: Number(steps) };
                    });
                  save({ action: "steps-import", rows });
                }}
              >
                <textarea
                  aria-label="Dates and step counts"
                  name="rows"
                  rows="4"
                  placeholder={user.date + ", 8421"}
                />
                <button className="primary">Import steps</button>
              </form>
            </details>
            {days
              .filter((d) => d.total)
              .map((d) => (
                <div className="person" key={d.date}>
                  {d.date}
                  <div className="bar">
                    <div style={{ width: d.pct + "%" }} />
                  </div>
                  {d.done}/{d.total} · {d.pct}%
                </div>
              ))}
            <div className="line">
              <h2>Training minutes</h2>
              <button className="link" onClick={() => navigate("Training")}>
                Open tracker
                <ChevronRight size={15} />
              </button>
            </div>
            <FitnessChart points={dayMinutes(user, user.date)} />
            <p>
              {week.sessions} sessions · {week.minutes} min this week
              {week.distance ? " · " + week.distance + " km" : ""}
            </p>
          </section>
        )}
        {tab === "Chat" && (
          <ChatApp
            data={data}
            user={user}
            me={me}
            person={person}
            Avatar={Avatar}
            chatId={chatId}
            setChatId={setChatId}
            save={save}
            photo={photo}
            attach={attach}
            fail={fail}
            pingTyping={pingTyping}
            clock={clock}
            preview={preview}
            postAs={postAs}
            actingAs={actingAs}
            setActAs={setActAs}
            reply={reply}
            respond={respond}
            compress={compress}
            viewProfile={(id) => {
              select(id);
              open("Member");
            }}
          />
        )}
        {tab === "Training" && (
          <div className="grid">
            <div className="stack">{fitnessTracker}</div>
            <section>
              <h2>Training habits</h2>
              {habits(user, true)}
              {postsForm}
              {feed(
                posts.filter((a) => a.topic === tab),
                true,
              )}
            </section>
          </div>
        )}
        {tab === "Journal" && (
          <Journal
            key={me}
            request={api}
            user={user}
            preview={preview}
            signIn={() => open("Sign in")}
          />
        )}
        {tab === "Body composition" &&
          (preview ? (
            <TrackerSignIn heading={tab} signIn={() => open("Sign in")} />
          ) : (
            <BodyComposition key={me} request={api} user={user} />
          ))}
        {tab === "Finance" &&
          (preview ? (
            <TrackerSignIn heading={tab} signIn={() => open("Sign in")} />
          ) : (
            <Finance key={me} request={api} user={user} />
          ))}
        {tab === "Meals" && <CalorieLog user={user} save={save} />}
        {topics.includes(tab) && tab !== "Chat" && tab !== "Training" && (
          <section>
            {tab === "Meals" && (
              <div className="line">
                <h2>Meal snaps</h2>
              </div>
            )}
            {postsForm}
            {feed(
              posts.filter((a) => a.topic === tab),
              true,
            )}
          </section>
        )}
      </main>
      <footer>
        {Object.entries(tabs).slice(0, 4).map(nav)}
        <button onClick={() => open("More")}>
          <Menu size={20} />
          More
        </button>
      </footer>
      {modal === "More" &&
        dialog("More", Object.entries(tabs).slice(4).map(nav))}
      {modal === "Activity" &&
        dialog(
          "Activity",
          <>
            <PushSettings
              push={data.push}
              preview={preview}
              request={pushRequest}
            />
            {missed.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
            {feed(posts.filter((a) => a.topic !== "Profile"))}
          </>,
        )}
      {modal === "Member" &&
        dialog(
          member.name,
          <>
            <div className="profile-hero">
              <Avatar p={member} />
              <div>
                <b>{member.name}</b>
                <small>{member.active ? "Active now" : "Offline"}</small>
              </div>
            </div>
            {member.goal && <p>{member.goal}</p>}
            {member.fitnessHidden ||
            (member.fitnessPrivate && member.id !== me) ? (
              <p>Fitness stats are private.</p>
            ) : (
              <p>
                This week · {weekStats(member, member.date).sessions} sessions ·{" "}
                {weekStats(member, member.date).minutes} min
                {weekStats(member, member.date).distance
                  ? " · " + weekStats(member, member.date).distance + " km"
                  : ""}
                {member.fitnessPrivate ? " · Hidden from leaderboard" : ""}
              </p>
            )}
            {habits(member)}
            {member.id !== me && (
              <>
                {member.friend === "friend" ? (
                  <>
                    <button
                      className="primary"
                      onClick={() =>
                        save({ action: "friend-message", id: member.id })
                      }
                    >
                      Message
                    </button>
                    <button
                      onClick={() =>
                        save({ action: "friend-remove", id: member.id })
                      }
                    >
                      Remove friend
                    </button>
                  </>
                ) : member.friend === "incoming" ? (
                  <button
                    className="primary"
                    onClick={() =>
                      save({ action: "friend-accept", id: member.id })
                    }
                  >
                    Accept friend request
                  </button>
                ) : member.friend === "outgoing" ? (
                  <p>Friend request sent</p>
                ) : (
                  <button
                    onClick={() =>
                      save({ action: "friend-request", id: member.id })
                    }
                  >
                    Add friend
                  </button>
                )}
                <button
                  className="primary"
                  onClick={() => save({ action: "nudge", id: member.id })}
                >
                  Send nudge
                </button>
              </>
            )}
            {member.id === me && !preview && (
              <form
                className="profile-post"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const text = e.target.message.value.trim();
                  if (!text && !photo) return fail("Add a message or photo");
                  if (
                    await save({
                      action: "profile-post",
                      text,
                      photo,
                    })
                  ) {
                    e.target.reset();
                    attach(null);
                  }
                }}
              >
                <textarea
                  name="message"
                  maxLength={1500}
                  placeholder="Post to your profile"
                />
                {photo && (
                  <button type="button" onClick={() => attach(null)}>
                    <img width="80" src={"data:image/jpeg;base64," + photo} />
                    <X />
                  </button>
                )}
                <div className="line">
                  <label className="link">
                    <Camera size={18} /> Add photo
                    <input
                      hidden
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        try {
                          attach(await compress(e.target.files[0]));
                        } catch {
                          fail("Choose a supported image");
                        }
                      }}
                    />
                  </label>
                  <button className="primary">Post</button>
                </div>
              </form>
            )}
            <h3>Posts</h3>
            {feed(
              posts.filter((a) => a.topic === "Profile" && a.uid === member.id),
            )}
            {member.id === me &&
              posts
                .filter((a) => a.topic === "Profile" && a.uid === me)
                .map((a) => (
                  <button
                    key={"del-" + a.id}
                    className="link"
                    onClick={() =>
                      save({ action: "profile-post-delete", id: a.id })
                    }
                  >
                    Delete post
                  </button>
                ))}
          </>,
        )}
      {[
        "Create account",
        "Sign in",
        "Reset password",
        "Recover account",
      ].includes(modal) &&
        dialog(
          modal,
          offline ? (
            <p>Accounts are available on the server version.</p>
          ) : (
            <>
              {modal === "Recover account"
                ? form(
                    "auth",
                    <input
                      type="email"
                      required
                      name="email"
                      placeholder="Email"
                      defaultValue={recoverEmail}
                    />,
                    "Send reset code",
                    { mode: "recover" },
                  )
                : form(
                    "auth",
                    <>
                      {modal === "Create account" && (
                        <>
                          <input
                            name="name"
                            required
                            placeholder="Display name"
                          />
                          <input
                            name="invite"
                            type="password"
                            placeholder="Squad signup code"
                          />
                        </>
                      )}
                      <input
                        type="email"
                        required
                        name="email"
                        placeholder="Email"
                        defaultValue={
                          modal === "Reset password" ? recoverEmail : ""
                        }
                      />
                      {modal === "Reset password" && (
                        <input name="code" required placeholder="Reset code" />
                      )}
                      <input
                        type="password"
                        required
                        minLength="8"
                        name="password"
                        placeholder={
                          modal === "Reset password"
                            ? "New password • 8+ characters"
                            : "Password • 8+ characters"
                        }
                      />
                    </>,
                    modal === "Reset password" ? "Save new password" : modal,
                    {
                      mode:
                        modal === "Sign in"
                          ? "login"
                          : modal === "Reset password"
                            ? "reset"
                            : "register",
                    },
                  )}
              {modal === "Reset password" && recoverNote && (
                <p>{recoverNote}</p>
              )}
              {modal === "Sign in" && (
                <button onClick={() => open("Recover account")}>
                  Forgot password
                </button>
              )}
              {modal === "Recover account" && (
                <button onClick={() => open("Reset password")}>
                  I already have a code
                </button>
              )}
              <button
                onClick={() =>
                  open(modal === "Sign in" ? "Create account" : "Sign in")
                }
              >
                {modal === "Sign in" ? "Create account" : "Sign in"}
              </button>
            </>
          ),
        )}
      {modal === "Profile" &&
        dialog(
          "Profile",
          <>
            {!preview && (
              <div className="profile-photo-edit">
                <button
                  type="button"
                  className="profile-photo-button"
                  aria-label="Update profile picture"
                  onClick={() => profilePhoto.current?.click()}
                >
                  <Avatar p={user} />
                </button>
                <div className="profile-photo-actions">
                  <button
                    type="button"
                    className="primary"
                    onClick={() => profilePhoto.current?.click()}
                  >
                    <Camera size={18} />
                    {user.photo ? "Update picture" : "Add picture"}
                  </button>
                  <input
                    ref={profilePhoto}
                    className="photo-file"
                    type="file"
                    accept="image/*"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      if (!file) return;
                      setPhotoNote("Updating picture…");
                      try {
                        const next = await compress(file);
                        const ok = await save({
                          action: "avatar-photo",
                          photo: next,
                        });
                        setPhotoNote(
                          ok
                            ? "Profile picture updated."
                            : "Try updating again.",
                        );
                      } catch (err) {
                        setPhotoNote("");
                        fail(err?.message || "Choose a supported image");
                      }
                    }}
                  />
                  {user.photo && (
                    <button
                      type="button"
                      className="link"
                      onClick={async () => {
                        const ok = await save({ action: "avatar-clear" });
                        setPhotoNote(ok ? "Profile picture removed." : "");
                      }}
                    >
                      Remove picture
                    </button>
                  )}
                  {photoNote && <small>{photoNote}</small>}
                </div>
              </div>
            )}
            {form(
              "profile",
              <>
                <input name="name" defaultValue={user.name} required />
                <textarea
                  name="goal"
                  placeholder="Six-month goal"
                  defaultValue={user.goal}
                />
                <div className="avatar-pick">
                  {(data.avatars || ["🔥", "💪", "🏃", "🧠", "🌙", "⭐"]).map(
                    (emoji) => (
                      <label key={emoji}>
                        <input
                          type="radio"
                          name="avatar"
                          value={emoji}
                          defaultChecked={user.avatar === emoji}
                        />
                        {emoji}
                      </label>
                    ),
                  )}
                </div>
              </>,
              "Save changes",
            )}
            {!preview ? (
              <>
                <p>
                  {(data.friends || []).length} friend
                  {(data.friends || []).length === 1 ? "" : "s"}
                </p>
                <button className="link" onClick={() => navigate("Chat")}>
                  Open friends and messages
                </button>
                {postAs && (
                  <div className="chat-access">
                    <h3>View other chats</h3>
                    {!data.chatUnlocked ? (
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          if (
                            await save({
                              action: "chat-unlock",
                              password: chatPass,
                            })
                          )
                            setChatPass("");
                        }}
                      >
                        <input
                          type="password"
                          value={chatPass}
                          onChange={(e) => setChatPass(e.target.value)}
                          placeholder="Password"
                          autoComplete="off"
                        />
                        <button className="primary">Unlock chats</button>
                      </form>
                    ) : (
                      <>
                        <label>
                          View chats as
                          <select
                            value={data.viewAs || ""}
                            onChange={async (e) => {
                              const id = Number(e.target.value) || 0;
                              if (await save({ action: "chat-view", id })) {
                                open("");
                                navigate("Chat");
                                setChatId(null);
                              }
                            }}
                          >
                            <option value="">Your own chats</option>
                            {people
                              .filter((p) => allowedDelegates.has(p.id))
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                          </select>
                        </label>
                        <button onClick={() => save({ action: "chat-lock" })}>
                          Lock chat access
                        </button>
                      </>
                    )}
                  </div>
                )}
                {postAs &&
                  people
                    .filter((p) => allowedDelegates.has(p.id))
                    .map((p) => (
                      <button
                        key={p.id}
                        onClick={() =>
                          save({ action: "reset-issue", id: p.id })
                        }
                      >
                        Issue reset code for {p.name.split(" ")[0]}
                      </button>
                    ))}
                {resetNote && <p>{resetNote}</p>}
                <button
                  onClick={() => save({ action: "auth", mode: "logout" })}
                >
                  Sign out
                </button>
                <form
                  className="account-delete"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.target);
                    save({
                      action: "account-delete",
                      password: f.get("password"),
                      confirm: f.get("confirm"),
                    });
                  }}
                >
                  <h3>Delete account</h3>
                  <p>
                    This removes your login, habits, posts, and private chats.
                    Type DELETE and enter your password.
                  </p>
                  <input
                    name="confirm"
                    required
                    placeholder="Type DELETE"
                    autoComplete="off"
                  />
                  <input
                    type="password"
                    name="password"
                    required
                    minLength="8"
                    placeholder="Password"
                  />
                  <button>Delete account</button>
                </form>
              </>
            ) : (
              <button className="primary" onClick={() => open("Sign in")}>
                Sign in
              </button>
            )}
          </>,
        )}
      {modal === "Check in" &&
        dialog(
          "Check in",
          <>
            <div className="line">
              {timerButton}
              <button className="link" onClick={() => navigate("Meals")}>
                <Camera size={18} />
                Meal snap
              </button>
            </div>
            {habits(user, false, user.date, true)}
            {yesterdayButton}
          </>,
        )}
      {modal === "Yesterday" &&
        dialog(
          "Yesterday’s habits",
          yesterdayOpen ? (
            <>
              <p>
                Log unfinished habits until 10 a.m. in your account’s timezone.
              </p>
              {habits(user, false, yesterday, true)}
            </>
          ) : (
            <p>Yesterday’s logging window closed at 10 a.m.</p>
          ),
        )}
      {modal === "Focus timer" &&
        dialog(
          modal,
          <>
            <h1>
              {[
                Math.floor(elapsed / 3600),
                Math.floor(elapsed / 60) % 60,
                elapsed % 60,
              ]
                .map((n) => String(n).padStart(2, "0"))
                .join(":")}
            </h1>
            {[user.timer ? "Pause" : "Start", "Finish"].map((mode) => (
              <button
                key={mode}
                className="primary"
                disabled={mode === "Finish" && !elapsed}
                onClick={() => save({ action: "timer", mode })}
              >
                {mode}
              </button>
            ))}
          </>,
        )}
      {modal === "Schedule" &&
        dialog(
          modal,
          user.habits
            .filter((h) => !h.end)
            .map((h) => (
              <button
                key={h.id}
                onClick={() => {
                  select(h);
                  open("Edit");
                }}
              >
                {h.title} <Pencil size={16} />
              </button>
            )),
        )}
      {modal === "Habit" &&
        dialog(
          selected.title,
          <>
            {form(
              "log",
              <label>
                Total today ({selected.unit || "times"})
                <input
                  type="number"
                  required
                  name="value"
                  min="0"
                  step="any"
                  defaultValue={
                    user.logs[logDate || user.date]?.[selected.id] || 0
                  }
                />
              </label>,
              "Save progress",
              { id: selected.id, date: logDate || user.date },
            )}
            <button onClick={() => open("Edit")}>Edit habit</button>
          </>,
        )}
      {modal === "Edit" &&
        dialog(
          selected ? "Edit habit" : "New habit",
          <>
            {form(
              "habit",
              <>
                <input
                  required
                  name="title"
                  defaultValue={selected?.title}
                  placeholder="Habit name"
                />
                <label>
                  Daily target
                  <input
                    name="target"
                    required
                    type="number"
                    step="any"
                    min=".001"
                    defaultValue={selected?.target || 1}
                  />
                </label>
                <input
                  name="unit"
                  placeholder="Unit (optional)"
                  defaultValue={selected?.unit}
                />
                <div className="line">
                  {Array.from("SMTWTFS").map((letter, i) => (
                    <label key={i}>
                      {letter}
                      <input
                        type="checkbox"
                        name="days"
                        value={i}
                        defaultChecked={!selected || selected.days.includes(i)}
                      />
                    </label>
                  ))}
                </div>
              </>,
              "Save habit",
              { id: selected?.id },
            )}
            {selected && (
              <button
                onClick={() => save({ action: "archive", id: selected.id })}
              >
                Archive habit
              </button>
            )}
          </>,
        )}
      {warning}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
