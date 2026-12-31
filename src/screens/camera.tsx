import { useEffect, useEffectEvent, useRef, useState } from "react";
import { cameraProblem, closeCamera, openCamera, type CameraProblem } from "@/lib/camera";
import { capturePhoto, preparePhoto } from "@/lib/photo";
import { START } from "@/lib/sticker";
import { Frame, Pair } from "./frame";
import { PictureIcon } from "./icons";
import styles from "./camera.module.css";

type Status = "starting" | "on" | CameraProblem;

const MESSAGES: Record<Status, string> = {
  starting: "Say yes to the camera",
  on: "Line up with your tee",
  blocked: "The camera is blocked",
  missing: "No camera here",
  stopped: "The camera stopped",
  failed: "The camera did not start",
};
const FILE_FAILED = "That file did not open. Try a JPEG or PNG.";

/** Holding the phone, or leaning it on something and stepping back. */
const TIMERS = [3, 10];

type CameraScreenProps = {
  /** Address of the drawn tee, cut out. */
  tee: string;
  onPhoto: (photo: Blob) => void;
  onBack: () => void;
};

export function CameraScreen({ tee, onPhoto, onBack }: CameraScreenProps) {
  const [status, setStatus] = useState<Status>("starting");
  const [attempt, setAttempt] = useState(1);
  const [timer, setTimer] = useState(TIMERS[0]);
  const [count, setCount] = useState<number | null>(null);
  const [hasBadFile, setHasBadFile] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let isGone = false;
    let stream: MediaStream | undefined;
    openCamera()
      .then((opened) => {
        if (isGone) return closeCamera(opened);
        stream = opened;
        for (const track of opened.getTracks()) {
          track.onended = () => {
            setCount(null);
            setStatus("stopped");
          };
        }
        if (video.current) video.current.srcObject = opened;
      })
      .catch((error: unknown) => {
        if (!isGone) setStatus(cameraProblem(error));
      });
    return () => {
      isGone = true;
      if (stream) closeCamera(stream);
    };
  }, [attempt]);

  const tick = useEffectEvent(async (next: number) => {
    if (next > 0) return setCount(next);
    try {
      const photo = await capturePhoto(video.current!);
      if (video.current) onPhoto(photo);
    } catch {
      setCount(null);
      setStatus("failed");
    }
  });
  useEffect(() => {
    if (count === null) return;
    const second = setTimeout(() => tick(count - 1), 1000);
    return () => clearTimeout(second);
  }, [count]);

  async function takeFile(file: File) {
    try {
      const photo = await preparePhoto(file);
      // Whoever went back in the meantime stays there.
      if (picker.current) onPhoto(photo);
    } catch {
      setHasBadFile(true);
    }
  }

  const isUsable = status === "on" || status === "starting";
  const isCounting = count !== null;
  const pick = () => picker.current?.click();

  return (
    <Frame
      ground="sun"
      onBack={onBack}
      picture={
        <>
          {isUsable ? (
            <>
              {/* Mirrored, so the user's left is on the left. The photo itself is not. */}
              <video
                ref={video}
                className={styles.video}
                autoPlay
                muted
                playsInline
                aria-hidden="true"
                onPlaying={() => setStatus("on")}
              />
            </>
          ) : null}
          {/* A picture made in the browser has nothing for next/image to improve. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className={isUsable ? styles.ghost : styles.tee}
            style={
              isUsable
                ? { left: `${START.x * 100}%`, top: `${START.y * 100}%`, width: `${START.size * 100}%` }
                : undefined
            }
            data-on={status === "on"}
            src={tee}
            alt="Your tee"
          />
        </>
      }
    >
      {isCounting && (
        <p className={styles.count} aria-live="assertive" key={count}>
          {count}
        </p>
      )}
      <div role="status" className={isCounting ? styles.away : undefined}>
        <h1 tabIndex={-1} className={styles.message}>
          {hasBadFile ? FILE_FAILED : MESSAGES[status]}
        </h1>
      </div>
      {isUsable ? (
        <div className={isCounting ? `${styles.controls} ${styles.away}` : styles.controls}>
          <button className={styles.round} aria-label="Use a photo" disabled={isCounting} onClick={pick}>
            <PictureIcon />
          </button>
          <button
            className={styles.shutter}
            aria-label="Take photo"
            disabled={status !== "on" || isCounting}
            onClick={() => {
              setHasBadFile(false);
              setCount(timer);
            }}
          />
          <button
            className={styles.round}
            aria-label={`${timer}s timer`}
            disabled={isCounting}
            onClick={() => setTimer(timer === TIMERS[0] ? TIMERS[1] : TIMERS[0])}
          >
            {timer}s
          </button>
        </div>
      ) : (
        <Pair>
          <button
            className="second"
            onClick={() => {
              setHasBadFile(false);
              setStatus("starting");
              setAttempt(attempt + 1);
            }}
          >
            Try again
          </button>
          <button className="main" onClick={pick}>
            Use a photo
          </button>
        </Pair>
      )}
      {/* Naming the types makes iPhones hand over a JPEG instead of their own format. */}
      <input
        ref={picker}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        hidden
        onChange={({ target }) => {
          const file = target.files?.[0];
          // Emptied, so choosing the same file again also counts.
          target.value = "";
          if (file) void takeFile(file);
        }}
      />
    </Frame>
  );
}
