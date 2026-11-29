import { useEffect, useMemo, useRef, useState, type CSSProperties, type Ref } from "react";
import { ArrowDownRight, ArrowUpRight, BookHeart, CalendarDays, Camera, ChevronLeft, ChevronRight, Compass, Images, MapPin, Pause, Play, RotateCcw, Route, Search, X } from "lucide-react";
import { useReducedMotion } from "motion/react";
import { cityGeoDefaults, type CoupleContent, type MemoryAlbum, type MemoryEvent, type Photo } from "../content";
import { aiEngine, aiFallbacks } from "../aiEngine";
import { buildCityArchives, eventKindLabels, formatDate, getEventCover } from "../domain";
import { useAiResult } from "../hooks/useAiResult";
import { EmptyState } from "../components/Primitives";
import "./MapView.css";

type MapTab = "stories" | "albums" | "photos" | "timeline";
type MapMode = "route" | "albums" | "photos";
type Replay = { index: number; phase: "stop" | "travel"; paused: boolean };
type AtlasPoint = { x: number; y: number };

const travelDuration = 1250;
const stopDuration = 900;
const reducedStopDuration = 1650;

const mapTabs: Array<{ id: MapTab; label: string; icon: typeof BookHeart }> = [
  { id: "stories", label: "故事", icon: BookHeart },
  { id: "albums", label: "相册", icon: Images },
  { id: "photos", label: "照片", icon: Camera },
  { id: "timeline", label: "时间线", icon: CalendarDays }
];

const mapModes: Array<{ id: MapMode; label: string; icon: typeof BookHeart }> = [
  { id: "route", label: "轨迹", icon: Route },
  { id: "albums", label: "相册", icon: Images },
  { id: "photos", label: "照片", icon: Camera }
];
const photoPageSize = 18;

const normalizeText = (value = "") => value.trim().toLowerCase();
const thumbUrl = (url: string) => {
  const marker = "/love-photos/";
  if (!url.includes(marker) || url.startsWith("data:") || url.startsWith("blob:")) {
    return url;
  }

  const assetPath = url.split(marker)[1] ?? "";
  return assetPath.includes("/") ? url : url.replace(marker, "/love-photo-thumbs/");
};
const uniqueById = <T extends { id: string }>(items: T[]) => Array.from(new Map(items.map((item) => [item.id, item])).values());
const stageYear = (value?: string) => value?.slice(0, 4) ?? "----";
const compactDate = (value?: string) => value ? formatDate(value).replace(/\//g, ".") : "待记录";
const relationshipDay = (startDate: string, date: string) => {
  const elapsedDays = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) / 86_400_000;
  return elapsedDays >= 0 ? elapsedDays + 1 : undefined;
};
const mapAlbumTitle = (album?: MemoryAlbum) => {
  if (!album) {
    return undefined;
  }
  if (!/\d{6,}/.test(album.title)) {
    return album.title;
  }
  const chapters = album.chapterTitles.filter(Boolean).slice(0, 2).join(" · ");
  return chapters || album.tags.find((tag) => tag !== album.city) || album.title;
};

const textForEvent = (event: MemoryEvent) =>
  [
    event.title,
    event.date,
    event.summary,
    event.city,
    eventKindLabels[event.kind],
    ...event.tags
  ].filter(Boolean).join(" ");

const textForAlbum = (album: MemoryAlbum) =>
  [
    album.title,
    album.date,
    album.city,
    album.province,
    album.country,
    album.summary,
    ...album.tags,
    ...album.chapterTitles
  ].filter(Boolean).join(" ");

const textForPhoto = (photo: Photo) =>
  [
    photo.title,
    photo.date,
    photo.caption,
    photo.story,
    photo.location,
    photo.category,
    ...(photo.archiveTags ?? [])
  ].filter(Boolean).join(" ");

const matchesTokens = (text: string, tokens: string[], rawQuery: string) => {
  if (!rawQuery) {
    return true;
  }
  const normalized = normalizeText(text);
  return normalized.includes(rawQuery) || tokens.every((token) => normalized.includes(token));
};

type MapStage = { date: string; title: string; summary: string; cover?: string; eventId?: string };

function mapAiContext(content: CoupleContent): CoupleContent {
  const hidden = content.events.filter((event) => event.visibility === "private");
  const events = content.events.filter((event) => event.visibility !== "private");
  const privateEvents = new Set(hidden.map((event) => event.id));
  const claimedAlbums = new Set(events.flatMap((event) => event.linkedAlbumIds));
  const claimedPhotos = new Set(events.flatMap((event) => event.linkedPhotoIds));
  const privateAlbums = new Set(hidden.flatMap((event) => event.linkedAlbumIds).filter((id) => !claimedAlbums.has(id)));
  const privatePhotos = new Set(hidden.flatMap((event) => event.linkedPhotoIds).filter((id) => !claimedPhotos.has(id)));

  for (const album of content.albums) {
    if (album.eventId && privateEvents.has(album.eventId)) privateAlbums.add(album.id);
  }

  return {
    ...content,
    events,
    albums: content.albums.filter((album) => !privateAlbums.has(album.id)),
    photos: content.photos.filter((photo) => !privatePhotos.has(photo.id) &&
      !(photo.eventId && privateEvents.has(photo.eventId)) && !(photo.albumId && privateAlbums.has(photo.albumId))),
    journalEntries: [],
    mailbox: [],
    messages: [],
    wishes: [],
    occasions: [],
    timeCapsules: [],
    quests: []
  };
}

