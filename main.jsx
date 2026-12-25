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
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource/barlow-condensed/latin-800-italic.css";
import { demo, topics, score, shift, scheduled, change, day } from "./model";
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
    <b className="avatar" style={{ "--c": colors[((p.id - 1) % 4) + 1] }}>
      {p.name
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0])}
    </b>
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
  const img = await createImageBitmap(file);
  const canvas = document.createElement("canvas"),
    ratio = Math.min(1, 1200 / Math.max(img.width, img.height));
  canvas.width = img.width * ratio;
  canvas.height = img.height * ratio;
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
}
function App() {
  const [data, set] = useState(offline ? demo : null),
    [tab, go] = useState("Today"),
    [modal, open] = useState(""),
    [error, fail] = useState(""),
    [selected, select] = useState(),
    [reply, respond] = useState(null),
    [clock, tick] = useState(Date.now()),
    [photo, attach] = useState(null);
  const version = useRef(0),
    busy = useRef(false);
  useEffect(() => {
    if (offline) return;
    async function load() {
      const id = version.current;
      if (busy.current || document.hidden) return;
      try {
        const result = await api("state");
        if (id === version.current) {
          if (result) set(result);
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
    const interval = setInterval(load, 4000);
    return () => clearInterval(interval);
  }, [data?.me, data?.preview]);
  useEffect(() => {
    const id = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(id);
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
          <p>Connecting to your squad…</p>
        )}
      </section>
    );
  const { people, posts, me, invite, preview } = data;
  const person = (id) => people.find((p) => p.id === id);
  const user = person(me),
    { total, done, pct } = score(user),
    { days, streak } = history(user);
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
    respond(null);
    attach(null);
    open("");
    window.scrollTo(0, 0);
  }
  async function save(b) {
    if (busy.current) return;
    busy.current = true;
    version.current++;
    try {
      if (b.mode && b.action === "auth") {
        if (offline) throw Error("Accounts require the hosted version");
        set((await api("auth", { ...b, zone })) || demo());
        navigate("Today");
      } else if (preview) {
        const next = structuredClone(data);
        if (b.action === "post" || b.action === "nudge") {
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
        } else change(next.people[0], b);
        set(next);
      } else set(await api("save", b));
      fail("");
      if (b.action !== "timer" || b.mode === "Finish") open("");
      return true;
    } catch (e) {
      fail(e.message);
    } finally {
      busy.current = false;
    }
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
  function habits(p, training = false) {
    const items = scheduled(p).filter(
      (h) => !training || [1, 5, 6].includes(h.type),
    );
    return items.length ? (
      items.map((h) => {
        const Icon = icons[h.type],
          value = p.logs[p.date]?.[h.id] || 0,
          complete = value >= h.target;
        return (
          <div className="habit" key={h.id}>
            <button
              disabled={p.id !== me}
              onClick={() => {
                select(h);
                open("Habit");
              }}
            >
              <span className="tile" style={{ "--c": colors[h.type] }}>
                <Icon />
              </span>
              {h.title}
            </button>
            <small>
              {h.unit || h.target !== 1
                ? value.toLocaleString() +
                  " / " +
                  h.target.toLocaleString() +
                  " " +
                  h.unit
                : ""}
            </small>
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
                  date: p.date,
                })
              }
            >
              {complete && <Check size={17} strokeWidth={3} />}
            </button>
          </div>
        );
      })
    ) : (
      <p>Rest day</p>
    );
  }
  const squad = (
    <section>
      <div className="line">
        <h2>Squad status</h2>
        <button
          className="link"
          onClick={() =>
            tab === "Today" ? navigate("Squad") : open("Profile")
          }
        >
          {tab === "Today" ? "View squad" : "Invite"}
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
              Chat: "Message the squad",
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
      <aside>
        {brand}
        <nav>{Object.entries(tabs).map(nav)}</nav>
        <button className="profile" onClick={() => open("Profile")}>
          <Avatar p={user} />
          <span>
            {user.name}
            <small>{preview ? "Demo profile" : "Profile & invite"}</small>
          </span>
        </button>
      </aside>
      <main>
        <header>
          {brand}
          <span>
            <CalendarDays size={16} />
            {date}
          </span>
          <div className="actions">
            {preview && (
              <button className="link" onClick={() => open("Create account")}>
                {offline ? "Demo" : "Demo · Sign up"}
              </button>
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
        <div className="heading">
          <h1>
            {tab}
            <em>.</em>
          </h1>
          <button className="primary" onClick={() => open("Check in")}>
            <Plus />
            Check in
          </button>
        </div>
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
                <div className="line">
                  {timerButton}
                  <button onClick={() => open("Schedule")}>
                    Manage schedule
                  </button>
                </div>
              </section>
              <div className="stack">
                {squad}
                <section>
                  <div className="line">
                    <h2>Squad chat</h2>
                    <button
                      aria-label="Open chat"
                      onClick={() => navigate("Chat")}
                    >
                      <ArrowUpRight size={20} />
                    </button>
                  </div>
                  {feed(posts.filter((x) => x.topic === "Chat").slice(0, 3))}
                </section>
              </div>
            </div>
          </>
        )}
        {tab === "Squad" && (
          <div className="grid">
            {squad}
            <section>
              <h2>Recent activity</h2>
              {feed(posts.slice(0, 8))}
            </section>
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
          </section>
        )}
        {topics.includes(tab) && (
          <section>
            {tab === "Training" && habits(user, true)}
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
            {missed.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
            {feed(posts)}
          </>,
        )}
      {modal === "Member" &&
        dialog(
          member.name,
          <>
            {member.goal && <p>{member.goal}</p>}
            {habits(member)}
            {member.id !== me && (
              <button
                className="primary"
                onClick={() => save({ action: "nudge", id: member.id })}
              >
                Send nudge
              </button>
            )}
          </>,
        )}
      {["Create account", "Sign in"].includes(modal) &&
        dialog(
          modal,
          offline ? (
            <p>Accounts are available on the server version.</p>
          ) : (
            <>
              {form(
                "auth",
                <>
                  {modal === "Create account" && (
                    <>
                      <input name="name" required placeholder="Display name" />
                      <input name="invite" placeholder="Setup or invite code" />
                    </>
                  )}
                  <input
                    type="email"
                    required
                    name="email"
                    placeholder="Email"
                  />
                  <input
                    type="password"
                    required
                    minLength="8"
                    name="password"
                    placeholder="Password • 8+ characters"
                  />
                </>,
                modal,
                { mode: modal === "Sign in" ? "login" : "register" },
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
            {form(
              "profile",
              <>
                <input name="name" defaultValue={user.name} required />
                <textarea
                  name="goal"
                  placeholder="Six-month goal"
                  defaultValue={user.goal}
                />
              </>,
              "Save changes",
            )}
            {invite ? (
              <>
                <p>Squad invite code · {invite}</p>
                <button
                  onClick={() => save({ action: "auth", mode: "logout" })}
                >
                  Sign out
                </button>
              </>
            ) : (
              <button onClick={() => open("Sign in")}>Sign in</button>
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
            {habits(user)}
          </>,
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
                  defaultValue={user.logs[user.date]?.[selected.id] || 0}
                />
              </label>,
              "Save progress",
              { id: selected.id, date: user.date },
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
