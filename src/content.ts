export type Article = {
  id: string;
  title: string;
  subtitle: string;
  content: string;
  author: string;
  mood: string;
  date: string;
  cover: string;
  pinned?: boolean;
};

export type MoodKey = "happy" | "miss" | "tired" | "wronged" | "expecting" | "hug";
export type MailResponse = "hug" | "miss" | "talk" | "remember";
export type WishStatus = "want" | "planned" | "done";
export type WishCategory = "place" | "food" | "movie" | "ritual" | "life";
export type QuestStatus = "todo" | "done";
export type JournalCategory = "mine" | "yours" | "together" | "weekly" | "unsaid" | "comfort";
export type MemoryEventKind = "date" | "trip" | "meal" | "festival" | "daily" | "comfort" | "promise";
export type MaterialInboxKind = "text" | "photo" | "screenshot" | "voice";
export type MaterialInboxStatus = "inbox" | "drafted" | "archived";
export type VisibilityScope = "private" | "shared" | "letter";
export type ConfirmationRole = "mine" | "partner";
export type ConfirmationState = Partial<Record<ConfirmationRole, string>>;

export type Memory = {
  id: string;
  date: string;
  title: string;
  body: string;
  cover: string;
};

export type Photo = {
  id: string;
  title: string;
  caption: string;
  date: string;
  url: string;
  category?: "约会" | "旅行" | "吃饭" | "节日" | "普通日子" | "和好";
  location?: string;
  story?: string;
  uploader?: string;
  linkedMood?: MoodKey;
  albumId?: string;
  eventId?: string;
  archiveTags?: string[];
};

export type PhotoBatchImportDraft = {
  title: string;
  city: string;
  date: string;
  kind: MemoryEventKind;
  summary: string;
  tags: string[];
  photos: Array<{
    title: string;
    caption: string;
    date: string;
    url: string;
    sourceName?: string;
    mimeType?: string;
  }>;
};

export type MemoryAlbum = {
  id: string;
  title: string;
  date: string;
  country?: string;
  province?: string;
  city: string;
  lat?: number;
  lng?: number;
  mapNote?: string;
  coverUrl: string;
  coverPhotoId?: string;
  photoCount: number;
  tags: string[];
  summary: string;
  chapterTitles: string[];
  eventId?: string;
  pinned?: boolean;
};

export type JournalEntry = {
  id: string;
  category: JournalCategory;
  author: string;
  date: string;
  mood: MoodKey;
  title: string;
  body: string;
  tags: string[];
  linkedPhotoIds: string[];
  linkedAlbumIds: string[];
  eventId?: string;
  prompt: string;
  weather: string;
  isPrivate: boolean;
  visibility?: Extract<VisibilityScope, "private" | "shared">;
  aiSummary?: string;
};

export type LoveMessage = {
  id: string;
  author: string;
  body: string;
  date: string;
};

export type Occasion = {
  id: string;
  title: string;
  date: string;
  note: string;
  calendar?: "solar" | "lunar";
  lunarMonth?: number;
  lunarDay?: number;
  recurring?: boolean;
  displayDate?: string;
  blessing?: string;
  giftPlan?: string;
  heroImage?: string;
  musicNote?: string;
  surpriseLeadDays?: number;
  surpriseTheme?: "anniversary" | "boy-birthday" | "girl-birthday" | "custom";
};

export type CoupleConfig = {
  coupleName: string;
  password: string;
  startDate: string;
  myNickname?: string;
  partnerNickname?: string;
  relationshipTitle?: string;
  coupleSpaceId?: string;
  inviteCode?: string;
  bindingStatus?: "solo" | "inviting" | "paired";
  subscriptionTier?: "free" | "pro";
  privacyLockEnabled?: boolean;
  cloudSyncEnabled?: boolean;
  heroTitle: string;
  heroSubtitle: string;
  heroImage: string;
};

export type DailyMood = {
  id: string;
  date: string;
  author: string;
  authorId?: string;
  mood: MoodKey;
  note: string;
  needsHug: boolean;
};

export type MailboxReply = {
  id: string;
  author: string;
  body: string;
  date: string;
  tone?: MailResponse;
};

