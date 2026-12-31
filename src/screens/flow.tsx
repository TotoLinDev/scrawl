"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { drawingStore } from "@/lib/drawing";
import type { Tee } from "@/lib/finish";
import { askService, makeTryOn, type Order, type Service } from "@/lib/live";
import { CameraScreen } from "./camera";
import { CodeScreen } from "./code";
import { ConsentScreen } from "./consent";
import { DesignsScreen } from "./designs";
import { PhotoScreen, ResultScreen, StickerScreen, WaitScreen } from "./looks";
import { DamagedScreen, ReceivedScreen, SendScreen, type Turns } from "./relay";
import { Studio } from "./studio";

type Screen =
  | { name: "designs" | "draw" | "damaged" | "consent" | "code" | "camera" | "wait" }
  | { name: "photo"; problem: string | null }
  | { name: "result"; image: string }
  | { name: "sticker"; reason: string | null }
  | { name: "received"; packed: string }
  | { name: "send"; turns: Turns; link: string; back: Screen };

/** A picture made in this browser, and its address for showing it. */
type Picture = { blob: Blob; url: string };

const STOPPED = "You stopped waiting, so here is a sticker.";

/** The whole journey runs on one page. This holds what must survive a change of screen. */
export function Flow() {
  const [screen, setScreen] = useState<Screen>({ name: "designs" });
  const [tee, setTee] = useState<Picture | null>(null);
  const [photo, setPhoto] = useState<Picture | null>(null);
  const [hasConsent, setHasConsent] = useState(false);

  // On a new screen, screen readers and the keyboard start at the heading.
  const shown = useRef(screen.name);
  useEffect(() => {
    if (shown.current === screen.name) return;
    shown.current = screen.name;
    document.querySelector("h1")?.focus();
  }, [screen.name]);

  const service = useRef<Service>("unavailable");
  useEffect(() => {
    void askService().then((answer) => {
      service.current = answer;
    });
  }, []);

  /** The try-on being made, and what stops the wait for it. */
  const order = useRef<Order | null>(null);
  const waiting = useRef<AbortController | null>(null);
  const product = useRef<Blob | null>(null);
  /** Whoever has no code plays on with stickers, and is not asked again. */
  const hasNoCode = useRef(false);

  // Whoever has drawn before goes on with that.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows what is saved
    if (drawingStore.get().strokes.length > 0) setScreen({ name: "draw" });
  }, []);

  // A tee from a friend comes in the part of the address behind the #, which browsers keep to
  // themselves: no server sees the drawing, not even ours.
  useEffect(() => {
    function receive() {
      const packed = location.hash.slice(1);
      if (!packed) return;
      waiting.current?.abort();
      setScreen(drawingStore.receive(packed) ? { name: "received", packed } : { name: "damaged" });
    }
    receive();
    addEventListener("hashchange", receive);
    return () => removeEventListener("hashchange", receive);
  }, []);

  const open = (name: "designs" | "draw" | "consent" | "code" | "camera" | "wait") => setScreen({ name });

  function startBlank() {
    history.replaceState(null, "", location.pathname);
    drawingStore.leave();
    open("draw");
  }

  function send() {
    const link = `${location.origin}${location.pathname}#${drawingStore.pack()}`;
    setScreen({ name: "send", turns: drawingStore.turns(), link, back: screen });
  }

  function show(blob: Blob, before: Picture | null) {
    if (before) URL.revokeObjectURL(before.url);
    return { blob, url: URL.createObjectURL(blob) };
  }

  function finish(made: Tee) {
    setTee(show(made.cutOut, tee));
    product.current = made.product;
    order.current = null;
    goOn(photo, hasConsent);
  }

  /** To the first step that is still missing. The photo is only sent after consent. */
  function goOn(photo: Picture | null, hasConsent: boolean) {
    const isLive = service.current !== "unavailable" && !hasNoCode.current;
    if (isLive && service.current === "needs_code") open("code");
    else if (isLive && !hasConsent) open("consent");
    else if (!photo) open("camera");
    else if (isLive) setScreen({ name: "photo", problem: null });
    else setScreen({ name: "sticker", reason: null });
  }

  function takePhoto(blob: Blob) {
    const taken = show(blob, photo);
    setPhoto(taken);
    order.current = null;
    goOn(taken, hasConsent);
  }

  async function wear() {
    if (!photo || !product.current) return;
    order.current ??= {
      photo: photo.blob,
      tee: product.current,
      requestId: crypto.randomUUID(),
    };
    open("wait");
    waiting.current = new AbortController();
    const outcome = await makeTryOn(order.current, waiting.current.signal);
    switch (outcome?.kind) {
      case "ready":
        return setScreen({ name: "result", image: outcome.image });
      case "needs-code":
        service.current = "needs_code";
        return open("code");
      case "bad-photo":
        // The same request would only fail again.
        order.current = null;
        return setScreen({ name: "photo", problem: outcome.message });
      case "no-try-on":
        order.current = null;
        return setScreen({ name: "sticker", reason: outcome.message });
    }
  }

  switch (screen.name) {
    case "designs":
      return <DesignsScreen onDraw={() => open("draw")} />;
    case "draw":
      return <Studio onFinish={finish} onSend={send} onDesigns={() => open("designs")} />;
    case "received":
      return (
        <ReceivedScreen
          key={screen.packed}
          cut={drawingStore.get().cut}
          turns={drawingStore.get().before}
          onDraw={() => open("draw")}
          onWear={finish}
          onBlank={startBlank}
        />
      );
    case "damaged":
      return <DamagedScreen onBlank={startBlank} />;
    case "send":
      return (
        <SendScreen
          cut={drawingStore.get().cut}
          turns={screen.turns}
          link={screen.link}
          hasPhoto={screen.back.name !== "draw"}
          onBack={() => setScreen(screen.back)}
        />
      );
    case "consent":
      return (
        <ConsentScreen
          onBack={() => open("draw")}
          onAgree={() => {
            setHasConsent(true);
            goOn(photo, true);
          }}
        />
      );
    case "code":
      return (
        <CodeScreen
          tee={tee!.url}
          onBack={() => open("draw")}
          onOpen={() => {
            service.current = "available";
            goOn(photo, hasConsent);
          }}
          onSticker={() => {
            hasNoCode.current = true;
            goOn(photo, hasConsent);
          }}
        />
      );
    case "camera":
      return <CameraScreen tee={tee!.url} onPhoto={takePhoto} onBack={() => open("draw")} />;
    case "photo":
      return (
        <PhotoScreen
          photo={photo!.url}
          problem={screen.problem}
          onUse={() => void wear()}
          onAgain={() => open("camera")}
          onBack={() => open("draw")}
        />
      );
    case "wait":
      return (
        <WaitScreen
          photo={photo!.url}
          tee={tee!.url}
          onStop={() => {
            waiting.current?.abort();
            setScreen({ name: "sticker", reason: STOPPED });
          }}
        />
      );
    case "result":
      return (
        <ResultScreen
          image={screen.image}
          onSend={send}
          onDraw={() => open("draw")}
          onAgain={() => open("camera")}
        />
      );
    case "sticker":
      return (
        <StickerScreen
          photo={photo!.url}
          tee={tee!.url}
          reason={screen.reason}
          onSend={send}
          onDraw={() => open("draw")}
          onAgain={() => open("camera")}
        />
      );
  }
}
