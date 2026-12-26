import React, { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

const formats = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];
const chunkSize = 1024 * 1024;
const maxMemoBytes = 24 * chunkSize;
const uploads = new WeakMap();

function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("Could not read the voice memo"));
    reader.onload = () => resolve(reader.result.split(",", 2)[1]);
    reader.readAsDataURL(blob);
  });
}

export async function uploadMemo(blob, request) {
  if (!blob) return blob;
  if (blob.size > maxMemoBytes) throw Error("The voice memo exceeds 24 MB.");
  const upload = uploads.get(blob) ?? crypto.randomUUID();
  uploads.set(blob, upload);
  const parts = Math.ceil(blob.size / chunkSize);
  for (let part = 0; part < parts; part++) {
    const data = await base64(
      blob.slice(part * chunkSize, (part + 1) * chunkSize),
    );
    await request("journal", { action: "memo-chunk", upload, part, data });
  }
  return { type: blob.type.split(";")[0], upload, parts };
}

export function MemoPlayer({ source, size, label }) {
  const [state, setState] = useState(null);
  const active = useRef(null);
  useEffect(
    () => () => {
      const load = active.current;
      load?.abort();
      if (load?.url) URL.revokeObjectURL(load.url);
    },
    [],
  );
  if (size <= 2 * chunkSize)
    return <audio controls preload="none" src={source} aria-label={label} />;
  if (state?.url) return <audio controls src={state.url} aria-label={label} />;

  async function load() {
    const controller = new AbortController();
    active.current = controller;
    setState({ loading: true });
    const chunks = [];
    try {
      let mediaType;
      for (let offset = 0; offset < size; offset += chunkSize) {
        const end = Math.min(offset + chunkSize, size) - 1;
        const response = await fetch(source, {
          headers: { Range: `bytes=${offset}-${end}` },
          signal: controller.signal,
        });
        if (
          response.status !== 206 ||
          response.headers.get("Content-Range") !==
            `bytes ${offset}-${end}/${size}`
        )
          throw Error(
            "Could not load this voice memo. Refresh the journal and try again.",
          );
        mediaType = response.headers.get("Content-Type");
        chunks.push(await response.blob());
      }
      if (controller.signal.aborted) return;
      controller.url = URL.createObjectURL(
        new Blob(chunks, { type: mediaType }),
      );
      setState({ url: controller.url });
    } catch (e) {
      if (!controller.signal.aborted) setState({ error: e.message });
    }
  }
  return (
    <div className="journal-memo-load">
      <button
        type="button"
        className="link"
        onClick={load}
        disabled={state?.loading}
      >
        {state?.loading ? "Loading voice memo…" : "Load voice memo"}
      </button>
      {state?.error && <p role="alert">{state.error}</p>}
    </div>
  );
}

export function VoiceMemo({
  memo,
  existing,
  existingSize,
  onChange,
  onActive,
  disabled,
}) {
  const [status, setStatus] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [url, setUrl] = useState(null);
  const current = useRef(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      const session = current.current;
      clearInterval(session?.clock);
      session?.stream.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (!memo) {
      setUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(memo);
    setUrl(objectUrl);
    return () => URL.revokeObjectURL(objectUrl);
  }, [memo]);

  async function record() {
    setError("");
    setStatus("Starting");
    onActive(true);
    let stream;
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw Error(
          "Voice recording needs a supported browser and microphone.",
        );
      const format = formats.find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      if (!format)
        throw Error(
          "This browser doesn’t support a compatible recording format.",
        );
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const recorder = new MediaRecorder(stream, {
        mimeType: format,
        audioBitsPerSecond: 48000,
      });
      const chunks = [];
      let failed = false;
      let bytes = 0;
      recorder.ondataavailable = (event) => {
        if (!event.data.size) return;
        chunks.push(event.data);
        bytes += event.data.size;
        if (
          bytes >= maxMemoBytes - 256 * 1024 &&
          recorder.state === "recording"
        ) {
          setError(
            "Recording reached the file size limit. You can save the memo now.",
          );
          recorder.stop();
        }
      };
      recorder.onerror = () => {
        failed = true;
        setError("Recording stopped unexpectedly. Try again.");
      };
      recorder.onstop = () => {
        clearInterval(current.current?.clock);
        stream.getTracks().forEach((track) => track.stop());
        current.current = null;
        if (!mounted.current) return;
        setStatus("");
        onActive(false);
        if (failed) return;
        const blob = new Blob(chunks, {
          type: (chunks[0]?.type || recorder.mimeType).split(";")[0],
        });
        if (!blob.size) setError("No audio was recorded. Try again.");
        else if (blob.size > maxMemoBytes)
          setError("This recording is too large. Try a shorter memo.");
        else onChange(blob);
      };
      recorder.start(1000);
      const start = Date.now();
      current.current = {
        recorder,
        stream,
        clock: setInterval(() => {
          const elapsed = Math.floor((Date.now() - start) / 1000);
          setSeconds(elapsed);
        }, 250),
      };
      setSeconds(0);
      setStatus("Recording");
    } catch (e) {
      stream?.getTracks().forEach((track) => track.stop());
      if (!mounted.current) return;
      setError(
        e.name === "NotAllowedError" || e.name === "SecurityError"
          ? "Allow microphone access in your browser to record."
          : e.message,
      );
      setStatus("");
      onActive(false);
    }
  }

  const source = memo ? url : memo === undefined ? existing : null;
  return (
    <div className="journal-memo">
      <h3>Voice memo</h3>
      {source && (
        <MemoPlayer
          key={source}
          source={source}
          size={memo ? 0 : existingSize}
          label="Preview voice memo"
        />
      )}
      <div className="journal-entry-actions">
        {status === "Recording" ? (
          <button
            className="link"
            type="button"
            onClick={() => {
              const recorder = current.current?.recorder;
              if (recorder?.state === "recording") recorder.stop();
            }}
          >
            <Square size={16} /> Stop recording
          </button>
        ) : (
          <button
            className="link"
            type="button"
            disabled={disabled || Boolean(status)}
            onClick={record}
          >
            <Mic size={16} />{" "}
            {source ? "Replace voice memo" : "Record voice memo"}
          </button>
        )}
        {source && !status && (
          <button
            className="link"
            type="button"
            disabled={disabled}
            onClick={() => onChange(null)}
          >
            Remove memo
          </button>
        )}
      </div>
      {status && (
        <small role="status">
          {status === "Recording"
            ? `Recording · ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
            : "Waiting for microphone…"}
        </small>
      )}

      {error && (
        <p role="alert" className="push-error">
          {error}
        </p>
      )}
    </div>
  );
}
