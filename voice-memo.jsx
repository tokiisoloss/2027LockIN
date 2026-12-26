import React, { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";

const formats = [
  "audio/webm;codecs=opus",
  "audio/mp4",
  "audio/ogg;codecs=opus",
];
const maxSeconds = 120;

export function encodeMemo(blob) {
  if (!blob) return Promise.resolve(blob);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("Could not read the voice memo"));
    reader.onload = () =>
      resolve({
        type: blob.type.split(";")[0],
        data: reader.result.split(",", 2)[1],
      });
    reader.readAsDataURL(blob);
  });
}

export function VoiceMemo({ memo, existing, onChange, onActive, disabled }) {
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
      recorder.ondataavailable = (event) => {
        if (event.data.size) chunks.push(event.data);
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
        else if (blob.size > 1536 * 1024)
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
          setSeconds(Math.min(elapsed, maxSeconds));
          if (elapsed >= maxSeconds && recorder.state === "recording")
            recorder.stop();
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
        <audio
          controls
          preload="none"
          src={source}
          aria-label="Preview voice memo"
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
            ? `Recording · ${seconds}s / ${maxSeconds}s`
            : "Waiting for microphone…"}
        </small>
      )}
      {!status && !source && <small>Up to 2 minutes.</small>}
      {error && (
        <p role="alert" className="push-error">
          {error}
        </p>
      )}
    </div>
  );
}
