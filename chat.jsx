import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  Check,
  MessageCircle,
  Plus,
  Search,
  Send,
  UserPlus,
  UsersRound,
  X,
} from "lucide-react";

function when(time, clock) {
  const minutes = Math.max(0, Math.floor((clock - time) / 60000));
  if (minutes < 1) return "now";
  if (minutes < 60) return minutes + "m";
  if (minutes < 1440) return Math.floor(minutes / 60) + "h";
  return Math.floor(minutes / 1440) + "d";
}

export function ChatApp({
  data,
  user,
  me,
  person,
  Avatar,
  chatId,
  setChatId,
  save,
  photo,
  attach,
  fail,
  pingTyping,
  clock,
  preview,
  postAs,
  actingAs,
  setActAs,
  reply,
  respond,
  compress,
  viewProfile,
}) {
  const [pane, setPane] = useState("chats");
  const [query, setQuery] = useState("");
  const [chatPass, setChatPass] = useState("");
  const thread = useRef(null);
  const lastMessage = useRef(0);
  const [renaming, setRenaming] = useState("");
  const people = data.people || [];
  const chats = data.chats || [];
  const delegated = new Set(data.delegatedIds || []);
  const chatMe = data.viewAs || me;
  const viewing = Boolean(data.viewAs);
  const viewed = people.find((p) => p.id === chatMe);
  const friends = people.filter((p) => p.friend === "friend");
  const incoming = people.filter((p) => p.friend === "incoming");
  const outgoing = people.filter((p) => p.friend === "outgoing");
  const directory = people.filter((p) => p.id !== me);
  const active = chats.find((c) => c.id === chatId);
  const needle = query.trim().toLowerCase();
  const visibleChats = chats.filter(
    (chat) =>
      !needle ||
      chat.name.toLowerCase().includes(needle) ||
      (chat.preview || "").toLowerCase().includes(needle),
  );
  const visiblePeople = directory.filter(
    (p) => !needle || p.name.toLowerCase().includes(needle),
  );
  const messages = useMemo(() => {
    if (!chatId) return [];
    if (chatId === "squad")
      return [...(data.posts || [])]
        .filter((post) => post.topic === "Chat")
        .reverse();
    return data.chatMessages?.[chatId] || [];
  }, [chatId, data.posts, data.chatMessages]);

  useEffect(() => {
    if (!active || viewing || preview) return;
    save({ action: "chat-read", chat: chatId });
  }, [active?.id, viewing, preview]);
  useEffect(() => {
    const latest = messages.at(-1)?.id || 0;
    if (latest !== lastMessage.current) {
      lastMessage.current = latest;
      thread.current?.scrollTo(0, thread.current.scrollHeight);
    }
  }, [chatId, messages, active?.typing?.length]);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const follow = () =>
      thread.current?.scrollTo(0, thread.current.scrollHeight);
    viewport.addEventListener("resize", follow);
    return () => viewport.removeEventListener("resize", follow);
  }, [chatId]);

  async function openFriend(id) {
    const existing = chats.find(
      (chat) =>
        chat.id !== "squad" &&
        chat.members.length === 2 &&
        chat.members.includes(id),
    );
    if (existing) {
      setChatId(existing.id);
      setPane("chats");
      return;
    }
    await save({ action: "friend-message", id });
    setPane("chats");
  }

  const list = (
    <div className="inbox">
      <div className="inbox-top">
        <div>
          <small>Messages</small>
          <h2>Chat</h2>
        </div>
        {!viewing && (
          <button
            className="icon-btn"
            aria-label="New group"
            onClick={() => setPane("new")}
          >
            <Plus size={18} />
          </button>
        )}
      </div>
      {viewing && (
        <div className="view-banner">
          Viewing {viewed?.name || "another account"}
          <button
            type="button"
            className="link"
            onClick={() => save({ action: "chat-view", id: 0 })}
          >
            Stop
          </button>
        </div>
      )}
      {postAs && !preview && (
        <div className="chat-access">
          {!data.chatUnlocked ? (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (await save({ action: "chat-unlock", password: chatPass }))
                  setChatPass("");
              }}
            >
              <b>View other chats</b>
              <input
                type="password"
                value={chatPass}
                onChange={(e) => setChatPass(e.target.value)}
                placeholder="Password"
                autoComplete="off"
              />
              <button className="primary">Unlock</button>
            </form>
          ) : (
            <>
              <label>
                View chats as
                <select
                  value={data.viewAs || ""}
                  onChange={async (e) => {
                    const id = Number(e.target.value) || 0;
                    if (await save({ action: "chat-view", id }))
                      setChatId(null);
                  }}
                >
                  <option value="">Your own chats</option>
                  {people
                    .filter((p) => delegated.has(p.id))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </label>
              <button
                type="button"
                className="link"
                onClick={() => save({ action: "chat-lock" })}
              >
                Lock
              </button>
            </>
          )}
        </div>
      )}
      <div className="inbox-tabs">
        <button
          className={pane === "chats" ? "active" : ""}
          onClick={() => setPane("chats")}
        >
          <MessageCircle size={15} />
          Chats
        </button>
        <button
          className={pane === "friends" ? "active" : ""}
          onClick={() => setPane("friends")}
        >
          <UsersRound size={15} />
          Friends
          {incoming.length > 0 && <em>{incoming.length}</em>}
        </button>
      </div>
      <label className="inbox-search">
        <Search size={16} />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            pane === "friends" ? "Search people" : "Search name or chat"
          }
        />
      </label>
      {pane === "friends" || pane === "new" ? (
        <div className="inbox-list">
          {pane === "new" && (
            <form
              className="group-form"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.target);
                save({
                  action: "chat-create",
                  name: f.get("name"),
                  members: f.getAll("members").map(Number),
                });
                setPane("chats");
              }}
            >
              <input name="name" placeholder="Group name (optional)" />
              <p>Pick friends for a group chat.</p>
              {friends.map((p) => (
                <label key={p.id} className="friend-row">
                  <span>
                    <Avatar p={p} />
                    {p.name}
                  </span>
                  <input type="checkbox" name="members" value={p.id} />
                </label>
              ))}
              {!friends.length && <p>Add friends before starting a group.</p>}
              <button className="primary" disabled={!friends.length}>
                Create group
              </button>
            </form>
          )}
          {pane === "friends" && (
            <>
              {incoming.length > 0 && (
                <small className="inbox-label">Requests</small>
              )}
              {incoming.map((p) => (
                <div className="friend-row" key={p.id}>
                  <span>
                    <Avatar p={p} />
                    <span>
                      <b>{p.name}</b>
                      <small>Wants to be friends</small>
                    </span>
                  </span>
                  <span className="friend-actions">
                    <button
                      className="primary"
                      aria-label={"Accept " + p.name}
                      onClick={() =>
                        save({ action: "friend-accept", id: p.id })
                      }
                    >
                      <Check size={15} />
                    </button>
                    <button
                      aria-label={"Decline " + p.name}
                      onClick={() =>
                        save({ action: "friend-decline", id: p.id })
                      }
                    >
                      <X size={15} />
                    </button>
                  </span>
                </div>
              ))}
              <small className="inbox-label">Friends</small>
              {friends
                .filter((p) => !needle || p.name.toLowerCase().includes(needle))
                .map((p) => (
                  <div className="friend-row" key={p.id}>
                    <button
                      className="friend-open"
                      onClick={() => openFriend(p.id)}
                    >
                      <Avatar p={p} />
                      <span>
                        <b>{p.name}</b>
                        <small>{p.active ? "Active now" : "Message"}</small>
                      </span>
                    </button>
                    <button
                      className="link"
                      onClick={() => viewProfile?.(p.id)}
                    >
                      Profile
                    </button>
                    <button
                      className="link"
                      onClick={() =>
                        save({ action: "friend-remove", id: p.id })
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
              {!friends.length && <p>No friends yet. Add someone below.</p>}
              {outgoing.length > 0 && (
                <small className="inbox-label">Sent</small>
              )}
              {outgoing.map((p) => (
                <div className="friend-row" key={p.id}>
                  <span>
                    <Avatar p={p} />
                    <span>
                      <b>{p.name}</b>
                      <small>Request sent</small>
                    </span>
                  </span>
                </div>
              ))}
              <small className="inbox-label">People</small>
              {visiblePeople
                .filter((p) => p.friend === "none")
                .map((p) => (
                  <div className="friend-row" key={p.id}>
                    <button
                      className="friend-open"
                      onClick={() => viewProfile?.(p.id)}
                    >
                      <Avatar p={p} />
                      <b>{p.name}</b>
                    </button>
                    <button
                      className="primary"
                      onClick={() =>
                        save({ action: "friend-request", id: p.id })
                      }
                    >
                      <UserPlus size={15} />
                      Add
                    </button>
                  </div>
                ))}
            </>
          )}
        </div>
      ) : (
        <div className="inbox-list">
          {needle && !viewing && (
            <>
              <small className="inbox-label">People</small>
              {visiblePeople.map((p) => (
                <button
                  key={"person-" + p.id}
                  className="chat-row"
                  onClick={() => openFriend(p.id)}
                >
                  <Avatar p={p} />
                  <span>
                    <b>{p.name}</b>
                    <small>{p.active ? "Active now" : "Start a chat"}</small>
                  </span>
                </button>
              ))}
              {!visiblePeople.length && <p>No people match that name.</p>}
              <small className="inbox-label">Chats</small>
            </>
          )}
          {visibleChats.map((chat) => {
            const other = person(
              chat.members.find((id) => id !== chatMe) || chatMe,
            );
            return (
              <button
                key={chat.id}
                className={"chat-row" + (chat.id === chatId ? " active" : "")}
                onClick={() => setChatId(chat.id)}
              >
                {chat.id === "squad" ? (
                  <b className="avatar group-avatar">
                    <UsersRound size={18} />
                  </b>
                ) : (
                  <Avatar p={other || user} />
                )}
                <span>
                  <b>{chat.name}</b>
                  <small>
                    {chat.typing?.length
                      ? chat.typing
                          .map((id) => person(id)?.name.split(" ")[0])
                          .join(", ") + " typing…"
                      : other?.active && chat.id !== "squad"
                        ? "Active now"
                        : chat.preview}
                  </small>
                </span>
                <time>{chat.time ? when(chat.time, clock) : ""}</time>
                {chat.unread > 0 && <em className="unread">{chat.unread}</em>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  const conversation = active ? (
    <section className="conversation">
      <header className="conversation-top">
        <button className="link chat-back" onClick={() => setChatId(null)}>
          Back
        </button>
        {active.id === "squad" ? (
          <b className="avatar group-avatar">
            <UsersRound size={18} />
          </b>
        ) : (
          <Avatar
            p={
              person(active.members.find((id) => id !== chatMe) || chatMe) ||
              user
            }
          />
        )}
        <button
          type="button"
          className="link conversation-who"
          onClick={() => {
            const id =
              active.id === "squad"
                ? chatMe
                : active.members.find((member) => member !== chatMe) || chatMe;
            viewProfile?.(id);
          }}
        >
          <b>{active.name}</b>
          <small>
            {active.typing?.length
              ? active.typing
                  .map((id) => person(id)?.name.split(" ")[0])
                  .join(", ") + " typing…"
              : active.id === "squad"
                ? people.length + " people"
                : active.group
                  ? active.members.length + " people"
                  : person(active.members.find((id) => id !== chatMe))?.active
                    ? "Active now"
                    : "Direct message"}
          </small>
        </button>
        {active.group && !viewing && (
          <span className="group-tools">
            <button
              type="button"
              className="link"
              onClick={() => setRenaming(active.name)}
            >
              Rename
            </button>
            <button
              type="button"
              className="link"
              onClick={async () => {
                if (await save({ action: "chat-leave", chat: active.id }))
                  setChatId(null);
              }}
            >
              Leave
            </button>
          </span>
        )}
      </header>
      {renaming && active.group && (
        <form
          className="rename-form"
          onSubmit={async (e) => {
            e.preventDefault();
            if (
              await save({
                action: "chat-rename",
                chat: active.id,
                name: renaming,
              })
            )
              setRenaming("");
          }}
        >
          <input
            value={renaming}
            onChange={(e) => setRenaming(e.target.value)}
            maxLength={40}
            required
          />
          <button className="primary">Save name</button>
        </form>
      )}
      <div className="bubbles" ref={thread}>
        {active.hasOlder && messages[0] && (
          <button
            type="button"
            className="link load-older"
            onClick={() =>
              save({
                action: "chat-history",
                chat: chatId,
                before: messages[0].id,
              })
            }
          >
            Load earlier messages
          </button>
        )}
        {messages.map((message) => {
          const mine = message.uid === chatMe;
          const author = person(message.uid) || user;
          const parent = data.posts?.find((post) => post.id === message.reply);
          return (
            <article
              key={message.id}
              className={"bubble" + (mine ? " mine" : "")}
            >
              {!mine && <Avatar p={author} />}
              <div>
                {!mine && active.id === "squad" && (
                  <small>{author.name.split(" ")[0]}</small>
                )}
                {parent && <blockquote>{parent.text || "Photo"}</blockquote>}
                {message.text && <p>{message.text}</p>}
                {(message.image || message.photo) && (
                  <img
                    alt="Photo"
                    className="snap"
                    src={
                      message.photo
                        ? "data:image/jpeg;base64," + message.photo
                        : (chatId === "squad"
                            ? "/api/photo/"
                            : "/api/chat-photo/") + message.id
                    }
                  />
                )}
                <time>{when(message.time, clock)}</time>
                {chatId === "squad" && (
                  <button className="link" onClick={() => respond(message)}>
                    Reply
                  </button>
                )}
              </div>
            </article>
          );
        })}
        {!messages.length && (
          <p className="empty-chat">No messages yet. Say hello.</p>
        )}
        {active.typing?.map((id) => (
          <div className="typing-pop" key={id}>
            <Avatar p={person(id) || user} />
            <span className="dots">
              <i />
              <i />
              <i />
            </span>
          </div>
        ))}
      </div>
      {viewing ? (
        <p className="composer view-only">
          Read only while viewing this account.
        </p>
      ) : (
        <form
          className="composer"
          onSubmit={async (e) => {
            e.preventDefault();
            const text = e.target.message.value.trim();
            if (!text && !photo) return fail("Add a message or photo");
            const ok = await save(
              chatId === "squad"
                ? {
                    action: "post",
                    topic: "Chat",
                    text,
                    photo,
                    reply: reply?.id,
                    as: actingAs !== chatMe ? actingAs : undefined,
                  }
                : { action: "chat-post", chat: chatId, text, photo },
            );
            if (ok) {
              e.target.reset();
              attach(null);
              respond(null);
              pingTyping(chatId, false);
            }
          }}
        >
          {reply && chatId === "squad" && (
            <button
              type="button"
              className="reply-chip"
              onClick={() => respond(null)}
            >
              Replying to {person(reply.uid)?.name} <X size={14} />
            </button>
          )}
          {postAs && chatId === "squad" && !preview && (
            <label className="post-as">
              <span>Post as</span>
              <select
                value={actingAs}
                onChange={(e) => setActAs(Number(e.target.value))}
              >
                {people
                  .filter((p) => p.id === me || delegated.has(p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                      {p.id === chatMe ? " (you)" : ""}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {photo && (
            <button
              type="button"
              className="composer-photo"
              onClick={() => attach(null)}
            >
              <img width="72" src={"data:image/jpeg;base64," + photo} />
              <X size={14} />
            </button>
          )}
          <div className="composer-bar">
            <label className="icon-btn" aria-label="Add photo">
              <Camera size={18} />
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
            <textarea
              name="message"
              rows={1}
              maxLength={1500}
              placeholder={
                chatId === "squad"
                  ? "Message everyone"
                  : "Message " + active.name
              }
              onChange={() => pingTyping(chatId, true)}
            />
            <button className="send-btn" aria-label="Send">
              <Send size={17} />
            </button>
          </div>
        </form>
      )}
    </section>
  ) : (
    <section className="conversation empty">
      <MessageCircle size={36} />
      <h2>Pick a chat</h2>
      <p>Message everyone, or search a name to start a chat.</p>
    </section>
  );

  return (
    <div className={"messenger" + (active ? " open" : "")}>
      {list}
      {conversation}
    </div>
  );
}
