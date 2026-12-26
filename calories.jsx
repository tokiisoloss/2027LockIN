import { useMemo, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";
import { foodSource, portionKcal, searchFoods } from "./foods.js";
import { calorieDay, calorieTotal, canLogDate, shift } from "./model";

export function CalorieLog({ user, save }) {
  const yesterday = shift(user.date, -1);
  const canYesterday = canLogDate(user, yesterday);
  const [date, setDate] = useState(user.date);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState(null);
  const [amount, setAmount] = useState("100");
  const logDate = date === yesterday && canYesterday ? yesterday : user.date;
  const items = calorieDay(user, logDate);
  const total = calorieTotal(user, logDate);
  const results = useMemo(() => searchFoods(query), [query]);
  const portion = Number(amount);
  const preview =
    picked && Number.isFinite(portion) && portion > 0
      ? portionKcal(picked, portion)
      : 0;

  async function addFood(e) {
    e.preventDefault();
    if (!picked) return;
    const ok = await save({
      action: "calorie-add",
      food: picked.id,
      amount: portion,
      date: logDate,
    });
    if (ok) {
      setPicked(null);
      setQuery("");
      setAmount("100");
    }
  }

  return (
    <section className="calories">
      <div className="line">
        <h2>Daily calories</h2>
        <b className="calorie-total">{total.toLocaleString("en-GB")} kcal</b>
      </div>
      <p>
        Search UK foods from CoFID, choose a portion, and add it to{" "}
        {logDate === user.date ? "today’s" : "yesterday’s"} list.
      </p>
      {canYesterday && (
        <div className="calorie-days">
          <button
            type="button"
            className={logDate === user.date ? "active" : ""}
            onClick={() => setDate(user.date)}
          >
            Today
          </button>
          <button
            type="button"
            className={logDate === yesterday ? "active" : ""}
            onClick={() => setDate(yesterday)}
          >
            Yesterday
          </button>
        </div>
      )}
      <label className="calorie-search">
        <Search size={18} />
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPicked(null);
          }}
          placeholder="Search UK foods, e.g. porridge, chips, cheddar"
          autoComplete="off"
        />
      </label>
      {query.trim().length >= 2 && !picked && (
        <div className="calorie-results">
          {results.length ? (
            results.map((food) => (
              <button
                type="button"
                key={food.id}
                onClick={() => {
                  setPicked(food);
                  setQuery(food.name);
                  setAmount("100");
                }}
              >
                <span>{food.name}</span>
                <small>
                  {food.kcal} kcal / 100{food.unit}
                </small>
              </button>
            ))
          ) : (
            <p>No UK foods matched that search.</p>
          )}
        </div>
      )}
      {picked && (
        <form className="calorie-add" onSubmit={addFood}>
          <div>
            <b>{picked.name}</b>
            <small>
              {picked.kcal} kcal per 100{picked.unit}
            </small>
          </div>
          <label>
            Portion ({picked.unit})
            <input
              type="number"
              min="1"
              max="5000"
              step="any"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </label>
          <div className="line">
            <span>{preview.toLocaleString("en-GB")} kcal</span>
            <button className="primary">
              <Plus size={16} />
              Add to list
            </button>
          </div>
        </form>
      )}
      <div className="calorie-list">
        {items.length ? (
          items.map((item) => (
            <div className="calorie-item" key={item.id}>
              <div>
                <b>{item.name}</b>
                <small>
                  {item.amount}
                  {item.unit} · {item.kcal} kcal
                </small>
              </div>
              <label>
                <span className="sr-only">Portion for {item.name}</span>
                <input
                  type="number"
                  min="1"
                  max="5000"
                  step="any"
                  defaultValue={item.amount}
                  onBlur={(e) => {
                    const next = Number(e.target.value);
                    if (next && next !== item.amount)
                      save({
                        action: "calorie-update",
                        id: item.id,
                        amount: next,
                        date: logDate,
                      });
                  }}
                />
              </label>
              <button
                type="button"
                aria-label={"Remove " + item.name}
                onClick={() =>
                  save({
                    action: "calorie-delete",
                    id: item.id,
                    date: logDate,
                  })
                }
              >
                <Trash2 size={16} />
              </button>
            </div>
          ))
        ) : (
          <p>No foods logged for this day yet.</p>
        )}
      </div>
      <p className="calorie-source">
        Energy values from {foodSource.name}, {foodSource.publisher}. Typical
        figures per 100g, or per 100ml for alcoholic drinks.
      </p>
    </section>
  );
}
