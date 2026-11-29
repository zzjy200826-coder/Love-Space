import { ArrowRight, ArrowUpRight, ImageOff, Mail } from "lucide-react";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import type { MemoryEvent } from "../content";
import { getEventCity } from "../domain";
import type { MemoryTrailPhoto, TodayMemoryTrail } from "../domain/memoryTrails";
import "./MemoryTrail.css";

type Stage = "table" | "photo" | "visit" | "letter";
type TrailStop = { stage: Stage; returnTo?: string };
export type FilmFrame = { photo: MemoryTrailPhoto; label: string; date: string };

export function MemoryTrail({ trail, frames, onOpenEvent, onWrite }: {
  trail: TodayMemoryTrail;
  frames: FilmFrame[];
  onOpenEvent: (id: string) => void;
  onWrite: (event: MemoryEvent) => void;
}) {
  const [stops, setStops] = useState<TrailStop[]>([{ stage: "table" }]);
  const [selectedFrame, setSelectedFrame] = useState<FilmFrame>();
  const surface = useRef<HTMLElement>(null);
  const nextFocus = useRef<string | null>(null);
  const stage = stops.at(-1)?.stage ?? "table";
  const [firstPhoto, secondPhoto] = trail.photos;
  const { curated, event, letter, title } = trail;
  const city = getEventCity(event);
  const date = event.date.replaceAll("-", ".");
  const placeAndDate = city === "日常" ? date : `${city} · ${date}`;
  const photoTitle = curated ? "树荫下的第一张照片" : "那天的第一张照片";
  const visitTitle = curated ? "隔着叶子再看一眼" : "同一天，再看一眼";
  const letterTitle = letter ? "后来写的信" : "写给那天的你";
  const labels: Record<Stage, string> = {
    table: "放映室",
    photo: selectedFrame?.label ?? "第一张照片",
    visit: curated ? "叶子后面" : "同一天的照片",
    letter: letterTitle
  };

  useLayoutEffect(() => {
    const focus = nextFocus.current;
    const root = surface.current;
    if (!focus || !root) return;
    nextFocus.current = null;

    const trigger = focus === "heading" ? null : root.querySelector<HTMLElement>(`[data-trail-trigger="${focus}"]`);
    const target = trigger ?? root.querySelector<HTMLElement>("[data-trail-heading]");
    target?.focus({ preventScroll: true });
    if (trigger) trigger.scrollIntoView({ block: "nearest", behavior: "instant" });
    else root.scrollIntoView({ block: "start", behavior: "instant" });
  }, [stops]);

  function go(next: Stage, trigger: string, restore = false) {
    if (next === stage) return;
    const earlier = stops.findIndex((stop) => stop.stage === next);
    nextFocus.current = restore && earlier >= 0 ? stops[earlier + 1]?.returnTo ?? "heading" : "heading";
    setStops(earlier >= 0 ? stops.slice(0, earlier + 1) : [...stops, { stage: next, returnTo: trigger }]);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    const previous = stops.at(-2);
    if (event.key !== "Escape" || !previous) return;
    event.preventDefault();
    event.stopPropagation();
    go(previous.stage, "", true);
  }

  function openPhoto(trigger: string, frame?: FilmFrame) {
    setSelectedFrame(frame);
    go("photo", trigger);
  }

  return (
    <section ref={surface} className="memory-trail journal-feature" data-stage={stage} aria-labelledby="memory-trail-title" onKeyDown={handleKeyDown}>
      {stage !== "table" && (
        <nav className="mt-trail" aria-label="回忆路径">
          <ol className="mt-trail-list">
            {stops.map(({ stage: stop }) => (
              <li key={stop}>
                {stop === stage ? <span aria-current="step">{labels[stop]}</span> : (
                  <button type="button" onClick={() => go(stop, "", true)}>{labels[stop]}</button>
                )}
              </li>
            ))}
          </ol>
          <button type="button" className="mt-info" aria-label="回忆详情，查看这段回忆" onClick={() => onOpenEvent(event.id)}>回忆详情</button>
        </nav>
      )}

      {stage === "table" && (
        <>
          <div className={`mt-table${curated ? " mt-table--curated" : ""}`}>
          <header className="mt-intro">
            <p className="mt-datum">
              {city !== "日常" && <span>{city}</span>}
              <time dateTime={event.date}>{date}</time>
            </p>
            <h2 id="memory-trail-title" data-trail-heading tabIndex={-1}>
              {curated ? <><span>树荫</span><span className="mt-title-tail">还在</span></> : title}
            </h2>
            <div className="mt-intro-actions">
              <button type="button" className="mt-play" data-trail-trigger="table-play" onClick={() => openPhoto("table-play")}>
                开始回看 <ArrowRight size={17} aria-hidden="true" />
              </button>
              <button type="button" className="mt-info" aria-label="回忆详情，查看这段回忆" onClick={() => onOpenEvent(event.id)}>回忆详情</button>
            </div>
          </header>
            <button type="button" className="mt-relic-primary" aria-label={photoTitle} data-trail-trigger="table-photo" onClick={() => openPhoto("table-photo")}>
              <TrailImage photo={firstPhoto} className="mt-cover-photo" decorative eager />
              <span className="mt-frame-corner" aria-hidden="true"><ArrowUpRight size={19} /></span>
            </button>
          </div>

          <section className="mt-index" aria-labelledby="mt-index-title">
            <h2 id="mt-index-title">影像索引</h2>
            <div className="mt-film">
              <button type="button" className="mt-reel mt-reel--selected" data-trail-trigger="index-photo" onClick={() => openPhoto("index-photo")}>
                <TrailImage photo={firstPhoto} thumbnail decorative />
                <span><strong>{photoTitle}</strong><time dateTime={event.date}>{date}</time></span>
              </button>
              {secondPhoto && (
                <button type="button" className="mt-reel mt-relic-contact" data-trail-trigger="table-visit" onClick={() => go("visit", "table-visit")}>
                  <TrailImage photo={secondPhoto} thumbnail decorative />
                  <span><strong>{visitTitle}</strong><time dateTime={event.date}>{date}</time></span>
                </button>
              )}
              {frames.map((frame) => (
                <button type="button" className="mt-reel" key={frame.photo.id} data-trail-trigger={frame.photo.id} onClick={() => openPhoto(frame.photo.id, frame)}>
                  <TrailImage photo={frame.photo} thumbnail decorative />
                  <span><strong>{frame.label}</strong><time dateTime={frame.date}>{frame.date.replaceAll("-", ".")}</time></span>
                </button>
              ))}
              <button type="button" className="mt-reel mt-relic-letter" data-trail-trigger="table-letter" aria-label={letterTitle} onClick={() => go("letter", "table-letter")}>
                <span className="mt-letter-cut"><Mail size={22} aria-hidden="true" /><span>{letterTitle}</span></span>
                <span><strong>{letter ? "打开信笺" : "留一封信给那天"}</strong><ArrowUpRight size={14} aria-hidden="true" /></span>
              </button>
            </div>
          </section>
        </>
      )}

      {stage === "photo" && (
        <div className="mt-stage" key="photo">
          <div className="mt-photo-opening">
            <figure>
              <TrailImage key={selectedFrame?.photo.id ?? firstPhoto.id} photo={selectedFrame?.photo ?? firstPhoto} className="mt-main-photo" eager />
              <figcaption>
                <h2 id="memory-trail-title" data-trail-heading tabIndex={-1}>{selectedFrame?.label ?? photoTitle}</h2>
                <time dateTime={selectedFrame?.date ?? event.date}>{selectedFrame ? `${city} · ${selectedFrame.date.replaceAll("-", ".")}` : placeAndDate}</time>
              </figcaption>
            </figure>
            <div className="mt-reading-links">
              {secondPhoto && (
                <button type="button" className="mt-text-link mt-photo-to-visit" data-trail-trigger="photo-visit" onClick={() => go("visit", "photo-visit")}>
                  {visitTitle} <ArrowUpRight size={16} aria-hidden="true" />
                </button>
              )}
              <button type="button" className="mt-text-link" data-trail-trigger="photo-letter" onClick={() => go("letter", "photo-letter")}>
                {letter ? "读后来写的信" : "写给那天的你"} <ArrowUpRight size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {stage === "visit" && secondPhoto && (
        <div className="mt-stage" key="visit">
          <header className="mt-return-head">
            <h2 id="memory-trail-title" data-trail-heading tabIndex={-1}>{visitTitle}</h2>
            {curated && <p>{city} · 同册两张</p>}
          </header>
          <div className="mt-compare">
            {[firstPhoto, secondPhoto].map((photo, index) => (
              <figure key={photo.id}>
                <TrailImage photo={photo} className="mt-compare-photo" eager />
                <figcaption><strong>{curated ? ["木架上", "叶子后面"][index] : ["第一张", "第二张"][index]}</strong><time dateTime={event.date}>{date}</time></figcaption>
              </figure>
            ))}
          </div>
          <div className="mt-reading-links">
            <button type="button" className="mt-text-link mt-visit-to-letter" data-trail-trigger="visit-letter" onClick={() => go("letter", "visit-letter")}>
              {letter ? "读后来写的信" : "写给那天的你"} <ArrowUpRight size={16} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {stage === "letter" && (
        <div className="mt-stage mt-letter-stage" key="letter">
          <article className="mt-letter">
            {letter && <div className="mt-letter-author">{letter.author} · <time dateTime={letter.date}>{letter.date.replaceAll("-", ".")}</time></div>}
            <h2 id="memory-trail-title" data-trail-heading tabIndex={-1}>{letterTitle}</h2>
            <div className="mt-letter-lines">
              {letter ? <p className="mt-letter-body">{letter.body}</p> : (
                <p>如果能回到那天，你想对身旁的人说什么？</p>
              )}
              <div className="mt-reading-links">
                {!letter && <button type="button" className="mt-text-link mt-compose" onClick={() => onWrite(event)}>开始写信 <ArrowUpRight size={17} aria-hidden="true" /></button>}
                <button type="button" className="mt-text-link mt-letter-to-photo" data-trail-trigger="letter-photo" onClick={() => openPhoto("letter-photo")}>
                  回到第一张照片
                </button>
              </div>
            </div>
          </article>
        </div>
      )}
    </section>
  );
}

function TrailImage({ photo, className, thumbnail, decorative, eager }: {
  photo: MemoryTrailPhoto;
  className?: string;
  thumbnail?: boolean;
  decorative?: boolean;
  eager?: boolean;
}) {
  const preferred = thumbnail ? photo.thumbnailUrl ?? photo.url : photo.url;
  const [failedSource, setFailedSource] = useState<string>();
  if (failedSource === photo.url) {
    return (
      <span className={`mt-image-missing ${className ?? ""}`} role={decorative ? undefined : "img"} aria-hidden={decorative} aria-label={decorative ? undefined : `${photo.alt}，照片暂不可用`}>
        <ImageOff size={20} aria-hidden="true" />
      </span>
    );
  }
  const src = failedSource === preferred ? photo.url : preferred;
  return (
    <img className={className} src={src} alt={decorative ? "" : photo.alt} loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined}
      decoding="async" draggable={false} style={!decorative && photo.aspectRatio ? { aspectRatio: photo.aspectRatio } : undefined}
      onError={() => setFailedSource(src)} />
  );
}
