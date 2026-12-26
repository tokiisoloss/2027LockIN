import React, { useEffect, useRef, useState } from "react";
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  RefreshCw,
  UsersRound,
} from "lucide-react";
import { day, shift } from "./model.js";
import { uploadMemo, MemoPlayer, VoiceMemo } from "./voice-memo.jsx";

const blank = { title: "", body: "", visibility: "private" };
const calendarDate = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "full",
  timeZone: "UTC",
});

export function Journal({ request, user, preview, signIn }) {
  const [scope, setScope] = useState("mine");
  const [draft, setDraft] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [memo, setMemo] = useState(undefined);
  const [recording, setRecording] = useState(false);
  const [page, setPage] = useState(null);
  const [version, refresh] = useState(0);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const form = useRef(null);
  const date = new Intl.DateTimeFormat("en-GB", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: user.zone,
  });
  const today = day(user.zone);
  const selected = selectedDate ?? today;
  const path = "journal?scope=" + scope + "&date=" + selected;
  const playable = memo || (memo === undefined && editing?.has_memo);

  useEffect(() => {
    if (preview) return;
    let cancelled = false;
    setPage(null);
    request(path)
      .then((data) => {
        if (!cancelled) setPage(data);
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e.message);
          setPage({ entries: [] });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [request, path, preview, version]);

  if (preview)
    return (
      <section className="journal-preview">
        <BookOpen size={24} />
        <h2>Your journal</h2>
        <p>Sign in to keep private notes or share a win with your squad.</p>
        <button className="primary" onClick={signIn}>
          Sign in
        </button>
      </section>
    );

  function reset() {
    setDraft(blank);
    setEditing(null);
    setMemo(undefined);
  }

  async function mutate(payload, success) {
    if (busy || recording) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request(
        "journal",
        payload.action === "delete"
          ? payload
          : {
              ...payload,
              memo: await uploadMemo(memo, request),
            },
      );
      if (payload.action === "create") {
        setSelectedDate(null);
        setScope(payload.visibility === "shared" ? scope : "mine");
      }
      if (payload.action !== "delete" || payload.id === editing?.id) reset();
      setMessage(success);
      refresh((n) => n + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function loadOlder() {
    setBusy(true);
    setError("");
    try {
      const older = await request(path + "&before=" + page.next);
      setPage({
        entries: [...page.entries, ...older.entries],
        next: older.next,
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="journal">
      <section ref={form}>
        <h2>{editing ? "Edit entry" : "New entry"}</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            mutate(
              {
                action: editing ? "edit" : "create",
                id: editing?.id,
                ...draft,
              },
              draft.visibility === "private"
                ? "Private entry saved."
                : "Entry shared with your squad.",
            );
          }}
        >
          <label>
            Title{" "}
            <input
              placeholder="Optional"
              maxLength={100}
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          <label>
            Entry{" "}
            <textarea
              rows={5}
              maxLength={8000}
              placeholder="What happened today?"
              value={draft.body}
              onChange={(e) => setDraft({ ...draft, body: e.target.value })}
            />
          </label>
          <VoiceMemo
            memo={memo}
            existing={
              editing?.has_memo
                ? "/api/journal-audio/" + editing.id + "?v=" + editing.updated
                : null
            }
            existingSize={editing?.memo_bytes}
            onChange={setMemo}
            onActive={setRecording}
            disabled={busy}
          />
          <label>
            Who can see this?
            <select
              value={draft.visibility}
              onChange={(e) =>
                setDraft({ ...draft, visibility: e.target.value })
              }
            >
              <option value="private">Private · Only me</option>
              <option value="shared">Share with squad</option>
            </select>
          </label>
          <div className="line journal-actions">
            {editing && (
              <button
                type="button"
                className="link"
                onClick={reset}
                disabled={busy || recording}
              >
                Cancel
              </button>
            )}
            <button
              className="primary"
              disabled={busy || recording || (!draft.body.trim() && !playable)}
            >
              {editing ? "Save changes" : "Save entry"}
            </button>
          </div>
        </form>
        {message && <p role="status">{message}</p>}
        {error && (
          <p role="alert" className="push-error">
            {error}
          </p>
        )}
      </section>
      <section>
        <h2 className="journal-day">
          {calendarDate.format(new Date(selected + "T12:00:00Z"))}
        </h2>
        <div className="journal-calendar">
          <button
            className="link"
            aria-label="Previous day"
            disabled={busy || selected <= "0001-01-01"}
            onClick={() => setSelectedDate(shift(selected, -1))}
          >
            <ChevronLeft size={20} />
          </button>
          <input
            type="date"
            aria-label="Journal date"
            value={selected}
            max={today}
            disabled={busy}
            onChange={(e) => {
              const value = e.target.value;
              if (value && value <= today) setSelectedDate(value);
            }}
          />
          <button
            className="link"
            aria-label="Next day"
            disabled={busy || selected >= today}
            onClick={() => setSelectedDate(shift(selected, 1))}
          >
            <ChevronRight size={20} />
          </button>
          <button
            className="link"
            disabled={busy || selected === today}
            onClick={() => setSelectedDate(null)}
          >
            Today
          </button>
        </div>
        <div className="line journal-tabs">
          <div className="board-toggle" aria-label="Journal entries">
            <button
              className={scope === "mine" ? "active" : ""}
              aria-pressed={scope === "mine"}
              disabled={busy}
              onClick={() => setScope("mine")}
            >
              My entries
            </button>
            <button
              className={scope === "shared" ? "active" : ""}
              aria-pressed={scope === "shared"}
              disabled={busy}
              onClick={() => setScope("shared")}
            >
              Squad journal
            </button>
          </div>
          <button
            className="link"
            aria-label="Refresh entries"
            disabled={busy}
            onClick={() => {
              setError("");
              refresh((n) => n + 1);
            }}
          >
            <RefreshCw size={17} />
          </button>
        </div>
        {!page && <p role="status">Loading entries…</p>}
        {page?.entries.length === 0 && (
          <p>
            {scope === "mine"
              ? "You haven’t written any entries for this day."
              : "No shared entries for this day."}
          </p>
        )}
        {page?.entries.map((entry) => (
          <article key={entry.id} className="journal-entry">
            <div className="line journal-meta">
              <small>
                {entry.uid === user.id ? "You" : entry.author} ·{" "}
                <time dateTime={new Date(entry.created).toISOString()}>
                  {date.format(entry.created)}
                </time>
              </small>
              <small className="journal-visibility">
                {entry.visibility === "private" ? (
                  <>
                    <Lock size={13} /> Private
                  </>
                ) : (
                  <>
                    <UsersRound size={14} /> Shared
                  </>
                )}
              </small>
            </div>
            {entry.title && <h3>{entry.title}</h3>}
            {entry.body && <p>{entry.body}</p>}
            {entry.has_memo && (
              <MemoPlayer
                key={entry.updated}
                source={
                  "/api/journal-audio/" + entry.id + "?v=" + entry.updated
                }
                size={entry.memo_bytes}
                label="Play voice memo"
              />
            )}
            {entry.uid === user.id && (
              <div className="journal-entry-actions">
                <button
                  className="link"
                  disabled={busy || recording}
                  onClick={() => {
                    setEditing(entry);
                    setMemo(undefined);
                    setDraft({
                      title: entry.title,
                      body: entry.body,
                      visibility: entry.visibility,
                    });
                    form.current?.scrollIntoView({ block: "start" });
                  }}
                >
                  <Pencil size={14} /> Edit
                </button>
                <button
                  className="link"
                  disabled={busy || recording}
                  onClick={() => {
                    if (window.confirm("Delete this journal entry?"))
                      mutate(
                        { action: "delete", id: entry.id },
                        "Entry deleted.",
                      );
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </article>
        ))}
        {page?.next && (
          <button
            className="link journal-older"
            disabled={busy}
            onClick={loadOlder}
          >
            Load older entries
          </button>
        )}
      </section>
    </div>
  );
}
