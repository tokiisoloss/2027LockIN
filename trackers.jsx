import React, { useEffect, useState } from "react";
import { Lock, Pencil, Trash2 } from "lucide-react";
import { day } from "./model.js";

const currencyOptions = ["GBP", "USD", "EUR", "CAD", "AUD", "NZD"];
const formatDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const formatMonth = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const asDate = (value) => formatDate.format(new Date(value + "T12:00:00Z"));
const amountField = (value) => (value == null ? "" : (value / 100).toFixed(2));

function useTracker(request, query) {
  const [version, refresh] = useState(0);
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let current = true;
    request("trackers?" + query)
      .then((response) => {
        if (current) setResult({ query, response });
      })
      .catch((e) => {
        if (current) setError(e.message);
      });
    return () => {
      current = false;
    };
  }, [request, query, version]);
  async function save(payload, message) {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await request("trackers", payload);
      refresh((n) => n + 1);
      setNotice(message);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  return {
    data: result?.query === query ? result.response : null,
    notice,
    error,
    busy,
    save,
  };
}

export function TrackerSignIn({ heading, signIn }) {
  return (
    <section className="journal-preview">
      <Lock size={24} />
      <h2>{heading}</h2>
      <p>Sign in to use this private tracker.</p>
      <button className="primary" onClick={signIn}>
        Sign in
      </button>
    </section>
  );
}

function Feedback({ tracker }) {
  return (
    <>
      {tracker.notice && <p role="status">{tracker.notice}</p>}
      {tracker.error && (
        <p role="alert" className="push-error">
          {tracker.error}
        </p>
      )}
    </>
  );
}

function Metric({ label, value, detail }) {
  return (
    <div className="tracker-metric">
      <small>{label}</small>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </div>
  );
}

export function BodyComposition({ request, user }) {
  const today = day(user.zone);
  const tracker = useTracker(request, "tracker=body");
  const [entryDate, setEntryDate] = useState(today);
  const [editing, setEditing] = useState(false);
  const entries = tracker.data?.entries || [];
  const latest = entries[0];
  const previous = entries[1];
  const selected = entries.find((entry) => entry.date === entryDate);
  const weightChange =
    latest && previous
      ? Math.round((latest.weight - previous.weight) * 100) / 100
      : null;
  function edit(entry) {
    setEntryDate(entry.date);
    setEditing(true);
    document
      .getElementById("measurement-form")
      ?.scrollIntoView({ block: "start" });
  }

  return (
    <div className="tracker">
      <section>
        <div className="line tracker-title">
          <h2>Latest measurements</h2>
          <span>
            <Lock size={14} /> Only you
          </span>
        </div>
        {latest ? (
          <>
            <div className="tracker-metrics">
              <Metric
                label="Weight"
                value={latest.weight + " kg"}
                detail={
                  weightChange != null
                    ? (weightChange > 0 ? "+" : "") +
                      weightChange +
                      " kg since last log"
                    : null
                }
              />
              <Metric
                label="Body fat"
                value={latest.body_fat == null ? "—" : latest.body_fat + "%"}
              />
              <Metric
                label="Waist"
                value={latest.waist == null ? "—" : latest.waist + " cm"}
              />
              {latest.body_fat != null && (
                <Metric
                  label="Estimated lean mass"
                  value={
                    (latest.weight * (1 - latest.body_fat / 100)).toFixed(1) +
                    " kg"
                  }
                />
              )}
            </div>
            <p>Measured {asDate(latest.date)}</p>
          </>
        ) : (
          <p>
            {tracker.data
              ? "Log a measurement to start tracking."
              : "Loading measurements…"}
          </p>
        )}
      </section>
      <div className="tracker-columns">
        <section id="measurement-form">
          <h2>
            {editing || selected ? "Update measurements" : "Log measurements"}
          </h2>
          {tracker.data && (
            <form
              key={entryDate + JSON.stringify(selected || null)}
              onSubmit={async (event) => {
                event.preventDefault();
                const fields = Object.fromEntries(
                  new FormData(event.currentTarget),
                );
                if (
                  await tracker.save(
                    {
                      tracker: "body",
                      action: "save",
                      date: entryDate,
                      ...fields,
                    },
                    "Measurements saved.",
                  )
                )
                  setEditing(false);
              }}
            >
              <label>
                Date
                <input
                  type="date"
                  name="date"
                  required
                  max={today}
                  value={entryDate}
                  onChange={(e) => {
                    if (e.target.value) setEntryDate(e.target.value);
                    setEditing(false);
                  }}
                />
              </label>
              <label>
                Weight (kg)
                <input
                  autoComplete="off"
                  name="weight"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  max="700"
                  required
                  defaultValue={selected?.weight ?? ""}
                />
              </label>
              <label>
                Body fat (%)
                <input
                  autoComplete="off"
                  name="bodyFat"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  max="100"
                  placeholder="Optional"
                  defaultValue={selected?.body_fat ?? ""}
                />
              </label>
              <label>
                Waist (cm)
                <input
                  autoComplete="off"
                  name="waist"
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0.01"
                  max="500"
                  placeholder="Optional"
                  defaultValue={selected?.waist ?? ""}
                />
              </label>
              <button
                className="primary"
                disabled={tracker.busy || !tracker.data}
              >
                Save measurements
              </button>
            </form>
          )}
          <Feedback tracker={tracker} />
        </section>
        <section>
          <h2>Measurement history</h2>
          {tracker.data && !entries.length && <p>No measurements yet.</p>}
          {entries.map((entry) => (
            <div className="tracker-row" key={entry.date}>
              <div>
                <b>{entry.weight} kg</b>
                <small>
                  {asDate(entry.date)}
                  {entry.body_fat != null
                    ? " · " + entry.body_fat + "% body fat"
                    : ""}
                  {entry.waist != null ? " · " + entry.waist + " cm waist" : ""}
                </small>
              </div>
              <button
                className="link"
                aria-label={"Edit measurement from " + asDate(entry.date)}
                disabled={tracker.busy}
                onClick={() => edit(entry)}
              >
                <Pencil size={17} />
              </button>
              <button
                className="link"
                aria-label={"Delete measurement from " + asDate(entry.date)}
                disabled={tracker.busy}
                onClick={() => {
                  if (window.confirm("Delete this measurement?"))
                    tracker.save(
                      { tracker: "body", action: "delete", date: entry.date },
                      "Measurement deleted.",
                    );
                }}
              >
                <Trash2 size={17} />
              </button>
            </div>
          ))}
        </section>
      </div>
    </div>
  );
}

