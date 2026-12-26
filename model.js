import { foodById, portionKcal } from "./foods.js";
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
export function hour(zone) {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date()),
  );
}
export function canLogDate(p, date) {
  const today = day(p.zone);
  if (date === today) return true;
  return date === day(p.zone, -1) && hour(p.zone) < 10;
}
export function numericHabit(h) {
  return Boolean(h.unit) || h.target !== 1;
}
export function habitStep(h) {
  if (h.unit === "steps") return 500;
  if (h.unit === "L") return 0.5;
  if (h.unit === "min") return 5;
  if (h.unit === "hrs") return 0.5;
  return h.target >= 100 ? 10 : 1;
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
export const fitnessTypes = [
  "Gym",
  "Cardio",
  "Run",
  "Walk",
  "Sport",
  "Mobility",
  "Other",
];
export const lifts = [
  { id: "bench", name: "Bench press", load: "weight" },
  { id: "squat", name: "Squat", load: "weight" },
  { id: "deadlift", name: "Deadlift", load: "weight" },
  { id: "ohp", name: "Overhead press", load: "weight" },
  { id: "row", name: "Barbell row", load: "weight" },
  { id: "pullup", name: "Pull-up", load: "weight" },
  { id: "pulldown", name: "Lat pulldown", load: "weight" },
  { id: "lunge", name: "Lunge", load: "weight" },
  { id: "legpress", name: "Leg press", load: "weight" },
  { id: "hipthrust", name: "Hip thrust", load: "weight" },
  { id: "curl", name: "Bicep curl", load: "weight" },
  { id: "pushdown", name: "Tricep pushdown", load: "weight" },
  { id: "lateral", name: "Lateral raise", load: "weight" },
  { id: "plank", name: "Plank", load: "time" },
  { id: "run", name: "Run", load: "distance" },
  { id: "bike", name: "Bike", load: "distance" },
  { id: "walk", name: "Walk", load: "distance" },
];
export function liftById(id) {
  return lifts.find((lift) => lift.id === id);
}
export function sessionDistance(session) {
  const fromLifts = (session.lifts || []).reduce(
    (n, lift) => n + (Number(lift.distance) || 0),
    0,
  );
  return Math.round(((Number(session.distance) || 0) + fromLifts) * 10) / 10;
}
export function weekStart(date) {
  const weekday = new Date(date + "T12:00:00Z").getUTCDay();
  return shift(date, weekday === 0 ? -6 : 1 - weekday);
}
export function sessionsOf(p) {
  return Array.isArray(p.sessions) ? p.sessions : [];
}
export function weekStats(p, date = p.date) {
  const start = weekStart(date);
  const list = sessionsOf(p).filter((s) => s.date >= start && s.date <= date);
  return {
    start,
    sessions: list.length,
    minutes: list.reduce((n, s) => n + (Number(s.minutes) || 0), 0),
    distance:
      Math.round(list.reduce((n, s) => n + sessionDistance(s), 0) * 10) / 10,
  };
}
export function dayMinutes(p, date, days = 14) {
  const list = sessionsOf(p);
  return Array.from({ length: days }, (_, i) => {
    const d = shift(date, i - (days - 1));
    return {
      date: d,
      minutes: list
        .filter((s) => s.date === d)
        .reduce((n, s) => n + (Number(s.minutes) || 0), 0),
    };
  });
}
export function leaderboard(people, date, metric = "minutes") {
  return people
    .filter((p) => !p.fitnessPrivate)
    .map((p) => ({ ...weekStats(p, date), id: p.id, name: p.name }))
    .sort(
      (a, b) =>
        b[metric] - a[metric] || b.minutes - a.minutes || b.sessions - a.sessions,
    );
}
export function shareFitness(p, viewerId) {
  p.fitnessPrivate = Boolean(p.fitnessPrivate);
  p.sessions = sessionsOf(p);
  if (p.id !== viewerId && p.fitnessPrivate) {
    p.sessions = [];
    p.fitnessHidden = true;
  } else if (p.id !== viewerId) {
    p.sessions = p.sessions.map(
      ({ id, date, type, minutes, distance, lifts }) => ({
        id,
        date,
        type,
        minutes,
        distance,
        lifts,
      }),
    );
    p.fitnessHidden = false;
  } else p.fitnessHidden = false;
  return p;
}
export function profile(name, zone, offset = 0) {
  const start = day(zone, offset);
  return {
    name,
    zone,
    start,
    goal: "",
    avatar: "",
    logs: {},
    calories: {},
    sessions: [],
    fitnessPrivate: false,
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
      const gymLifts = ["bench", "squat", "deadlift", "ohp", "row", "curl"];
      p.sessions = [];
      p.fitnessPrivate = i === 3;
      for (let d = 13; d >= 0; d--) {
        if ((d + i) % 3 === 0) continue;
        const cardio = (d + i) % 4 === 0;
        const first = gymLifts[(d + i) % gymLifts.length];
        const second = gymLifts[(d + i + 2) % gymLifts.length];
        p.sessions.push({
          id: p.sessions.length + 1,
          date: day(zone, -d),
          type: cardio ? "Cardio" : "Gym",
          minutes: 28 + ((d * 7 + i * 11) % 47),
          lifts: cardio
            ? [
                {
                  id: "run",
                  sets: 1,
                  reps: 1,
                  distance: Math.round((3 + ((d + i) % 5) + i * 0.4) * 10) / 10,
                },
              ]
            : [
                {
                  id: first,
                  sets: 3 + (d % 2),
                  reps: 6 + ((d + i) % 5),
                  weight: 40 + i * 10 + (d % 4) * 2.5,
                },
                {
                  id: second,
                  sets: 3,
                  reps: 8,
                  weight: 30 + i * 8,
                },
              ],
          notes: i === 0 && d < 3 ? "Felt strong" : "",
          time: Date.now() - d * 86400000,
        });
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
  const chats = [
    {
      id: "squad",
      name: "Everyone",
      members: people.map((p) => p.id),
      preview: posts.find((x) => x.topic === "Chat")?.text || "Everyone",
      time: posts.find((x) => x.topic === "Chat")?.time || Date.now(),
      typing: [],
    },
    {
      id: 2,
      name: "Marcus",
      members: [1, 2],
      preview: "Cardio later?",
      time: Date.now() - 8 * 60000,
      typing: [2],
    },
  ];
  people[1].avatar = "🏃";
  people[0].friend = "self";
  people[1].friend = "friend";
  people[2].friend = "friend";
  people[3].friend = "incoming";
  people.forEach((p) => shareFitness(p, 1));
  return {
    people,
    me: 1,
    posts,
    chats,
    chatMessages: {
      2: [
        {
          id: 1,
          uid: 2,
          text: "Cardio later?",
          time: Date.now() - 8 * 60000,
        },
      ],
    },
    friends: [2, 3],
    preview: true,
  };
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
    p.avatar = b.avatar ? clean(b.avatar, 8) : "";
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
    const date = b.date || today;
    check(
      h && scheduled(p, date).includes(h) && canLogDate(p, date),
      date === today
        ? "Refresh for today’s habits"
        : "Yesterday can be logged until 10:00",
    );
    check(Number.isFinite(b.value) && b.value >= 0 && b.value <= 1e7);
    (p.logs[date] ??= {})[h.id] = b.value;
  } else if (b.action === "steps-import") {
    const rows = Array.isArray(b.rows) ? b.rows : [];
    check(rows.length && rows.length <= 60, "Add up to 60 days of steps");
    const habit = p.habits.find((item) => !item.end && item.unit === "steps");
    check(habit, "Add a steps habit first");
    for (const row of rows) {
      const date = String(row.date || "");
      const steps = Number(row.steps);
      check(
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          date <= today &&
          date >= (p.start || today),
        "Use dates from your start through today",
      );
      check(
        Number.isFinite(steps) && steps >= 0 && steps <= 200000,
        "Enter a step count from 0 to 200000",
      );
      if (!scheduled(p, date).some((item) => item.id === habit.id)) continue;
      (p.logs[date] ??= {})[habit.id] = Math.round(steps);
    }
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
  } else if (b.action === "fitness-log") {
    const date = b.date || today;
    check(
      /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today && date >= p.start,
      "Choose a valid training date",
    );
    const minutes = Number(b.minutes);
    check(
      Number.isFinite(minutes) && minutes >= 1 && minutes <= 600,
      "Enter duration in minutes",
    );
    const logged = [];
    if (Array.isArray(b.lifts) && b.lifts.length) {
      check(b.lifts.length <= 12, "Log up to 12 lifts in one workout");
      for (const item of b.lifts) {
        const lift = liftById(item?.id);
        check(lift, "Choose a lift");
        const sets = Math.round(Number(item.sets));
        const reps = Math.round(Number(item.reps));
        const repMax = lift.load === "time" ? 600 : 100;
        check(
          sets >= 1 && sets <= 20 && reps >= 1 && reps <= repMax,
          "Enter sets and reps for each lift",
        );
        const entry = { id: lift.id, sets, reps };
        if (lift.load === "weight") {
          const weight = Number(item.weight);
          check(
            Number.isFinite(weight) && weight >= 0 && weight <= 500,
            "Enter weight in kg",
          );
          entry.weight = Math.round(weight * 10) / 10;
        } else if (lift.load === "distance") {
          const distance = Number(item.distance);
          check(
            Number.isFinite(distance) && distance > 0 && distance <= 500,
            "Enter distance in km",
          );
          entry.distance = Math.round(distance * 10) / 10;
        }
        logged.push(entry);
      }
    } else check(fitnessTypes.includes(b.type), "Choose at least one lift");
    let distance;
    if (b.distance !== "" && b.distance != null) {
      distance = Number(b.distance);
      check(
        Number.isFinite(distance) && distance >= 0 && distance <= 500,
        "Enter distance in km",
      );
      if (!distance) distance = undefined;
      else distance = Math.round(distance * 10) / 10;
    }
    const notes =
      typeof b.notes === "string" && b.notes.trim()
        ? clean(b.notes, 200)
        : "";
    p.sessions = sessionsOf(p);
    check(p.sessions.length < 500, "Session history is full");
    const id =
      p.sessions.reduce((n, s) => Math.max(n, Number(s.id) || 0), 0) + 1;
    const cardioOnly =
      logged.length && logged.every((item) => liftById(item.id)?.load === "distance");
    p.sessions.push({
      id,
      date,
      type: logged.length ? (cardioOnly ? "Cardio" : "Gym") : b.type,
      minutes: Math.round(minutes),
      distance,
      lifts: logged.length ? logged : undefined,
      notes,
      time: Date.now(),
    });
  } else if (b.action === "fitness-delete") {
    p.sessions = sessionsOf(p);
    const id = Number(b.id);
    const before = p.sessions.length;
    p.sessions = p.sessions.filter((s) => s.id !== id);
    check(p.sessions.length < before, "Session not found");
  } else if (b.action === "fitness-privacy") {
    p.fitnessPrivate =
      b.private === true ||
      b.private === "true" ||
      b.private === "on" ||
      b.private === 1;
  } else if (b.action === "calorie-add") {
    const date = calorieDate(p, b.date);
    const food = foodById(b.food);
    check(food, "Choose a UK food from search");
    const amount = calorieAmount(b.amount);
    p.calories = caloriesOf(p);
    const list = (p.calories[date] ??= []);
    check(list.length < 80, "This day’s calorie list is full");
    const id =
      list.reduce((n, item) => Math.max(n, Number(item.id) || 0), 0) + 1;
    list.push(calorieItem(id, food, amount));
    pruneCalories(p, today);
  } else if (b.action === "calorie-update") {
    const date = calorieDate(p, b.date);
    const amount = calorieAmount(b.amount);
    const item = calorieDay(p, date).find((entry) => entry.id === Number(b.id));
    check(item, "Food entry not found");
    const food = foodById(item.food) || {
      kcal: item.per100,
      unit: item.unit,
      name: item.name,
      id: item.food,
    };
    Object.assign(item, calorieItem(item.id, food, amount));
  } else if (b.action === "calorie-delete") {
    const date = calorieDate(p, b.date);
    p.calories = caloriesOf(p);
    const list = p.calories[date] || [];
    const before = list.length;
    p.calories[date] = list.filter((item) => item.id !== Number(b.id));
    check(p.calories[date].length < before, "Food entry not found");
  } else check(false);
}
export function caloriesOf(p) {
  return p.calories && typeof p.calories === "object" && !Array.isArray(p.calories)
    ? p.calories
    : {};
}
export function calorieDay(p, date = p.date || day(p.zone)) {
  const list = caloriesOf(p)[date];
  return Array.isArray(list) ? list : [];
}
export function calorieTotal(p, date = p.date || day(p.zone)) {
  return calorieDay(p, date).reduce((n, item) => n + (Number(item.kcal) || 0), 0);
}
export function shareCalories(p, viewerId) {
  if (p.id !== viewerId) delete p.calories;
  else p.calories = caloriesOf(p);
  return p;
}
function calorieDate(p, value) {
  const today = day(p.zone);
  const date = value || today;
  check(
    canLogDate(p, date),
    date === today
      ? "Refresh for today’s calories"
      : "Yesterday can be logged until 10:00",
  );
  return date;
}
function calorieAmount(value) {
  const amount = Number(value);
  check(
    Number.isFinite(amount) && amount >= 1 && amount <= 5000,
    "Enter a portion from 1 to 5000",
  );
  return Math.round(amount * 10) / 10;
}
function calorieItem(id, food, amount) {
  return {
    id,
    food: food.id,
    name: food.name,
    amount,
    unit: food.unit || "g",
    kcal: portionKcal(food, amount),
    per100: food.kcal,
  };
}
function pruneCalories(p, today) {
  const keep = shift(today, -90);
  for (const date of Object.keys(p.calories || {}))
    if (date < keep) delete p.calories[date];
}
