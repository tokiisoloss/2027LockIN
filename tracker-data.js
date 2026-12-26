import { check, clean, day, shift } from "./model.js";

const currencies = ["GBP", "USD", "EUR", "CAD", "AUD", "NZD"];

function validDay(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    value >= "1900-01-01" &&
    Number.isFinite(Date.parse(value)) &&
    shift(value, 0) === value
  );
}

function monthBounds(month) {
  check(
    typeof month === "string" &&
      /^\d{4}-(0[1-9]|1[0-2])$/.test(month) &&
      month >= "1900-01" &&
      month <= "9998-12",
    "Choose a valid month",
  );
  const start = month + "-01";
  const end = new Date(start + "T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() + 1);
  return [start, end.toISOString().slice(0, 10)];
}

function cents(value, optional = false) {
  if (optional && value === "") return null;
  check(
    typeof value === "string" && /^\d{1,9}(\.\d{1,2})?$/.test(value),
    "Enter an amount with up to two decimal places",
  );
  const [major, minor = ""] = value.split(".");
  return Number(major) * 100 + Number(minor.padEnd(2, "0"));
}

function measurement(value, max, label, optional = false) {
  if (optional && value === "") return null;
  const number = Number(value);
  check(
    typeof value === "string" &&
      /^\d+(\.\d{1,2})?$/.test(value) &&
      number > 0 &&
      number <= max,
    "Enter a valid " + label,
  );
  return number;
}

export async function readTracker(query, user, params) {
  if (params.tracker === "body") {
    const entries = await query(
      "SELECT measured_on AS date,weight,body_fat,waist FROM body_measurements WHERE uid=? ORDER BY measured_on DESC",
      user.id,
    );
    return { entries };
  }
  check(params.tracker === "finance", "Choose a tracker");
  check(currencies.includes(params.currency), "Choose a supported currency");
  const [start, end] = monthBounds(params.month);
  const [settings] = await query(
    "SELECT budget,savings FROM finance_months WHERE uid=? AND month=? AND currency=?",
    user.id,
    params.month,
    params.currency,
  );
  const rows = await query(
    `SELECT id,entered_on AS date,kind,amount,category,description FROM finance_entries
     WHERE uid=? AND currency=? AND entered_on>=? AND entered_on<?
     ORDER BY entered_on DESC,id DESC`,
    user.id,
    params.currency,
    start,
    end,
  );
  return {
    budget: settings?.budget == null ? null : Number(settings.budget),
    savings: settings?.savings == null ? null : Number(settings.savings),
    entries: rows.map((row) => ({ ...row, amount: Number(row.amount) })),
  };
}

export async function writeTracker(query, user, body) {
  const today = day(JSON.parse(user.profile).zone);
  if (body.tracker === "body") {
    check(
      validDay(body.date) && body.date <= today,
      "Choose today or a past date",
    );
    if (body.action === "delete") {
      await query(
        "DELETE FROM body_measurements WHERE uid=? AND measured_on=?",
        user.id,
        body.date,
      );
      return;
    }
    check(body.action === "save", "Invalid measurement action");
    await query(
      `INSERT INTO body_measurements(uid,measured_on,weight,body_fat,waist) VALUES(?,?,?,?,?)
       ON CONFLICT(uid,measured_on) DO UPDATE
       SET weight=excluded.weight,body_fat=excluded.body_fat,waist=excluded.waist`,
      user.id,
      body.date,
      measurement(body.weight, 700, "weight"),
      measurement(body.bodyFat, 100, "body fat percentage", true),
      measurement(body.waist, 500, "waist measurement", true),
    );
    return;
  }

  check(body.tracker === "finance", "Choose a tracker");
  if (body.action === "delete") {
    check(
      Number.isInteger(body.id) && body.id > 0 && body.id <= 2147483647,
      "Invalid transaction",
    );
    const rows = await query(
      "DELETE FROM finance_entries WHERE id=? AND uid=? RETURNING id",
      body.id,
      user.id,
    );
    check(rows.length, "Transaction unavailable");
    return;
  }

  check(currencies.includes(body.currency), "Choose a supported currency");
  if (body.action === "settings") {
    monthBounds(body.month);
    await query(
      `INSERT INTO finance_months(uid,month,currency,budget,savings) VALUES(?,?,?,?,?)
       ON CONFLICT(uid,month,currency) DO UPDATE SET budget=excluded.budget,savings=excluded.savings`,
      user.id,
      body.month,
      body.currency,
      cents(body.budget, true),
      cents(body.savings, true),
    );
    return;
  }

  check(["add", "edit"].includes(body.action), "Invalid finance action");
  check(
    validDay(body.date) && body.date <= today,
    "Choose today or a past date",
  );
  check(
    body.kind === "income" || body.kind === "expense",
    "Choose income or expense",
  );
  const amount = cents(body.amount);
  check(amount > 0, "Enter an amount greater than zero");
  const category = clean(body.category, 40);
  const description = body.description ? clean(body.description, 160) : "";
  if (body.action === "add") {
    await query(
      "INSERT INTO finance_entries(uid,entered_on,currency,kind,amount,category,description) VALUES(?,?,?,?,?,?,?)",
      user.id,
      body.date,
      body.currency,
      body.kind,
      amount,
      category,
      description,
    );
  } else {
    check(
      Number.isInteger(body.id) && body.id > 0 && body.id <= 2147483647,
      "Invalid transaction",
    );
    const rows = await query(
      `UPDATE finance_entries SET entered_on=?,kind=?,amount=?,category=?,description=?
       WHERE id=? AND uid=? AND currency=? RETURNING id`,
      body.date,
      body.kind,
      amount,
      category,
      description,
      body.id,
      user.id,
      body.currency,
    );
    check(rows.length, "Transaction unavailable");
  }
}