export function MapView({
  content,
  focusCity,
  onEventOpen
}: {
  content: CoupleContent;
  focusCity?: string | null;
  onEventOpen: (eventId: string) => void;
}) {
  const searchContent = useMemo(() => mapAiContext(content), [content]);
  const allCities = useMemo(() => buildCityArchives(content), [content]);
  const cities = useMemo(() => {
    const mappableCities = allCities.filter((city) => city.city !== "日常" && Boolean(cityGeoDefaults[city.city]));
    return mappableCities.length ? mappableCities : allCities;
  }, [allCities]);

  const cityStageDates = useMemo(() => {
    const stageDates = new Map<string, string>();
    for (const city of cities) {
      const cityKey = normalizeText(city.city);
      const albumDates = content.albums
        .filter((album) => album.city === city.city)
        .map((album) => album.date);
      const photoDates = content.photos
        .filter((photo) => normalizeText(photo.location).includes(cityKey))
        .map((photo) => photo.date);
      const eventDates = city.events
        .filter((event) => event.kind !== "promise" || event.linkedAlbumIds.length || event.linkedPhotoIds.length)
        .map((event) => event.date);
      const stageDate = [...albumDates, ...photoDates, ...eventDates]
        .filter(Boolean)
        .sort((a, b) => b.localeCompare(a))[0] ?? city.latestDate;
      stageDates.set(city.city, stageDate);
    }
    return stageDates;
  }, [cities, content.albums, content.photos]);

  const routeCities = useMemo(
    () => [...cities].sort((a, b) => {
      if (a.city === "日常") return 1;
      if (b.city === "日常") return -1;
      return (cityStageDates.get(a.city) ?? a.latestDate).localeCompare(cityStageDates.get(b.city) ?? b.latestDate);
    }),
    [cities, cityStageDates]
  );
  const defaultCity = cities.find((city) => city.city !== "日常")?.city ?? cities[0]?.city ?? "日常";
  const [activeCity, setActiveCity] = useState(defaultCity);
  const [activeTab, setActiveTab] = useState<MapTab>("stories");
  const [mapMode, setMapMode] = useState<MapMode>("route");
  const [replay, setReplay] = useState<Replay | null>(null);
  const [mapQuery, setMapQuery] = useState("");
  const [photoPage, setPhotoPage] = useState({ city: "", query: "", limit: photoPageSize });
  const normalizedQuery = normalizeText(mapQuery);
  const searchInput = useRef<HTMLInputElement>(null);
  const archiveHeading = useRef<HTMLHeadingElement>(null);
  const postcardFlip = useRef<HTMLButtonElement>(null);
  const filmstrip = useRef<HTMLDivElement>(null);
  const traveler = useRef<HTMLSpanElement>(null);
  const liveLeg = useRef<SVGLineElement>(null);
  const elapsedInPhase = useRef(0);
  const reduceMotion = useReducedMotion();
  const localResult = useMemo(
    () => normalizedQuery ? aiFallbacks.route.memoryMap(mapQuery, content) : null,
    [content, mapQuery, normalizedQuery]
  );

  const searchResult = useAiResult(
    async () => ({
      query: normalizedQuery,
      result: normalizedQuery ? await aiEngine.route.memoryMap(mapQuery, searchContent) : null
    }),
    { query: normalizedQuery, result: localResult },
    [searchContent, mapQuery, normalizedQuery],
    450
  );
  const semanticResult = searchResult.query === normalizedQuery ? searchResult.result : null;

  const searchVocabulary = useMemo(
    () => Array.from(new Set([
      ...cities.map((city) => city.city),
      ...cities.flatMap((city) => city.tags),
      ...Object.values(eventKindLabels),
      "相册",
      "照片",
      "旅行",
      "吃饭",
      "纪念日",
      "日常"
    ].map(normalizeText).filter(Boolean))),
    [cities]
  );

  const queryTokens = useMemo(() => {
    if (!normalizedQuery) {
      return [];
    }
    const spaced = normalizedQuery.split(/\s+/).filter(Boolean);
    const extracted = [
      ...searchVocabulary.filter((token) => normalizedQuery.includes(token)),
      ...(normalizedQuery.match(/\b\d{4}\b/g) ?? [])
    ];
    return Array.from(new Set(extracted.length ? extracted : spaced));
  }, [normalizedQuery, searchVocabulary]);

  const matchedEventIds = useMemo(() => {
    if (!normalizedQuery) {
      return new Set<string>();
    }
    const localIds = cities.flatMap((city) =>
      city.events.filter((event) => matchesTokens(`${city.city} ${textForEvent(event)}`, queryTokens, normalizedQuery)).map((event) => event.id)
    );
    return new Set([...localIds, ...(localResult?.matchedEventIds ?? []), ...(semanticResult?.matchedEventIds ?? [])]);
  }, [cities, normalizedQuery, queryTokens, localResult, semanticResult]);

  useEffect(() => {
    if (focusCity && cities.some((city) => city.city === focusCity)) {
      setReplay(null);
      setActiveCity(focusCity);
      setActiveTab("stories");
    }
  }, [cities, focusCity]);

  useEffect(() => {
    if (!cities.length || cities.some((city) => city.city === activeCity)) {
      return;
    }
    setActiveCity(defaultCity);
  }, [activeCity, cities, defaultCity]);

  useEffect(() => {
    if (!replay || replay.paused) return;

    const { index, phase } = replay;
    const origin = routeCities[index];
    const destination = routeCities[index + 1];
    const startedAt = performance.now() - elapsedInPhase.current;
    let completed = false;

    function advance() {
      completed = true;
      elapsedInPhase.current = 0;
      if (!destination) {
        setReplay(null);
      } else if (phase === "travel") {
        setActiveCity(destination.city);
        setActiveTab(destination.events.length ? "timeline" : "albums");
        setReplay({ index: index + 1, phase: "stop", paused: false });
      } else {
        setReplay({ index, phase: "travel", paused: false });
      }
    }

    if (phase === "stop") {
      const duration = reduceMotion ? reducedStopDuration : stopDuration;
      const timeout = window.setTimeout(advance, Math.max(0, duration - elapsedInPhase.current));
      return () => {
        window.clearTimeout(timeout);
        if (!completed) elapsedInPhase.current = Math.min(duration, performance.now() - startedAt);
      };
    }

    const dot = traveler.current;
    const line = liveLeg.current;
    if (reduceMotion || !origin || !destination || !dot || !line) {
      advance();
      return;
    }

    let frameId = 0;
    const draw = (now: number) => {
      elapsedInPhase.current = Math.max(0, Math.min(travelDuration, now - startedAt));
      const fraction = elapsedInPhase.current / travelDuration;
      const progress = fraction * fraction * (3 - 2 * fraction);
      const x = origin.x + (destination.x - origin.x) * progress;
      const y = origin.y + (destination.y - origin.y) * progress;
      dot.style.left = `${x}%`;
      dot.style.top = `${y}%`;
      line.setAttribute("x2", String(x));
      line.setAttribute("y2", String(y));

      if (fraction >= 1) advance();
      else frameId = window.requestAnimationFrame(draw);
    };
    frameId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(frameId);
  }, [replay, reduceMotion, routeCities]);

  const active = cities.find((city) => city.city === activeCity) ?? cities[0] ?? null;
  const activeCityIndex = Math.max(0, cities.findIndex((city) => city.city === active?.city));
  const activeRouteIndex = Math.max(0, routeCities.findIndex((city) => city.city === active?.city));
  const routePoints = routeCities.map((city) => `${city.x},${city.y}`).join(" ");
  const readRoutePoints = routeCities.slice(0, activeRouteIndex + 1).map((city) => `${city.x},${city.y}`).join(" ");
  const legOrigin = replay?.phase === "travel" && !reduceMotion && routeCities[replay.index + 1]
    ? routeCities[replay.index]
    : undefined;
  const cityPreviewMap = useMemo(() => {
    const previews = new Map<string, { cover: string; albums: MemoryAlbum[]; photos: Photo[] }>();
    for (const city of cities) {
      const eventIds = new Set(city.events.map((event) => event.id));
      const linkedAlbumIds = new Set(city.events.flatMap((event) => event.linkedAlbumIds));
      const linkedPhotoIds = new Set(city.events.flatMap((event) => event.linkedPhotoIds));
      const albums = uniqueById(content.albums.filter((album) => album.city === city.city || linkedAlbumIds.has(album.id)));
      const albumIds = new Set(albums.map((album) => album.id));
      const photos = uniqueById(content.photos.filter((photo) =>
        linkedPhotoIds.has(photo.id) ||
        (photo.eventId ? eventIds.has(photo.eventId) : false) ||
        (photo.albumId ? albumIds.has(photo.albumId) : false) ||
        normalizeText(photo.location).includes(normalizeText(city.city))
      ));

      previews.set(city.city, {
        cover: city.events[0] ? getEventCover(content, city.events[0]) : albums[0]?.coverUrl ?? photos[0]?.url ?? content.config.heroImage,
        albums,
        photos
      });
    }
    return previews;
  }, [cities, content]);
  const activePreview = active ? cityPreviewMap.get(active.city) : undefined;

  const matchedCityNames = useMemo(() => {
    if (!normalizedQuery) return new Set<string>();

    return new Set(cities.filter((city) => {
      const preview = cityPreviewMap.get(city.city);
      return matchesTokens(`${city.city} ${city.shortLabel}`, queryTokens, normalizedQuery) ||
        localResult?.matchedCities.includes(city.city) ||
        semanticResult?.matchedCities.includes(city.city) ||
        city.events.some((event) => matchedEventIds.has(event.id)) ||
        preview?.albums.some((album) => matchesTokens(textForAlbum(album), queryTokens, normalizedQuery)) ||
        preview?.photos.some((photo) => matchesTokens(`${city.city} ${textForPhoto(photo)}`, queryTokens, normalizedQuery));
    }).map((city) => city.city));
  }, [cities, cityPreviewMap, matchedEventIds, normalizedQuery, queryTokens, localResult, semanticResult]);

  useEffect(() => {
    if (matchedCityNames.size && !matchedCityNames.has(activeCity)) {
      const city = cities.find((item) => matchedCityNames.has(item.city));
      if (!city) return;

      const preview = cityPreviewMap.get(city.city);
      const hasMatchingStory = city.events.some((event) => matchedEventIds.has(event.id));
      const hasMatchingAlbum = preview?.albums.some((album) => matchesTokens(textForAlbum(album), queryTokens, normalizedQuery));
      setActiveCity(city.city);
      setActiveTab(hasMatchingStory ? "stories" : hasMatchingAlbum ? "albums" : "photos");
    }
  }, [activeCity, cities, cityPreviewMap, matchedCityNames, matchedEventIds, normalizedQuery, queryTokens]);

  useEffect(() => {
    const container = filmstrip.current;
    const frame = container?.querySelector<HTMLElement>(".is-active");
    if (!container || !frame || container.scrollWidth <= container.clientWidth) return;

    const containerBounds = container.getBoundingClientRect();
    const frameBounds = frame.getBoundingClientRect();
    if (frameBounds.left < containerBounds.left || frameBounds.right > containerBounds.right) {
      container.scrollLeft += frameBounds.left - containerBounds.left - (container.clientWidth - frameBounds.width) / 2;
    }
  }, [activeRouteIndex]);

  const cityStageMap = useMemo(() => {
    const stages = new Map<string, MapStage>();
    for (const city of cities) {
      const preview = cityPreviewMap.get(city.city);
      const stageDate = cityStageDates.get(city.city) ?? city.latestDate;
      const album = preview?.albums.find((item) => item.date === stageDate);
      const event = city.events.find((item) => item.date === stageDate);
      const photo = preview?.photos.find((item) => item.date === stageDate);

      if (album) {
        const related = city.events.find((item) => item.id === album.eventId || item.linkedAlbumIds.includes(album.id));
        stages.set(city.city, { date: album.date, title: mapAlbumTitle(album) ?? album.title, summary: album.summary, cover: album.coverUrl, eventId: related?.id });
      } else if (event) {
        stages.set(city.city, { date: event.date, title: event.title, summary: event.summary, cover: getEventCover(content, event), eventId: event.id });
      } else if (photo) {
        const related = city.events.find((item) => item.id === photo.eventId || item.linkedPhotoIds.includes(photo.id));
        stages.set(city.city, { date: photo.date, title: photo.title, summary: photo.story || photo.caption, cover: photo.url, eventId: related?.id });
      } else {
        stages.set(city.city, { date: stageDate, title: city.city, summary: "", cover: preview?.cover });
      }
    }
    return stages;
  }, [cities, cityPreviewMap, cityStageDates, content]);

  const cityOnlyQuery = Boolean(active && [active.city, active.shortLabel].some((name) => normalizeText(name) === normalizedQuery));

  const filteredEvents = useMemo(
    () => active?.events.filter((event) => !normalizedQuery || cityOnlyQuery || matchedEventIds.has(event.id)) ?? [],
    [active, cityOnlyQuery, matchedEventIds, normalizedQuery]
  );
  const filteredAlbums = useMemo(
    () => activePreview?.albums.filter((album) => cityOnlyQuery || matchesTokens(textForAlbum(album), queryTokens, normalizedQuery)) ?? [],
    [activePreview, cityOnlyQuery, normalizedQuery, queryTokens]
  );
  const filteredPhotos = useMemo(
    () => activePreview?.photos.filter((photo) => cityOnlyQuery || matchesTokens(`${active?.city ?? ""} ${textForPhoto(photo)}`, queryTokens, normalizedQuery)) ?? [],
    [active?.city, activePreview, cityOnlyQuery, normalizedQuery, queryTokens]
  );
  const photoLimit = photoPage.city === active?.city && photoPage.query === normalizedQuery ? photoPage.limit : photoPageSize;
  const timelineEvents = useMemo(() => filteredEvents.toSorted((a, b) => a.date.localeCompare(b.date)), [filteredEvents]);

  const activeStage = active ? cityStageMap.get(active.city) : undefined;
  const previousStop = routeCities[activeRouteIndex - 1];
  const nextStop = routeCities[activeRouteIndex + 1];
  const activeGeo = active && active.city !== "日常" ? cityGeoDefaults[active.city] : undefined;
  const hasSearch = Boolean(normalizedQuery);
  const isReplaying = Boolean(replay && !replay.paused);
  const quickChips = Array.from(new Set([
    ...cities.slice(0, 3).map((city) => city.city),
    "吃饭",
    "纪念日"
  ]));

  const changeQuery = (query: string) => {
    setReplay(null);
    setMapQuery(query);
  };

  const toggleReplay = () => {
    if (replay) {
      setReplay((current) => current && { ...current, paused: !current.paused });
      return;
    }
    const first = routeCities[0];
    if (!first || routeCities.length < 2) return;
    setMapQuery("");
    setActiveCity(first.city);
    setActiveTab(first.events.length ? "timeline" : "albums");
    setMapMode("route");
    elapsedInPhase.current = 0;
    setReplay({ index: 0, phase: "stop", paused: false });
  };

  const wanderCity = () => {
    if (!cities.length) {
      return;
    }
    const nextIndex = cities.length === 1
      ? 0
      : (activeCityIndex + 1 + Math.floor(Math.random() * (cities.length - 1))) % cities.length;
    const nextCity = cities[nextIndex];
    if (!nextCity) {
      return;
    }
    setMapQuery("");
    chooseCity(nextCity.city, "albums", "albums");
  };

  const chooseCity = (city: string, tab?: MapTab, mode?: MapMode) => {
    const archive = cities.find((item) => item.city === city);
    const archiveTab = archive && !archive.eventCount && archive.albumCount ? "albums" : "stories";
    setReplay(null);
    if (hasSearch && !matchedCityNames.has(city)) setMapQuery("");
    setActiveCity(city);
    setActiveTab(tab ?? (mapMode === "route" ? archiveTab : mapMode));
    if (mode) setMapMode(mode);
  };

  const chooseRouteStage = (city: string) => chooseCity(city, "timeline", "route");

  const openCityArchive = () => {
    setReplay(null);
    archiveHeading.current?.focus({ preventScroll: true });
    archiveHeading.current?.scrollIntoView({ block: "start" });
  };

  const openPostcard = () => {
    setReplay(null);
    postcardFlip.current?.focus({ preventScroll: true });
    postcardFlip.current?.scrollIntoView({ block: "center" });
  };

  return (
    <div className="view-stack map-room atlas-fieldbook">
      <header className="atlas-heading">
        <div>
          <h1>来路档案</h1>
          <p>
            <strong className="atlas-number">{cities.length}</strong> 个地点
            <span className="atlas-heading__dot" aria-hidden="true">·</span>
            <strong className="atlas-number">{content.photos.length}</strong> 张照片
          </p>
        </div>
        <div className="atlas-search" role="search" aria-label="查找旅行回忆">
          <div className="map-searchbar">
            <Search size={18} aria-hidden="true" />
            <input
              ref={searchInput}
              type="search"
              aria-label="地图搜索"
              placeholder="搜城市、年份或回忆"
              value={mapQuery}
              onChange={(event) => changeQuery(event.target.value)}
            />
            {mapQuery && (
              <button type="button" aria-label="清空地图搜索" onClick={() => {
                changeQuery("");
                searchInput.current?.focus();
              }}>
                <X size={17} aria-hidden="true" />
              </button>
            )}
          </div>
          <div className="map-search-chips" aria-label="地点搜索建议">
            {quickChips.map((chip) => (
              <button
                key={chip}
                type="button"
                aria-pressed={normalizedQuery === normalizeText(chip)}
                onClick={() => changeQuery(normalizedQuery === normalizeText(chip) ? "" : chip)}
              >
                {chip}
              </button>
            ))}
          </div>
          {hasSearch && (
            <p className="atlas-search__status" role="status">
              {matchedCityNames.size
                ? <>{matchedCityNames.size} 个相关地点</>
                : semanticResult ? "未找到相关地点，试试其他关键词。" : "正在查找回忆…"}
            </p>
          )}
        </div>
      </header>

      <section className="atlas-layout" aria-label="足迹和城市档案">
        <div className="atlas-stage">
          <section className="atlas-city-index" aria-label="地点列表">
            <h2><MapPin size={17} aria-hidden="true" /> 沿途地点</h2>
            <div className="city-rail__list">
              {routeCities.map((city) => (
                <button
                  key={city.city}
                  type="button"
                  aria-current={active?.city === city.city ? "location" : undefined}
                  className={hasSearch && matchedCityNames.size && !matchedCityNames.has(city.city) ? "is-dimmed" : undefined}
                  onClick={() => chooseCity(city.city)}
                >
                  {city.city}
                </button>
              ))}
            </div>
            {active && (
              <button className="atlas-city-jump" type="button" onClick={openCityArchive}>
                看{active.city}档案 <ArrowDownRight size={16} aria-hidden="true" />
              </button>
            )}
          </section>

          <div className="atlas-canvas" role="group" aria-label="回忆路线示意图" data-traveling={legOrigin ? "true" : undefined}>
            <MapTerrain route={routePoints} readRoute={readRoutePoints} legOrigin={legOrigin} legRef={liveLeg} />
            {legOrigin && (
              <span className="atlas-traveler" ref={traveler} style={{ left: `${legOrigin.x}%`, top: `${legOrigin.y}%` }} aria-hidden="true">
                <span className="atlas-traveler__core" />
              </span>
            )}
            <Compass className="atlas-compass" size={38} strokeWidth={1} aria-hidden="true" />
            {active && (
              <div className="atlas-map-meta">
                <button className="atlas-map-caption" type="button" aria-label={"看" + active.city + "明信片"} onClick={openPostcard}>
                  <strong>{active.city}</strong>
                  {activeStage?.date && <time dateTime={activeStage.date}>{compactDate(activeStage.date)}</time>}
                  <ArrowDownRight size={17} aria-hidden="true" />
                </button>
                {activeGeo && <p className="atlas-map-coordinate" aria-label={"北纬 " + activeGeo.lat.toFixed(2) + " 度，东经 " + activeGeo.lng.toFixed(2) + " 度"}>
                  {activeGeo.lat.toFixed(2)}° N <span>·</span> {activeGeo.lng.toFixed(2)}° E
                </p>}
              </div>
            )}
            {routeCities.map((city) => (
              <button
                key={city.city}
                type="button"
                className={[
                  "atlas-pin",
                  city.x > 30 && city.x < 50 ? "atlas-pin--offset" : "",
                  hasSearch && matchedCityNames.size && !matchedCityNames.has(city.city) ? "is-dimmed" : ""
                ].filter(Boolean).join(" ")}
                style={{ "--pin-x": city.x + "%", "--pin-y": city.y + "%" } as CSSProperties}
                aria-current={active?.city === city.city ? "location" : undefined}
                onClick={() => chooseCity(city.city)}
              >
                <span className="atlas-pin__dot" aria-hidden="true">
                  {active?.city === city.city && <span className="atlas-pin__arrival" />}
                </span>
                <strong>{city.city}</strong>
              </button>
            ))}
            {!active && <p className="atlas-canvas-empty">带地点的回忆会出现在这里。</p>}
          </div>

          <div className="atlas-controls">
            <div className="map-mode-switch" role="group" aria-label="地图探索模式">
              {mapModes.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" aria-pressed={mapMode === id} onClick={() => {
                  setReplay(null);
                  setMapMode(id);
                  setActiveTab(id === "route" ? "timeline" : id);
                }}>
                  <Icon size={17} aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            <div className="atlas-actions">
              <button type="button" className="atlas-wander" aria-label="随便逛一站" title="随便逛一站" onClick={wanderCity} disabled={cities.length < 2}>
                <Compass size={17} aria-hidden="true" /> <span>随便逛一站</span>
              </button>
              <button type="button" className="atlas-replay" onClick={toggleReplay} disabled={routeCities.length < 2}>
                {isReplaying ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
                {isReplaying ? "暂停回看" : replay ? "继续回看" : "按时间回看"}
              </button>
            </div>
          </div>

          {active && activeStage && (
            <div className="atlas-viewfinder">
              <CityPostcard
                key={active.city}
                city={active.city}
                stage={activeStage}
                day={relationshipDay(content.config.startDate, activeStage.date)}
                flipRef={postcardFlip}
                onInspect={() => setReplay(null)}
                onEventOpen={onEventOpen}
              />
              {mapMode === "route" && !hasSearch && routeCities.length > 1 && (
                <div className="atlas-postcard-navigation" role="group" aria-label="按站阅读">
                  <button type="button" aria-disabled={!previousStop} onClick={() => previousStop && chooseRouteStage(previousStop.city)}>
                    <ChevronLeft size={18} aria-hidden="true" />
                    <span>上一站{previousStop && <strong>{previousStop.city}</strong>}</span>
                  </button>
                  <button type="button" aria-disabled={!nextStop} onClick={() => nextStop && chooseRouteStage(nextStop.city)}>
                    <span>下一站{nextStop && <strong>{nextStop.city}</strong>}</span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="atlas-sheet">
          {mapMode !== "route" && active && (
            <div className="atlas-mode-film" aria-label={active.city + (mapMode === "photos" ? "照片预览" : "相册预览")}>
              {mapMode === "photos" && filteredPhotos.slice(0, 4).map((photo) => (
                <button key={photo.id} type="button" onClick={openCityArchive} aria-label={"前往照片档案：" + photo.title}>
                  <AtlasPicture source={photo.url} alt="" />
                </button>
              ))}
              {mapMode === "albums" && filteredAlbums.slice(0, 4).map((album) => (
                <button key={album.id} type="button" onClick={openCityArchive} aria-label={"前往相册档案：" + album.title}>
                  <AtlasPicture source={album.coverUrl} alt="" />
                  <span>{mapAlbumTitle(album)}</span>
                </button>
              ))}
            </div>
          )}

          {routeCities.length > 0 && (
            <section className="atlas-filmstrip" aria-label="旅行时间胶片">
              <div className="atlas-filmstrip__control">
                <label htmlFor="atlas-range">旅行时间胶片</label>
                <input
                  id="atlas-range"
                  type="range"
                  min={0}
                  max={Math.max(routeCities.length - 1, 0)}
                  value={activeRouteIndex}
                  disabled={routeCities.length < 2}
                  aria-label="拖动旅行时间线"
                  aria-valuetext={active ? stageYear(activeStage?.date) + " " + active.city : undefined}
                  onChange={(event) => {
                    const city = routeCities[Number(event.currentTarget.value)];
                    if (city) chooseRouteStage(city.city);
                  }}
                />
                <span className="atlas-number" aria-live="polite" aria-atomic="true">
                  {activeRouteIndex + 1} / {routeCities.length}
                </span>
              </div>
              <div className="atlas-filmstrip__frames" ref={filmstrip}>
                {routeCities.map((city) => {
                  const stage = cityStageMap.get(city.city);
                  const isActive = active?.city === city.city;
                  return (
                    <button
                      key={city.city}
                      type="button"
                      className={isActive ? "is-active" : undefined}
                      aria-current={isActive ? "step" : undefined}
                      onClick={() => chooseRouteStage(city.city)}
                    >
                      <AtlasPicture source={stage?.cover} alt="" />
                      <span>
                        {stage?.date && <time dateTime={stage.date}>{compactDate(stage.date)}</time>}
                        <strong>{city.city}</strong>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <aside className="atlas-archive" aria-label="城市档案">
          {active ? (
            <>
              <section className="atlas-records" aria-labelledby="atlas-records-title">
                <header>
                  <h2 id="atlas-records-title" ref={archiveHeading} tabIndex={-1}>{active.city}档案</h2>
                  <p>{filteredEvents.length} 段故事 · {filteredAlbums.length} 本相册 · {filteredPhotos.length} 张照片</p>
                </header>
                <div className="city-memory-tabs" role="group" aria-label={active.city + "内容类型"}>
                  {mapTabs.map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={activeTab === id}
                      onClick={() => {
                        setReplay(null);
                        setActiveTab(id);
                      }}
                    >
                      <Icon size={16} aria-hidden="true" /> {label}
                    </button>
                  ))}
                </div>

                {activeTab === "stories" && (filteredEvents.length ? (
                  <ol className="atlas-stories">
                    {filteredEvents.map((event) => (
                      <li key={event.id}>
                        <button type="button" onClick={() => onEventOpen(event.id)}>
                          <AtlasPicture source={getEventCover(content, event)} alt="" />
                          <span><small>{formatDate(event.date)} · {eventKindLabels[event.kind]}</small><strong>{event.title}</strong></span>
                          <ArrowUpRight size={17} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <EmptyState title={hasSearch ? "没有匹配的故事" : "这里还没有故事"}>可以浏览这座城市的相册和照片。</EmptyState>
                ))}

                {activeTab === "albums" && (filteredAlbums.length ? (
                  <div className="atlas-albums">
                    {filteredAlbums.map((album) => (
                      <figure key={album.id}>
                        <AtlasPicture source={album.coverUrl} alt="" />
                        <figcaption>
                          <small>{formatDate(album.date)} · {album.photoCount} 张</small>
                          <strong>{mapAlbumTitle(album)}</strong>
                          {album.summary && <p>{album.summary}</p>}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                ) : (
                  <EmptyState title={hasSearch ? "没有匹配的相册" : "这里还没有相册"}>带地点的相册会出现在这里。</EmptyState>
                ))}

                {activeTab === "photos" && (filteredPhotos.length ? (
                  <>
                    <div className="atlas-photos">
                      {filteredPhotos.slice(0, photoLimit).map((photo) => (
                        <figure key={photo.id}>
                          <AtlasPicture source={photo.url} alt={photo.title} />
                          <figcaption><small>{formatDate(photo.date)}</small><strong>{photo.title}</strong></figcaption>
                        </figure>
                      ))}
                    </div>
                    {photoLimit < filteredPhotos.length && (
                      <button className="atlas-photo-more" type="button" onClick={() =>
                        setPhotoPage({ city: active.city, query: normalizedQuery, limit: photoLimit + photoPageSize })
                      }>
                        查看更多照片（{photoLimit} / {filteredPhotos.length}）
                      </button>
                    )}
                  </>
                ) : (
                  <EmptyState title={hasSearch ? "没有匹配的照片" : "这里还没有照片"}>可以切回相册，或调整搜索关键词。</EmptyState>
                ))}

                {activeTab === "timeline" && (timelineEvents.length ? (
                  <ol className="atlas-timeline">
                    {timelineEvents.map((event) => (
                      <li key={event.id}>
                        <button type="button" onClick={() => onEventOpen(event.id)}>
                          <time dateTime={event.date}>{formatDate(event.date)}</time>
                          <strong>{event.title}</strong>
                          <ArrowUpRight size={16} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <EmptyState title={hasSearch ? "没有匹配的时间点" : "暂无时间线"}>带地点的故事会出现在这里。</EmptyState>
                ))}
              </section>
            </>
          ) : (
            <EmptyState title="还没有地点">记录回忆时填入城市，可以按地点找回来。</EmptyState>
          )}
        </aside>
      </section>
    </div>
  );
}

function AtlasPicture({ source, alt, eager = false }: { source?: string; alt: string; eager?: boolean }) {
  if (!source) return null;

  return (
    <img
      src={thumbUrl(source)}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding={eager ? "sync" : "async"}
      onError={(event) => {
        const img = event.currentTarget;
        if (img.getAttribute("src") !== source) img.src = source;
      }}
    />
  );
}

function CityPostcard({ city, stage, day, flipRef, onInspect, onEventOpen }: {
  city: string;
  stage: MapStage;
  day?: number;
  flipRef: Ref<HTMLButtonElement>;
  onInspect: () => void;
  onEventOpen: (eventId: string) => void;
}) {
  const [isBack, setIsBack] = useState(false);
  const { eventId, summary } = stage;

  return (
    <article className={isBack ? "atlas-postcard is-back" : "atlas-postcard"} aria-label={city + "明信片"}>
      <div className="atlas-postcard__stamp">
        <span className="atlas-postcard__place"><MapPin size={15} aria-hidden="true" /> {city}</span>
        {stage.date && <time dateTime={stage.date}>{compactDate(stage.date)}</time>}
      </div>
      {day !== undefined && <p className="atlas-postcard__day">在一起第 <strong className="atlas-number">{day.toLocaleString("zh-CN")}</strong> 天</p>}
      <div className="atlas-postcard__body" id="atlas-postcard-body">
        <div className="atlas-postcard__face" key={isBack ? "back" : "front"}>
          {isBack ? (
            <div className="atlas-postcard__message">
              <h2>{stage.title}</h2>
              <p>{summary || "这段回忆还没有文字。"}</p>
            </div>
          ) : (
            <figure className="atlas-postcard__memory">
              <AtlasPicture source={stage.cover} alt="" eager />
              <figcaption>
                <h2>{stage.title}</h2>
                {summary && <p className="atlas-postcard__excerpt">{summary}</p>}
              </figcaption>
            </figure>
          )}
        </div>
      </div>
      <div className="atlas-postcard__actions">
        <button className="atlas-postcard__flip" ref={flipRef} type="button" aria-controls="atlas-postcard-body" onClick={() => {
          onInspect();
          setIsBack((side) => !side);
        }}>
          <RotateCcw size={16} aria-hidden="true" /> {isBack ? "翻回正面" : "翻到背面"}
        </button>
        {eventId && <button type="button" onClick={() => onEventOpen(eventId)}>
          查看这段回忆 <ArrowUpRight size={16} aria-hidden="true" />
        </button>}
      </div>
    </article>
  );
}

function MapTerrain({ route, readRoute, legOrigin, legRef }: { route: string; readRoute: string; legOrigin?: AtlasPoint; legRef: Ref<SVGLineElement> }) {
  return (
    <svg className="atlas-terrain" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id="atlas-land-tone" x1="0%" x2="100%" y1="5%" y2="96%">
          <stop offset="0%" stopColor="#15234b" />
          <stop offset="52%" stopColor="#2c4780" />
          <stop offset="100%" stopColor="#162950" />
        </linearGradient>
        <pattern id="atlas-hatch" width="2.6" height="2.6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <path d="M0 0V2.6" className="atlas-terrain__hatch" />
        </pattern>
      </defs>
      <g className="atlas-terrain__graticule">
        <path d="M0 20H100M0 40H100M0 60H100M0 80H100M20 0V100M40 0V100M60 0V100M80 0V100" />
      </g>
      <path className="atlas-terrain__land" d="M0 0H100V61C92 58 87 63 84 69S75 74 74 81 64 82 62 88 48 89 44 94 32 94 30 100H0Z" />
      <path className="atlas-terrain__highland" d="M0 0H72C73 14 65 17 63 31S44 42 35 52 10 59 0 66Z" />
      <path fill="url(#atlas-hatch)" d="M0 0H72C73 14 65 17 63 31S44 42 35 52 10 59 0 66Z" />
      <g className="atlas-terrain__contours">
        <path d="M-5 13C17 20 26 3 44 12S63 21 75 12 94 12 105 2" />
        <path d="M-5 21C16 28 27 11 43 18S61 29 73 20 92 23 105 11" />
        <path d="M-4 30C12 37 23 24 38 27S54 38 67 30 90 34 105 23" />
        <path d="M-3 41C12 49 23 33 35 36S48 44 62 41 83 37 96 44" />
        <path d="M-3 54C18 61 17 45 33 46S43 54 57 51 73 46 99 53" />
        <path d="M0 65C13 70 20 59 31 57S47 65 60 60 68 54 98 60" />
        <path d="M1 74C16 79 23 66 36 68S50 74 64 68 82 68 92 65" />
        <path d="M0 85C13 93 27 75 38 78S52 82 63 76 71 75 79 70" />
        <path d="M0 95C13 100 29 87 40 89S58 89 71 81" />
      </g>
      <path className="atlas-terrain__river" d="M-3 47C11 45 13 51 21 54S33 51 43 56 58 69 66 65 79 64 85 59 91 45 104 44" />
      <path className="atlas-terrain__river atlas-terrain__river--tributary" d="M59 20C54 28 59 36 56 42S49 48 49 59M25 83C30 78 26 67 35 64S43 64 47 58" />
      <polyline className="atlas-terrain__route" points={route} />
      <polyline className="atlas-terrain__route atlas-terrain__route--trail" points={readRoute} />
      {legOrigin && (
        <line className="atlas-terrain__route atlas-terrain__route--leg" ref={legRef}
          x1={legOrigin.x} y1={legOrigin.y} x2={legOrigin.x} y2={legOrigin.y} />
      )}
    </svg>
  );
}
