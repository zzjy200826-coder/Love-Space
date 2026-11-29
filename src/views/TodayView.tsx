import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ArrowDownRight, ArrowLeft, ArrowRight, CalendarDays, Heart, Image, Mail, MapPin, Orbit, PenLine } from "lucide-react";
import { seedContent, seedCustomization, type CoupleContent, type DailyMood, type MemoryEvent } from "../content";
import { formatDate, formatDateKey, getEventCity, moodMeta, type AppView, type NextOccasion } from "../domain";
import { selectTodayMemoryTrail } from "../domain/memoryTrails";
import { MemoryTrail, type FilmFrame } from "./MemoryTrail";

const MemoryPlanet = lazy(() => import("./MemoryPlanet"));
const curatedTrail = seedCustomization.curatedTrail;

export function TodayView({
  content,
  daysTogether,
  nextOccasion,
  todayMood,
  onNavigate,
  onOpenRecord,
  onEventOpen,
  onMailboxOpen,
  onWriteMemoryLetter,
  onSaveMood
}: {
  content: CoupleContent;
  daysTogether: number;
  nextOccasion: NextOccasion | null;
  todayMood: DailyMood | null;
  onNavigate: (view: AppView) => void;
  onOpenRecord: () => void;
  onEventOpen: (eventId: string) => void;
  onMailboxOpen: () => void;
  onWriteMemoryLetter: (event: MemoryEvent) => void;
  onSaveMood: (mood: Omit<DailyMood, "id" | "date">) => void;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPlanetOpen, setIsPlanetOpen] = useState(false);
  const [isMoodOpen, setIsMoodOpen] = useState(false);
  const [isOccasionOpen, setIsOccasionOpen] = useState(false);
  const memories = useMemo(() => {
    const photosById = new Map(content.photos.map((photo) => [photo.id, photo.url]));
    const coversByAlbum = new Map(content.albums.map((album) => [album.id, album.coverUrl]));
    return [...content.events].sort((a, b) => b.date.localeCompare(a.date)).map((event) => {
      const cover = event.cover
        || event.linkedAlbumIds.map((id) => coversByAlbum.get(id)).find(Boolean)
        || event.linkedPhotoIds.map((id) => photosById.get(id)).find(Boolean);
      return { event, cover };
    });
  }, [content.albums, content.events, content.photos]);
  const featured = memories
    .filter(({ cover }) => cover)
    .sort((a, b) => Number(Boolean(b.event.linkedAlbumIds.length)) - Number(Boolean(a.event.linkedAlbumIds.length)))
    .slice(0, 4);
  const selectedIndex = Math.max(0, featured.findIndex(({ event }) => event.id === selectedId));
  const current = featured[selectedIndex];
  const trail = useMemo(() => selectTodayMemoryTrail(content), [content]);
  const filmFrames: FilmFrame[] = trail?.curated && curatedTrail ? curatedTrail.filmStills.flatMap(({ number, label }) => {
    const photo = content.photos.find((item) => item.id === `real-${curatedTrail.folder}-${number}` &&
      item.albumId === curatedTrail.albumId && item.url === `/love-photos/${curatedTrail.folder}/${number}.jpg` &&
      !content.events.some((related) => related.id === item.eventId && related.visibility === "private"));
    return photo ? [{ photo: { id: photo.id, url: photo.url, thumbnailUrl: photo.url.replace("/love-photos/", "/love-photo-thumbs/"), alt: label }, label, date: photo.date }] : [];
  }) : [];
  const recent = memories.filter(({ event }) => event.id !== (trail?.event.id ?? featured[0]?.event.id)).slice(0, 2);
  const pendingLetters = content.mailbox.filter((letter) => !letter.response && !letter.replies?.length).length;
  const mood = todayMood ? moodMeta[todayMood.mood] : null;
  const dateLabel = new Intl.DateTimeFormat("zh-CN", { month: "long", day: "numeric", weekday: "long" }).format(new Date());
  const moodAuthor = content.config.myNickname?.trim() || "我";
  const partner = content.config.partnerNickname?.trim() || "TA";
  const myMood = content.dailyMoods.find((entry) => entry.author === moodAuthor && entry.date === todayMood?.date);
  const heroTitle = content.config.heroTitle?.trim();
  const usesCustomTitle = Boolean(heroTitle && heroTitle !== seedContent.config.heroTitle);
  const heroBackdrop = content.config.heroImage !== seedContent.config.heroImage ? content.config.heroImage : undefined;

  const movePhoto = (direction: number) => {
    const index = (selectedIndex + direction + featured.length) % featured.length;
    setSelectedId(featured[index]?.event.id ?? null);
  };

  const actions = (
    <div className="journal-intro__actions">
      <button type="button" className="journal-primary" onClick={onOpenRecord}>
        <PenLine size={17} /> 写一条记录
      </button>
      <button type="button" className="journal-link" onClick={onMailboxOpen}>
        <Mail size={17} />{pendingLetters ? `${pendingLetters} 封待回应` : "打开信箱"} <ArrowRight size={15} />
      </button>
    </div>
  );

  return (
    <div className="journal-home today-room">
      <section className="journal-cover story-welcome" aria-labelledby="journal-title">
        {heroBackdrop && <img className="story-welcome__backdrop" src={heroBackdrop} alt="" />}
        <div className="story-welcome__inner">
          <p className="story-welcome__date">{dateLabel}</p>
          <h1 id="journal-title">{usesCustomTitle ? heroTitle : <>我们的<em>小宇宙</em></>}</h1>
          {content.config.heroSubtitle && <p className="story-welcome__subtitle">{content.config.heroSubtitle}</p>}
          <div className="story-couple" aria-label="我们的昵称">
            <Person name={moodAuthor} side="first" />
            <span className="story-couple__heart" aria-hidden="true"><Heart size={19} fill="currentColor" /></span>
            <Person name={partner} side="second" />
          </div>
          <div className="story-clock-card">
            <TogetherClock startDate={content.config.startDate} daysTogether={daysTogether} />
            {actions}
          </div>
        </div>
      </section>

      <div className="journal-overview">
        <section className="journal-recent" aria-labelledby="recent-title">
          <header className="journal-section-heading">
            <h2 id="recent-title">最近的回忆</h2>
            <button type="button" className="journal-link" onClick={() => onNavigate("memory")}>全部回忆 <ArrowRight size={16} /></button>
          </header>
          {recent.length ? (
            <div className="journal-recent__list">
              {recent.map(({ event, cover }) => (
                <button className="journal-memory" type="button" key={event.id} onClick={() => onEventOpen(event.id)}>
                  {cover ? (
                    <div className="journal-memory__image"><JournalPhoto key={cover} url={cover} /></div>
                  ) : (
                    <div className="journal-memory__note">
                      <PenLine size={16} aria-hidden="true" />
                      <p>{event.summary || event.title}</p>
                    </div>
                  )}
                  <div className="journal-memory__caption">
                    <MemoryDate event={event} />
                    <strong>{event.title}</strong>
                  </div>
                  <ArrowRight className="journal-memory__arrow" size={17} />
                </button>
              ))}
            </div>
          ) : <p className="journal-empty">写一条记录，把今天放进回忆。</p>}
        </section>

        <section className="journal-agenda" aria-labelledby="agenda-title">
          <header className="journal-section-heading"><h2 id="agenda-title">往后的日子</h2></header>
          {nextOccasion && (
            <>
              <button type="button" className="journal-agenda__row" aria-expanded={isOccasionOpen} aria-controls="journal-occasion" onClick={() => setIsOccasionOpen(!isOccasionOpen)}>
                <CalendarDays size={19} />
                <span><strong>{nextOccasion.occasion.title}</strong><small>{nextOccasion.daysLeft === 0 ? "就在今天" : `还有 ${nextOccasion.daysLeft} 天`}</small></span>
                <ArrowDownRight size={16} />
              </button>
              <div className="journal-occasion" id="journal-occasion" hidden={!isOccasionOpen}>
                <time dateTime={nextOccasion.targetDate}>{formatDate(nextOccasion.targetDate)}</time>
                {nextOccasion.occasion.note && <p>{nextOccasion.occasion.note}</p>}
              </div>
            </>
          )}
          <button type="button" className="journal-agenda__row" aria-expanded={isMoodOpen} aria-controls="journal-moods" onClick={() => setIsMoodOpen(!isMoodOpen)}>
            <Heart size={19} />
            <span><strong>今日心情</strong><small>{myMood ? moodMeta[myMood.mood].label : "给今天选一个心情"}</small></span>
            <ArrowDownRight size={16} />
          </button>
          <div className="journal-moods" id="journal-moods" hidden={!isMoodOpen}>
            {(Object.keys(moodMeta) as DailyMood["mood"][]).map((key) => (
              <button
                key={key}
                type="button"
                aria-pressed={myMood?.mood === key}
                onClick={() => onSaveMood({ author: moodAuthor, mood: key, note: myMood?.note ?? "", needsHug: key === "hug" })}
              >
                {moodMeta[key].label}
              </button>
            ))}
          </div>
          <button type="button" className="journal-agenda__row" onClick={() => onNavigate("map")}>
            <MapPin size={19} />
            <span><strong>走过的地方</strong><small>打开记忆地图</small></span>
            <ArrowRight size={16} />
          </button>
        </section>
      </div>

      {trail ? (
        <div className="journal-feature story-feature-trail">
          <MemoryTrail
            key={`${trail.event.id}:${trail.photos[0].id}:${trail.photos[1]?.id ?? ""}`}
            trail={trail}
            frames={filmFrames}
            onOpenEvent={onEventOpen}
            onWrite={onWriteMemoryLetter}
          />
        </div>
      ) : (
        <figure className="journal-feature" aria-label="精选回忆">
          <button
            type="button"
            className="journal-feature__image"
            aria-label={current ? `打开回忆：${current.event.title}` : "打开回忆档案"}
            onClick={() => current ? onEventOpen(current.event.id) : onNavigate("memory")}
          >
            <JournalPhoto key={current?.cover || content.config.heroImage} url={current?.cover || content.config.heroImage} />
            <span className="journal-feature__open"><ArrowDownRight size={23} /></span>
          </button>
          <figcaption className="journal-feature__footer">
            <div aria-live="polite" aria-atomic="true">
              {current && <MemoryDate event={current.event} />}
              <strong>{current?.event.title || "回忆档案"}</strong>
            </div>
            {featured.length > 1 && (
              <div className="journal-pagination" aria-label="切换精选回忆">
                <button type="button" aria-label="上一段回忆" onClick={() => movePhoto(-1)}><ArrowLeft size={17} /></button>
                <span aria-hidden="true">{selectedIndex + 1} / {featured.length}</span>
                <button type="button" aria-label="下一段回忆" onClick={() => movePhoto(1)}><ArrowRight size={17} /></button>
              </div>
            )}
          </figcaption>
        </figure>
      )}

      <section className="journal-planet" aria-label="记忆星球">
        <button type="button" className="journal-agenda__row" aria-expanded={isPlanetOpen} aria-controls="journal-planet-scene" onClick={() => setIsPlanetOpen(!isPlanetOpen)}>
          <Orbit size={19} />
          <span><strong>记忆星球</strong><small>{isPlanetOpen ? "收起星球" : "打开星球"}</small></span>
          <ArrowDownRight size={17} />
        </button>
        <div className="journal-planet__scene" id="journal-planet-scene" hidden={!isPlanetOpen}>
          {isPlanetOpen && (
            <>
              <div className="journal-planet__stand-in" aria-hidden="true"><Heart fill="currentColor" size={42} /></div>
              <Suspense fallback={<span className="journal-planet__status" role="status">星球正在加载…</span>}>
                <MemoryPlanet days={daysTogether} storyCount={memories.length} wishCount={content.wishes.filter((wish) => wish.status !== "done").length} tone={mood?.tone || "rose"} />
              </Suspense>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

function Person({ name, side }: { name: string; side: "first" | "second" }) {
  const initial = name === "TA" ? "TA" : Array.from(name)[0];
  return (
    <div className={`story-person story-person--${side}`}>
      <span className="story-person__avatar" aria-hidden={name !== initial}>{initial}</span>
      {name !== initial && <strong>{name}</strong>}
    </div>
  );
}

function TogetherClock({ startDate, daysTogether }: { startDate: string; daysTogether: number }) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const clock = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(clock);
  }, []);

  const start = Date.parse(`${startDate}T00:00:00Z`);
  const day = (Date.parse(`${formatDateKey(now)}T00:00:00Z`) - start) / 86_400_000;
  const validStart = Number.isFinite(start);
  const days = validStart ? Math.max(0, day + 1) : daysTogether;
  const clockParts = [
    [days.toLocaleString("zh-CN"), "天"],
    [String(day < 0 ? 0 : now.getHours()).padStart(2, "0"), "小时"],
    [String(day < 0 ? 0 : now.getMinutes()).padStart(2, "0"), "分"],
    [String(day < 0 ? 0 : now.getSeconds()).padStart(2, "0"), "秒"]
  ];

  return (
    <div className="story-clock">
      <p>我们在一起</p>
      <div className="story-clock__numbers">
        {clockParts.map(([value, unit]) => <span key={unit}><strong>{value}</strong> <small>{unit}</small></span>)}
      </div>
      {validStart && <p className="story-clock__start">始于 <time dateTime={startDate}>{formatDate(startDate)}</time></p>}
    </div>
  );
}

function MemoryDate({ event }: { event: MemoryEvent }) {
  const city = getEventCity(event);
  return <span className="journal-memory-date"><time dateTime={event.date}>{formatDate(event.date)}</time>{city !== "日常" && ` · ${city}`}</span>;
}

function JournalPhoto({ url }: { url?: string }) {
  const thumb = url?.replace("/love-photos/", "/love-photo-thumbs/");
  const [source, setSource] = useState(thumb);
  if (!source) {
    return <span className="journal-photo-placeholder"><Image size={24} aria-hidden="true" /></span>;
  }
  return (
    <img
      src={source}
      alt=""
      loading="lazy"
      decoding="async"
      onError={() => setSource(source === url ? undefined : url)}
      draggable={false}
    />
  );
}