export type MailboxLetter = {
  id: string;
  author: string;
  body: string;
  date: string;
  response?: MailResponse;
  respondedAt?: string;
  readAt?: string;
  pinned?: boolean;
  eventId?: string;
  replies?: MailboxReply[];
  visibility?: Extract<VisibilityScope, "letter" | "shared">;
  recipient?: string;
};

export type Wish = {
  id: string;
  title: string;
  category: WishCategory;
  status: WishStatus;
  targetDate: string;
  note: string;
  completedMemoryId?: string;
  eventId?: string;
  evidencePhotoIds?: string[];
  evidenceJournalIds?: string[];
  evidenceMailboxIds?: string[];
};

export type TimeCapsule = {
  id: string;
  title: string;
  author: string;
  body: string;
  openDate: string;
  createdAt: string;
  opened?: boolean;
};

export type Quest = {
  id: string;
  title: string;
  body: string;
  status: QuestStatus;
  completedAt?: string;
  proof?: string;
  eventId?: string;
  evidencePhotoIds?: string[];
  evidenceJournalIds?: string[];
};

export type MemoryEvent = {
  id: string;
  kind: MemoryEventKind;
  title: string;
  date: string;
  summary: string;
  city?: string;
  location?: string;
  cover?: string;
  mood?: MoodKey;
  author?: string;
  tags: string[];
  linkedPhotoIds: string[];
  linkedAlbumIds: string[];
  linkedJournalIds: string[];
  linkedMailboxIds: string[];
  linkedWishIds: string[];
  linkedQuestIds: string[];
  pinned?: boolean;
  visibility?: Extract<VisibilityScope, "private" | "shared">;
  collaborators?: string[];
  confirmation?: ConfirmationState;
  editedFrom?: { title: string; date: string };
  createdAt: string;
  updatedAt: string;
};

export type MaterialInboxItem = {
  id: string;
  kind: MaterialInboxKind;
  status: MaterialInboxStatus;
  title: string;
  body: string;
  date: string;
  createdAt: string;
  sourceName?: string;
  fileUrl?: string;
  mimeType?: string;
  transcript?: string;
  tags: string[];
  suggestedEventId?: string;
};

export type CoupleContent = {
  config: CoupleConfig;
  articles: Article[];
  journalEntries: JournalEntry[];
  memories: Memory[];
  events: MemoryEvent[];
  albums: MemoryAlbum[];
  photos: Photo[];
  materialInbox: MaterialInboxItem[];
  messages: LoveMessage[];
  occasions: Occasion[];
  dailyMoods: DailyMood[];
  mailbox: MailboxLetter[];
  wishes: Wish[];
  timeCapsules: TimeCapsule[];
  quests: Quest[];
};

export const createId = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

export type SeedCustomization = {
  curatedTrail?: {
    eventId: string;
    albumId: string;
    folder: string;
    title: string;
    contactPhotos: readonly { number: string; alt: string; aspectRatio: number }[];
    filmStills: readonly { number: string; label: string }[];
  };
  legacyStartDate?: string;
  firstMemory?: { id: string; legacyDate: string; date: string; title: string };
  legacyPhotoAlbumIds?: Readonly<Record<string, string>>;
  legacyAlbumIds?: Readonly<Record<string, string>>;
};

export type RealPhotoItem = {
  id: string;
  title: string;
  caption: string;
  date: string;
  url: string;
  category: string;
  location: string;
  story: string;
  uploader: string;
  linkedMood: string;
  albumId: string;
  eventId: string;
  archiveTags: string[];
};

export type RealPhotoAlbum = {
  key: string;
  id: string;
  title: string;
  sourceFolder: string;
  date: string;
  city: string;
  category: string;
  eventId: string;
  mood: string;
  tags: string[];
  summary: string;
  chapterTitles: string[];
  photoCount: number;
  coverUrl: string;
  coverPhotoId: string;
  photos: RealPhotoItem[];
};

export { cityGeoDefaults, fallbackImage, realPhotoAlbums, realPhotoAssets, seedContent, seedCustomization } from "./seedData.private";
