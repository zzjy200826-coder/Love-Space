import { useMemo, useState } from "react";
import { MapPin, Route } from "lucide-react";
import type { CoupleContent } from "../content";
import { buildCityArchives, formatDate, getEventCover } from "../domain";
import { EmptyState, SectionHeader, StatTile, Tag } from "../components/Primitives";

export function MapView({
  content,
  onEventOpen
}: {
  content: CoupleContent;
  onEventOpen: (eventId: string) => void;
}) {
  const cities = useMemo(() => buildCityArchives(content), [content]);
  const [activeCity, setActiveCity] = useState(cities[0]?.city ?? "日常");
  const active = cities.find((city) => city.city === activeCity) ?? cities[0] ?? null;

  return (
    <div className="view-stack">
      <section className="map-hero">
        <SectionHeader eyebrow="Memory Map" title="先找地点，再打开那天的证据">
          地图不再只是装饰，每个城市都能回到关联事件、照片、日记和相册。
        </SectionHeader>
        <div className="summary-tiles">
          <StatTile value={cities.length} label="地点" />
          <StatTile value={content.events.length} label="事件" />
          <StatTile value={content.photos.length} label="照片" />
          <StatTile value={content.journalEntries.length} label="日记" />
        </div>
      </section>

      <section className="map-layout">
        <div className="route-board">
          <header>
            <Route size={20} />
            <strong>Memory Route</strong>
            <span>{cities.length} 站</span>
          </header>
          <div className="route-canvas">
            {cities.map((city, index) => (
              <button
                className={active?.city === city.city ? "map-marker is-active" : "map-marker"}
                style={{ left: `${city.x}%`, top: `${city.y}%` }}
                key={city.city}
                type="button"
                onClick={() => setActiveCity(city.city)}
              >
                <span>{String(index + 1).padStart(2, "0")}</span>
                <strong>{city.shortLabel}</strong>
              </button>
            ))}
          </div>
        </div>

        <aside className="city-panel">
          {active ? (
            <>
              <span>City Archive</span>
              <h3>{active.city}</h3>
              <p>{active.eventCount} 个事件 · {active.albumCount} 本相册 · {active.photoCount} 张照片 · 最新 {formatDate(active.latestDate)}</p>
              <div className="tag-row">
                {active.tags.map((tag) => <Tag key={tag}>{tag}</Tag>)}
              </div>
              <div className="city-event-list">
                {active.events.map((event) => (
                  <button key={event.id} type="button" onClick={() => onEventOpen(event.id)}>
                    <img src={getEventCover(content, event)} alt="" />
                    <div>
                      <span>{formatDate(event.date)}</span>
                      <strong>{event.title}</strong>
                      <p>{event.summary}</p>
                    </div>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <EmptyState title="还没有地点">创建事件时填入城市，地图会自动生成路线。</EmptyState>
          )}
        </aside>
      </section>

      <section className="city-index">
        <SectionHeader eyebrow="Route Index" title="城市索引" />
        <div className="city-index-grid">
          {cities.map((city, index) => (
            <button key={city.city} type="button" onClick={() => setActiveCity(city.city)}>
              <MapPin size={18} />
              <span>{String(index + 1).padStart(2, "0")}</span>
              <strong>{city.city}</strong>
              <small>{city.eventCount} 事件 · {city.latestDate}</small>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
