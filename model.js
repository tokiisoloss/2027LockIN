export const topics = [
  "Chat",
  "Meals",
  "Training",
  "Dilemmas",
  "Weekly review",
];
export const defaults = [
  ["Gym session", 1, ""],
  ["Deep work", 240, "min"],
  ["Stick to diet", 1, ""],
  ["Water", 3, "L"],
  ["Daily steps", 10000, "steps"],
  ["Cardio", 30, "min"],
  ["Read", 20, "min"],
  ["Sleep", 8, "hrs"],
];
export function day(zone, offset = 0) {
  return shift(
    new Date().toLocaleDateString("sv-SE", { timeZone: zone }),
    offset,
  );
}
export function shift(date, offset) {
  return new Date(Date.parse(date) + 86400000 * offset)
    .toISOString()
    .slice(0, 10);
}
export function scheduled(p, date = p.date) {
  return p.habits.filter(
    (h) =>
      h.start <= date &&
      (!h.end || date < h.end) &&
      h.days.includes(new Date(date).getUTCDay()),
  );
}
export function score(p, date = p.date) {
  const list = scheduled(p, date),
    done = list.filter((h) => p.logs[date]?.[h.id] >= h.target).length;
  return {
    done,
    total: list.length,
    pct: list.length ? Math.round((100 * done) / list.length) : 0,
  };
}
export function profile(name, zone, offset = 0) {
  const start = day(zone, offset);
  return {
    name,
    zone,
    start,
    goal: "",
    logs: {},
    habits: defaults.map(([title, target, unit], i) => ({
      id: i + 1,
      title,
      target,
      unit,
      start,
      days: "0123456",
      type: i + 1,
    })),
  };
}
export function demo() {
  const people = ["Alex Morgan", "Marcus Cole", "Josh Lee", "Sam Hayes"].map(
    (name, i) => {
      const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const p = { ...profile(name, zone, -16), id: i + 1, date: day(zone) };
      for (let d = 0; d <= 16; d++) {
        let n = d ? (d <= 12 ? 8 : 6) : [5, 7, 4, 3][i];
        p.logs[day(zone, -d)] = Object.fromEntries(
          p.habits.slice(0, n).map((h) => [h.id, h.target]),
        );
      }
      return p;
    },
  );
  const posts = [
    "Gym done. Who’s in for cardio tonight?",
    "Count me in for six.",
    "Just finished my deep work block.",
  ]
    .map((text, i) => ({
      id: i + 1,
      uid: i + 2,
      topic: "Chat",
      text,
      time: Date.now() - (24 - 10 * i) * 60000,
    }))
    .reverse();
  return { people, me: 1, posts, preview: true };
}
export function check(ok, message = "Check your entry") {
  if (!ok) throw Error(message);
}
export function clean(value, max = 80) {
  check(typeof value === "string" && value.trim() && value.length <= max);
  return value.trim();
}
export function change(p, b) {
  const today = day(p.zone);
  const h = p.habits.find((x) => x.id === b.id && !x.end);
  const logs = (p.logs[today] ??= {});
  if (b.action === "profile") {
    p.name = clean(b.name, 32);
    p.goal = b.goal ? clean(b.goal, 300) : "";
  } else if (b.action === "habit") {
    check(
      Number.isFinite(b.target) &&
        b.target > 0 &&
        b.target <= 1000000 &&
        /^[0-6]{1,7}$/.test(b.days),
      "Choose a target and at least one day",
    );
    if (b.id) check(h);
    const id = p.habits.length + 1;
    const next = {
      id,
      title: clean(b.title),
      unit: b.unit ? clean(b.unit, 15) : "",
      target: b.target,
      days: b.days,
      start: today,
      type: h?.type || 0,
    };
    if (h) {
      h.end = today;
      logs[id] = logs[h.id] || 0;
    }
    p.habits.push(next);
  } else if (b.action === "archive") {
    check(h);
    h.end = today;
  } else if (b.action === "log") {
    check(
      h && scheduled(p, today).includes(h) && b.date === today,
      "Refresh for today’s habits",
    );
    check(Number.isFinite(b.value) && b.value >= 0 && b.value <= 1e7);
    logs[h.id] = b.value;
  } else if (b.action === "timer") {
    if (b.mode === "Start" && !p.timer) p.timer = Date.now();
    else if (p.timer) {
      p.elapsed = (p.elapsed || 0) + Date.now() - p.timer;
      p.timer = null;
    }
    if (b.mode === "Finish") {
      const work = scheduled(p, today).find(
        (x) => x.type === 2 && x.unit === "min",
      );
      check(work, "Schedule Deep work in minutes for today first");
      logs[work.id] =
        (logs[work.id] || 0) + Math.round((p.elapsed || 0) / 600) / 100;
      p.elapsed = 0;
    }
  } else check(false);
}
