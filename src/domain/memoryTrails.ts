import { seedCustomization } from "../content";
import type { CoupleConfig, CoupleContent, MailboxLetter, MemoryAlbum, MemoryEvent, Photo } from "../content";

export type MemoryTrailPhoto = {
  id: string;
  url: string;
  alt: string;
  thumbnailUrl?: string;
  aspectRatio?: number;
};

export type TodayMemoryTrail = {
  event: MemoryEvent;
  title: string;
  curated: boolean;
  photos: [MemoryTrailPhoto, ...MemoryTrailPhoto[]];
  letter?: MailboxLetter;
};

const curatedTrail = seedCustomization.curatedTrail;

const bundledPhotoRoot = "/love-photos/";
const bundledThumbnailRoot = "/love-photo-thumbs/";
const nameKey = (name?: string) => name?.trim().toLowerCase() ?? "";

function canReadLetter(letter: MailboxLetter, config: CoupleConfig) {
  if (letter.visibility === "shared") return true;
  if (letter.visibility && letter.visibility !== "letter") return false;

  const me = new Set(["我", nameKey(config.myNickname)].filter(Boolean));
  const partner = new Set(["对方", "你", "ta", nameKey(config.partnerNickname)].filter(Boolean));
  const sender = nameKey(letter.author);
  const recipient = nameKey(letter.recipient) || "对方";

  // Legacy letters use “对方” relative to the sender, from either side of the couple.
  return me.has(recipient) ||
    (partner.has(recipient) && (me.has(sender) || (recipient === "对方" && partner.has(sender))));
}

function photoSource(id: string, url: string, alt: string): MemoryTrailPhoto {
  return {
    id,
    url,
    alt,
    thumbnailUrl: url.startsWith(bundledPhotoRoot)
      ? bundledThumbnailRoot + url.slice(bundledPhotoRoot.length)
      : undefined
  };
}

function buildCuratedPair(event: MemoryEvent, albums: MemoryAlbum[], photos: Photo[]): TodayMemoryTrail["photos"] | undefined {
  if (!curatedTrail || event.id !== curatedTrail.eventId || !albums.some((album) => album.id === curatedTrail.albumId)) return;

  const pair = curatedTrail.contactPhotos.map(({ number, alt, aspectRatio }) => {
    const url = `${bundledPhotoRoot}${curatedTrail.folder}/${number}.jpg`;
    const photo = photos.find((item) => item.id === `real-${curatedTrail.folder}-${number}` &&
      item.albumId === curatedTrail.albumId && item.url === url);
    return photo && { ...photoSource(photo.id, photo.url, alt), aspectRatio };
  });
  const [landscape, portrait] = pair;
  return landscape && portrait ? [landscape, portrait] : undefined;
}

function hasAlbumCover(album: MemoryAlbum, heroImage: string) {
  const url = album.coverUrl.trim();
  if (!url || url === heroImage) return false;

  // Normalization supplies bundled cover URLs to missing custom covers. Only
  // use a standalone bundled cover if its album folder matches the album ID.
  const seedFolder = url.match(/^\/love-(?:photos|photo-thumbs)\/([^/]+)\//)?.[1];
  const isBundled = url.startsWith(bundledPhotoRoot) || url.startsWith(bundledThumbnailRoot);
  return !isBundled || (Boolean(seedFolder) && album.id === `album-${seedFolder}`);
}

export function selectTodayMemoryTrail(content: CoupleContent): TodayMemoryTrail | undefined {
  const privateEvents = new Set(content.events.filter((event) => event.visibility === "private").map((event) => event.id));
  const hiddenAlbumIds = new Set(content.albums
    .filter((album) => album.eventId && privateEvents.has(album.eventId))
    .map((album) => album.id));
  const albumPool = content.albums.filter((album) => !hiddenAlbumIds.has(album.id));
  const hiddenPhotos = content.photos.filter((photo) =>
    (photo.eventId && privateEvents.has(photo.eventId)) || (photo.albumId && hiddenAlbumIds.has(photo.albumId)));
  const hiddenPhotoIds = new Set(hiddenPhotos.map((photo) => photo.id));
  const hiddenPhotoUrls = new Set(hiddenPhotos.map((photo) => photo.url));
  const photoPool = content.photos.filter((photo) => photo.url.trim() && !hiddenPhotoIds.has(photo.id));
  const sharedEvents = content.events.filter((event) => !privateEvents.has(event.id));
  const relatedAlbums = (event: MemoryEvent) => albumPool.filter((album) =>
    album.eventId === event.id || event.linkedAlbumIds.includes(album.id));

  const trailForEvent = (event: MemoryEvent, photos: TodayMemoryTrail["photos"], curated: boolean): TodayMemoryTrail => {
    const letter = content.mailbox.find((item) =>
      (item.eventId === event.id || event.linkedMailboxIds.includes(item.id)) &&
      (!item.eventId || !privateEvents.has(item.eventId)) &&
      item.body.trim() && canReadLetter(item, content.config));
    return { event, title: curated ? curatedTrail?.title ?? event.title : event.title, photos, curated, letter };
  };

  const firstMeet = sharedEvents.find((event) => event.id === curatedTrail?.eventId);
  if (firstMeet) {
    const photos = buildCuratedPair(firstMeet, relatedAlbums(firstMeet), photoPool);
    if (photos) return trailForEvent(firstMeet, photos, true);
  }

  const chronological = sharedEvents.sort((a, b) => b.date.localeCompare(a.date));
  const photosById = new Map(photoPool.map((photo) => [photo.id, photo]));
  for (const event of chronological) {
    const albums = relatedAlbums(event);
    const albumIds = new Set(albums.map((album) => album.id));
    const photoIds = new Set([
      ...albums.flatMap((album) => album.coverPhotoId ? [album.coverPhotoId] : []),
      ...event.linkedPhotoIds,
      ...photoPool.filter((photo) => photo.eventId === event.id || (photo.albumId && albumIds.has(photo.albumId)))
        .map((photo) => photo.id)
    ]);
    const sources = new Map<string, MemoryTrailPhoto>();
    for (const id of photoIds) {
      const photo = photosById.get(id);
      if (photo && !sources.has(photo.url)) {
        sources.set(photo.url, photoSource(photo.id, photo.url, photo.title));
      }
    }
    for (const album of albums) {
      if (!sources.has(album.coverUrl) && !hiddenPhotoUrls.has(album.coverUrl) &&
        (!album.coverPhotoId || !hiddenPhotoIds.has(album.coverPhotoId)) && hasAlbumCover(album, content.config.heroImage)) {
        sources.set(album.coverUrl, photoSource(`cover-${album.id}`, album.coverUrl, album.title));
      }
    }
    const [firstPhoto, ...otherPhotos] = sources.values();
    if (firstPhoto) return trailForEvent(event, [firstPhoto, ...otherPhotos], false);
  }
}
