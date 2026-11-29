import type { CoupleContent, RealPhotoAlbum, SeedCustomization } from "./content";

export const fallbackImage = "/icons/love-space-icon.svg";
export const realPhotoAlbums: RealPhotoAlbum[] = [];
export const realPhotoAssets: Record<string, string> = {};
export const seedCustomization: SeedCustomization = {};

// Public city centroids let an imported album use the map without bundling a travel history.
const cities = [
  ["北京", "北京市", 39.9, 116.4, 66, 28],
  ["上海", "上海市", 31.2, 121.5, 77, 49],
  ["杭州", "浙江省", 30.3, 120.2, 73, 52],
  ["西安", "陕西省", 34.3, 108.9, 49, 42],
  ["成都", "四川省", 30.6, 104.1, 44, 56],
  ["重庆", "重庆市", 29.6, 106.6, 57, 65],
  ["广州", "广东省", 23.1, 113.3, 69, 72],
  ["深圳", "广东省", 22.5, 114.1, 73, 84],
  ["南京", "江苏省", 32.1, 118.8, 69, 47]
] as const;

export const cityGeoDefaults = Object.fromEntries(
  cities.map(([city, province, lat, lng, x, y]) => [city, {
    country: "中国",
    province,
    city,
    lat,
    lng,
    x,
    y,
    mapNote: "",
    shortLabel: city
  }])
);

export const seedContent: CoupleContent = {
  config: {
    coupleName: "Love Space",
    password: "",
    startDate: new Date().toISOString().slice(0, 10),
    heroTitle: "Love Space",
    heroSubtitle: "",
    heroImage: fallbackImage
  },
  articles: [],
  journalEntries: [],
  memories: [],
  events: [],
  albums: [],
  photos: [],
  materialInbox: [],
  messages: [],
  occasions: [],
  dailyMoods: [],
  mailbox: [],
  wishes: [],
  timeCapsules: [],
  quests: []
};