export function Finance({ request, user }) {
  const today = day(user.zone);
  const [month, setMonth] = useState(today.slice(0, 7));
  const [currency, setCurrency] = useState("GBP");
  const [edit, setEdit] = useState(null);
  const tracker = useTracker(
    request,
    new URLSearchParams({ tracker: "finance", month, currency }).toString(),
  );
  const data = tracker.data;
  const money = (value) =>
    value == null
      ? "—"
      : new Intl.NumberFormat(undefined, {
          style: "currency",
          currency,
        }).format(value / 100);
  const income =
    data?.entries.reduce(
      (sum, entry) => sum + (entry.kind === "income" ? entry.amount : 0),
      0,
    ) ?? null;
  const spent =
    data?.entries.reduce(
      (sum, entry) => sum + (entry.kind === "expense" ? entry.amount : 0),
      0,
    ) ?? null;
  const remaining = data?.budget == null ? null : data.budget - spent;

  return (
    <div className="tracker">
      <section>
        <div className="line tracker-title">
          <h2>{formatMonth.format(new Date(month + "-01T12:00:00Z"))}</h2>
          <span>
            <Lock size={14} /> Only you
          </span>
        </div>
        <div className="tracker-filters">
          <label>
            Month
            <input
              type="month"
              min="1900-01"
              max="9998-12"
              value={month}
              disabled={tracker.busy}
              onChange={(e) => {
                if (
                  /^\d{4}-(0[1-9]|1[0-2])$/.test(e.target.value) &&
                  e.target.value >= "1900-01" &&
                  e.target.value <= "9998-12"
                )
                  setMonth(e.target.value);
                setEdit(null);
              }}
            />
          </label>
          <label>
            Currency
            <select
              value={currency}
              disabled={tracker.busy}
              onChange={(e) => {
                setCurrency(e.target.value);
                setEdit(null);
              }}
            >
              {currencyOptions.map((code) => (
                <option key={code}>{code}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="tracker-metrics">
          <Metric label="Savings balance" value={money(data?.savings)} />
          <Metric label="Income" value={money(income)} />
          <Metric label="Spent" value={money(spent)} />
          <Metric
            label={remaining < 0 ? "Over budget" : "Budget left"}
            value={money(remaining == null ? null : Math.abs(remaining))}
            detail={
              data?.budget != null
                ? "Of " + money(data.budget) + " budget"
                : null
            }
          />
        </div>
      </section>
      <div className="tracker-columns">
        <section>
          <h2>Budget & savings</h2>
          {data && (
            <form
              key={month + currency + data?.budget + "/" + data?.savings}
              onSubmit={(event) => {
                event.preventDefault();
                const fields = Object.fromEntries(
                  new FormData(event.currentTarget),
                );
                tracker.save(
                  {
                    tracker: "finance",
                    action: "settings",
                    month,
                    currency,
                    ...fields,
                  },
                  "Budget and savings saved.",
                );
              }}
            >
              <label>
                Monthly spending budget
                <input
                  autoComplete="off"
                  name="budget"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  type="number"
                  placeholder="Optional"
                  defaultValue={amountField(data?.budget)}
                />
              </label>
              <label>
                Savings balance
                <input
                  autoComplete="off"
                  name="savings"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  type="number"
                  placeholder="Optional"
                  defaultValue={amountField(data?.savings)}
                />
              </label>
              <button className="primary" disabled={tracker.busy || !data}>
                Save budget & savings
              </button>
            </form>
          )}
        </section>
        <section id="transaction-form">
          <h2>{edit ? "Edit transaction" : "Add transaction"}</h2>
          {data && (
            <form
              key={month + currency + (edit?.id ?? "")}
              onSubmit={async (event) => {
                event.preventDefault();
                const form = event.currentTarget;
                const fields = Object.fromEntries(new FormData(form));
                if (
                  await tracker.save(
                    {
                      tracker: "finance",
                      action: edit ? "edit" : "add",
                      id: edit?.id,
                      currency,
                      ...fields,
                    },
                    "Transaction saved.",
                  )
                ) {
                  setEdit(null);
                  form.reset();
                  setMonth(fields.date.slice(0, 7));
                }
              }}
            >
              <label>
                Type
                <select name="kind" defaultValue={edit?.kind || "expense"}>
                  <option value="expense">Expense</option>
                  <option value="income">Income</option>
                </select>
              </label>
              <label>
                Date
                <input
                  name="date"
                  type="date"
                  required
                  max={today}
                  defaultValue={
                    edit?.date ||
                    (month === today.slice(0, 7) ? today : month + "-01")
                  }
                />
              </label>
              <label>
                Amount ({currency})
                <input
                  name="amount"
                  autoComplete="off"
                  inputMode="decimal"
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  defaultValue={amountField(edit?.amount)}
                />
              </label>
              <label>
                Category
                <input
                  name="category"
                  autoComplete="off"
                  required
                  maxLength={40}
                  placeholder="Groceries, pay, transport…"
                  defaultValue={edit?.category || ""}
                />
              </label>
              <label>
                Note
                <input
                  name="description"
                  autoComplete="off"
                  maxLength={160}
                  placeholder="Optional"
                  defaultValue={edit?.description || ""}
                />
              </label>
              <button className="primary" disabled={tracker.busy || !data}>
                Save transaction
              </button>
              {edit && (
                <button
                  type="button"
                  className="link"
                  disabled={tracker.busy}
                  onClick={() => setEdit(null)}
                >
                  Cancel edit
                </button>
              )}
            </form>
          )}
        </section>
      </div>
      <section>
        <h2>Transactions</h2>
        <Feedback tracker={tracker} />
        {!data && !tracker.error && <p>Loading transactions…</p>}
        {data?.entries.length === 0 && <p>No transactions this month.</p>}
        {data?.entries.map((entry) => (
          <div className="tracker-row" key={entry.id}>
            <div>
              <b>{entry.category}</b>
              <small>
                {asDate(entry.date)}
                {entry.description ? " · " + entry.description : ""}
              </small>
            </div>
            <b className={entry.kind === "income" ? "tracker-income" : ""}>
              {entry.kind === "income" ? "+" : "−"}
              {money(entry.amount)}
            </b>
            <button
              className="link"
              aria-label={"Edit " + entry.category}
              disabled={tracker.busy}
              onClick={() => {
                setEdit(entry);
                document
                  .getElementById("transaction-form")
                  ?.scrollIntoView({ block: "start" });
              }}
            >
              <Pencil size={17} />
            </button>
            <button
              className="link"
              aria-label={"Delete " + entry.category}
              disabled={tracker.busy}
              onClick={() => {
                if (window.confirm("Delete this transaction?"))
                  tracker.save(
                    { tracker: "finance", action: "delete", id: entry.id },
                    "Transaction deleted.",
                  );
              }}
            >
              <Trash2 size={17} />
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
