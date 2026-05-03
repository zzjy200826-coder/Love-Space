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
  heroTitle: string;
  heroSubtitle: string;
  heroImage: string;
};

export type DailyMood = {
  id: string;
  date: string;
  author: string;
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
  createdAt: string;
  updatedAt: string;
};

export type CoupleContent = {
  config: CoupleConfig;
  articles: Article[];
  journalEntries: JournalEntry[];
  memories: Memory[];
  events: MemoryEvent[];
  albums: MemoryAlbum[];
  photos: Photo[];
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

export const fallbackImage =
  "https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=1600&q=84";

export const cityGeoDefaults: Record<
  string,
  {
    country: string;
    province: string;
    city: string;
    lat: number;
    lng: number;
    mapNote: string;
    x: number;
    y: number;
    shortLabel: string;
  }
> = {
  成都: {
    country: "中国",
    province: "四川",
    city: "成都",
    lat: 30.5728,
    lng: 104.0668,
    mapNote: "第一次见面、新年和很多认真记住的日子都落在这里。",
    x: 44,
    y: 56,
    shortLabel: "CD"
  },
  重庆: {
    country: "中国",
    province: "重庆",
    city: "重庆",
    lat: 29.563,
    lng: 106.5516,
    mapNote: "热气腾腾的一餐和很多烟火气。",
    x: 56,
    y: 65,
    shortLabel: "CQ"
  },
  西安: {
    country: "中国",
    province: "陕西",
    city: "西安",
    lat: 34.3416,
    lng: 108.9398,
    mapNote: "旅行、车票和一起走过的路。",
    x: 48,
    y: 38,
    shortLabel: "XA"
  },
  深圳: {
    country: "中国",
    province: "广东",
    city: "深圳",
    lat: 22.5431,
    lng: 114.0579,
    mapNote: "新一年、路边和夜色里的开始。",
    x: 72,
    y: 84,
    shortLabel: "SZ"
  },
  嘉峪关: {
    country: "中国",
    province: "甘肃",
    city: "嘉峪关",
    lat: 39.772,
    lng: 98.2891,
    mapNote: "阳光、影子和并肩站着的风。",
    x: 24,
    y: 28,
    shortLabel: "JYG"
  },
  日常: {
    country: "我们的世界",
    province: "普通日子",
    city: "日常",
    lat: 0,
    lng: 0,
    mapNote: "没有具体城市，也认真存档。",
    x: 34,
    y: 78,
    shortLabel: "DAY"
  }
};

export const seedContent: CoupleContent = {
  config: {
    coupleName: "我们的秘密基地",
    password: "syczjy99",
    startDate: "2020-10-31",
    heroTitle: "把每一天，存进只属于我们的宇宙",
    heroSubtitle: "写日记、放照片、记录纪念日，也给未来的彼此留一盏灯。",
    heroImage:
      "https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=2200&q=88"
  },
  articles: [
    {
      id: "article-first-note",
      title: "第一篇小日记",
      subtitle: "从今天开始，这里负责保存我们不想忘记的小瞬间。",
      content:
        "这个空间可以写日记、放照片、记录纪念日。第一版先用浏览器本地内容库保存，等准备正式上线后，可以接 Supabase，让两个人在不同设备上同步发布。\n\n它不需要像社交平台那样热闹。只要打开时能看见熟悉的照片、熟悉的语气、熟悉的那个人，就已经足够。",
      author: "我们",
      mood: "温柔",
      date: "2026-05-01",
      cover:
        "https://images.unsplash.com/photo-1504196606672-aef5c9cefc92?auto=format&fit=crop&w=1400&q=84",
      pinned: true
    },
    {
      id: "article-weekend",
      title: "周末约会清单",
      subtitle: "把想去的地方先放进这里，周五晚上再慢慢挑。",
      content:
        "想去看一场电影，吃一顿热乎的饭，再找一家安静的店坐一会儿。不是非要多盛大，只要那天不用赶时间。\n\n如果下雨，就换成在家点外卖、看综艺、窝在沙发里。普通日子也可以很认真地过。",
      author: "我",
      mood: "期待",
      date: "2026-04-26",
      cover:
        "https://images.unsplash.com/photo-1481653125770-b78c206c59d4?auto=format&fit=crop&w=1400&q=84"
    },
    {
      id: "article-late-night",
      title: "凌晨的碎碎念",
      subtitle: "想把没来得及说出口的话，放在一个不会丢的地方。",
      content:
        "今天有一点累，但想到可以在这里写下来，又觉得心里有个落点。以后我们可以把吵架后的和解、见面前的期待、分开时的想念都放进来。\n\n这不是一个需要别人点赞的地方，只是我们自己的小房间。",
      author: "你",
      mood: "想念",
      date: "2026-04-18",
      cover:
        "https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=1400&q=84"
    }
  ],
  journalEntries: [
    {
      id: "journal-today-together",
      category: "together",
      author: "我们",
      date: "2026-05-02",
      mood: "happy",
      title: "今天也被好好存档了",
      body: "把开心、想念和下一次约定先放在这里。它不用像社交平台一样热闹，只要每次打开都能看见我们真实生活过的痕迹。",
      tags: ["今日记录", "双人合写", "普通但重要"],
      linkedPhotoIds: ["photo-window"],
      linkedAlbumIds: ["album-daily-share"],
      prompt: "今天最想告诉对方什么？",
      weather: "晴",
      isPrivate: false,
      aiSummary: "今天的关键词是：开心、记录、下一次约定。"
    },
    {
      id: "journal-unsaid-night",
      category: "unsaid",
      author: "我",
      date: "2026-04-28",
      mood: "miss",
      title: "没来得及说出口的话",
      body: "有些话当时没有说完，但不代表不重要。先放进这里，等到合适的时候再慢慢讲给你听。",
      tags: ["未说出口", "想念", "夜晚"],
      linkedPhotoIds: [],
      linkedAlbumIds: [],
      prompt: "今天有没有一句话想先藏起来？",
      weather: "夜里有风",
      isPrivate: true,
      aiSummary: "这是一条偏想念的私密记录，适合稍后温柔回应。"
    },
    {
      id: "journal-weekly-review",
      category: "weekly",
      author: "我们",
      date: "2026-04-26",
      mood: "expecting",
      title: "这周的小回顾",
      body: "这周最开心的是有几个瞬间都被分享了，最想感谢的是彼此都还在认真回应。下周可以补一张城市散步的照片。",
      tags: ["本周回顾", "感谢", "补照片"],
      linkedPhotoIds: ["photo-city"],
      linkedAlbumIds: ["album-chengdu-20260101"],
      prompt: "这周最想感谢对方的事是什么？",
      weather: "多云",
      isPrivate: false,
      aiSummary: "本周主题是感谢、分享和期待下一次见面。"
    }
  ],
  memories: [
    {
      id: "memory-first-day",
      date: "2020-10-31",
      title: "故事开始的那天",
      body: "从那天起，普通日子有了新的坐标。",
      cover:
        "https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=1200&q=84"
    },
    {
      id: "memory-first-trip",
      date: "2025-10-03",
      title: "第一次一起旅行",
      body: "路上有风，有迟到的车，也有一路都舍不得关掉的歌。",
      cover:
        "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=84"
    },
    {
      id: "memory-home-cook",
      date: "2026-02-14",
      title: "在家做了一顿饭",
      body: "好像也没有特别厉害，但两个人一起做，味道就刚刚好。",
      cover:
        "https://images.unsplash.com/photo-1525159831892-59d292d558b4?auto=format&fit=crop&w=1200&q=84"
    }
  ],
  events: [
    {
      id: "event-chengdu-first-meet",
      kind: "date",
      title: "成都第一次见",
      date: "2024-02-02",
      summary: "真正见到彼此的那一天，紧张、第一顿饭和舍不得结束都被收进同一个事件档案。",
      city: "成都",
      location: "成都",
      cover:
        "https://images.unsplash.com/photo-1519869325930-281384150729?auto=format&fit=crop&w=1200&q=84",
      mood: "happy",
      author: "我们",
      tags: ["第一次", "成都", "见面"],
      linkedPhotoIds: [],
      linkedAlbumIds: ["album-chengdu-first-meet", "album-chengdu-20240202"],
      linkedJournalIds: [],
      linkedMailboxIds: [],
      linkedWishIds: [],
      linkedQuestIds: [],
      pinned: true,
      createdAt: "2024-02-02",
      updatedAt: "2024-02-02"
    },
    {
      id: "event-daily-soft-record",
      kind: "daily",
      title: "今天也被好好存档了",
      date: "2026-05-02",
      summary: "一条心情、一封信和一张普通照片，组成今天最真实的小记录。",
      city: "日常",
      location: "窗边",
      cover:
        "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1200&q=84",
      mood: "miss",
      author: "我们",
      tags: ["今日记录", "普通但重要", "想念"],
      linkedPhotoIds: ["photo-window"],
      linkedAlbumIds: ["album-daily-share"],
      linkedJournalIds: ["journal-today-together"],
      linkedMailboxIds: ["mailbox-first"],
      linkedWishIds: [],
      linkedQuestIds: [],
      pinned: true,
      createdAt: "2026-05-02",
      updatedAt: "2026-05-02"
    },
    {
      id: "event-chengdu-new-year",
      kind: "trip",
      title: "新年城市散步",
      date: "2026-01-01",
      summary: "新年第一天，城市和我们都亮着一点暖光。",
      city: "成都",
      location: "城市街角",
      cover:
        "https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=1200&q=84",
      mood: "expecting",
      author: "我们",
      tags: ["成都", "城市", "新年"],
      linkedPhotoIds: ["photo-city"],
      linkedAlbumIds: ["album-chengdu-20260101"],
      linkedJournalIds: ["journal-weekly-review"],
      linkedMailboxIds: [],
      linkedWishIds: [],
      linkedQuestIds: [],
      createdAt: "2026-01-01",
      updatedAt: "2026-04-26"
    },
    {
      id: "event-hotpot-plan",
      kind: "promise",
      title: "下次见面吃火锅",
      date: "2026-05-18",
      summary: "点一份毛肚，再把今天没说完的话慢慢说完。",
      city: "重庆",
      location: "火锅店",
      cover:
        "https://images.unsplash.com/photo-1522413452208-996ff3f3e740?auto=format&fit=crop&w=1200&q=84",
      mood: "expecting",
      author: "我们",
      tags: ["吃饭", "计划中", "愿望"],
      linkedPhotoIds: ["photo-dinner"],
      linkedAlbumIds: ["album-chongqing-20240606"],
      linkedJournalIds: [],
      linkedMailboxIds: [],
      linkedWishIds: ["wish-hotpot"],
      linkedQuestIds: [],
      createdAt: "2026-05-02",
      updatedAt: "2026-05-02"
    }
  ],
  albums: [
    {
      id: "album-chengdu-first-meet",
      title: "成都第一次见",
      date: "2024-02-02",
      city: "成都",
      coverUrl:
        "https://images.unsplash.com/photo-1519869325930-281384150729?auto=format&fit=crop&w=1200&q=84",
      photoCount: 30,
      tags: ["第一次", "成都", "见面"],
      summary: "真正见到彼此的那一天，紧张和开心都被认真存了起来。",
      chapterTitles: ["见面之前", "第一顿饭", "舍不得结束"],
      pinned: true
    },
    {
      id: "album-chengdu-20240202",
      title: "成都20240202",
      date: "2024-02-02",
      city: "成都",
      coverUrl:
        "https://images.unsplash.com/photo-1525159831892-59d292d558b4?auto=format&fit=crop&w=1200&q=84",
      photoCount: 24,
      tags: ["小物件", "成都", "普通日子"],
      summary: "那天的小物件、玩偶和路过的光，都像给第一次见面盖了章。",
      chapterTitles: ["见面", "小物件", "回头看"]
    },
    {
      id: "album-xian-trip",
      title: "西安之旅",
      date: "2024-05-18",
      city: "西安",
      coverUrl:
        "https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=1200&q=84",
      photoCount: 65,
      tags: ["旅行", "城市", "路上"],
      summary: "一趟被风、车票、路灯和自拍填满的旅行。",
      chapterTitles: ["出发", "城里走走", "一起回去"]
    },
    {
      id: "album-chongqing-20240606",
      title: "重庆20240606",
      date: "2024-06-06",
      city: "重庆",
      coverUrl:
        "https://images.unsplash.com/photo-1522413452208-996ff3f3e740?auto=format&fit=crop&w=1200&q=84",
      coverPhotoId: "photo-dinner",
      photoCount: 84,
      tags: ["吃饭", "重庆", "烟火气"],
      summary: "烤肉的香气、桌边的手和热热闹闹的一餐。",
      chapterTitles: ["排队", "开吃", "散步消食"]
    },
    {
      id: "album-shenzhen-guangming",
      title: "深圳光明",
      date: "2025-01-01",
      city: "深圳",
      coverUrl:
        "https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=1200&q=84",
      photoCount: 46,
      tags: ["城市", "跨年", "路上"],
      summary: "新的一年在路边、车旁和夜色里慢慢开始。",
      chapterTitles: ["跨年", "路边", "新的开始"]
    },
    {
      id: "album-daily-share",
      title: "日常分享",
      date: "2025-07-12",
      city: "日常",
      coverUrl:
        "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1200&q=84",
      coverPhotoId: "photo-window",
      photoCount: 22,
      tags: ["日常", "偷偷拍到的你", "普通但重要"],
      summary: "不需要特别盛大的日子，也会因为被分享而变得认真。",
      chapterTitles: ["今天看到的", "想给你看的", "普通但重要"]
    },
    {
      id: "album-jiayuguan",
      title: "嘉峪关",
      date: "2025-09-08",
      city: "嘉峪关",
      coverUrl:
        "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1200&q=84",
      photoCount: 53,
      tags: ["旅行", "影子背影", "路上"],
      summary: "影子被阳光拉长的时候，好像也在替我们并肩站着。",
      chapterTitles: ["路上", "影子", "风吹过"]
    },
    {
      id: "album-chengdu-20260101",
      title: "成都20260101",
      date: "2026-01-01",
      city: "成都",
      coverUrl:
        "https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=1200&q=84",
      coverPhotoId: "photo-city",
      photoCount: 38,
      tags: ["成都", "城市", "新年"],
      summary: "新年第一天，城市和我们都亮着一点暖光。",
      chapterTitles: ["新年", "城市散步", "回到我们"]
    }
  ],
  photos: [
    {
      id: "photo-window",
      title: "窗边的下午",
      caption: "阳光落下来，时间也变慢了一点。",
      date: "2026-04-12",
      url:
        "https://images.unsplash.com/photo-1500534314209-a25ddb2bd429?auto=format&fit=crop&w=1200&q=84",
      category: "普通日子",
      location: "窗边",
      story: "那天没有特别安排，只是阳光刚好落在杯子旁边，我们突然都安静下来。",
      uploader: "我",
      linkedMood: "happy",
      albumId: "album-daily-share",
      archiveTags: ["日常", "普通但重要", "窗边"]
    },
    {
      id: "photo-city",
      title: "城市散步",
      caption: "没有目的地，只是一起往前走。",
      date: "2026-03-29",
      url:
        "https://images.unsplash.com/photo-1494526585095-c41746248156?auto=format&fit=crop&w=1200&q=84",
      category: "约会",
      location: "城市街角",
      story: "绕了一点远路，但谁也没说累，好像只要一起走，方向就不太重要。",
      uploader: "你",
      linkedMood: "expecting",
      albumId: "album-chengdu-20260101",
      archiveTags: ["城市", "路上", "新年"]
    },
    {
      id: "photo-dinner",
      title: "晚饭之前",
      caption: "最普通的一餐，也值得被记下来。",
      date: "2026-03-03",
      url:
        "https://images.unsplash.com/photo-1522413452208-996ff3f3e740?auto=format&fit=crop&w=1200&q=84",
      category: "吃饭",
      location: "小餐桌",
      story: "饭还没上来，我们已经把今天发生的小事讲完了一半。",
      uploader: "我们",
      linkedMood: "miss",
      albumId: "album-chongqing-20240606",
      archiveTags: ["吃饭", "烟火气", "桌边"]
    }
  ],
  messages: [
    {
      id: "message-good-night",
      author: "我",
      body: "今天也辛苦啦，晚安。",
      date: "2026-05-01"
    },
    {
      id: "message-miss-you",
      author: "你",
      body: "看到这里的时候，记得喝水，也记得想我。",
      date: "2026-04-30"
    }
  ],
  occasions: [
    {
      id: "occasion-anniversary",
      title: "在一起纪念日",
      date: "2020-10-31",
      note: "每一年的 10 月 31 日，都重新把那天点亮一次。",
      calendar: "solar",
      recurring: true,
      displayDate: "每年 10.31",
      blessing: "谢谢你从那一天开始，让普通日子有了新的坐标。",
      giftPlan: "提前写一封长信，再选三张最舍不得删的照片做成纪念卡。",
      heroImage:
        "https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=1600&q=84",
      musicNote: "温柔钢琴和弦，像慢慢亮起来的小灯。",
      surpriseLeadDays: 7,
      surpriseTheme: "anniversary"
    },
    {
      id: "occasion-boy-birthday",
      title: "男生生日",
      date: "2026-08-19",
      note: "农历七月初七，给他准备一份只属于他的惊喜。",
      calendar: "lunar",
      lunarMonth: 7,
      lunarDay: 7,
      recurring: true,
      displayDate: "农历七月初七",
      blessing: "希望你被偏爱、被认真记得，也被这个小空间稳稳接住。",
      giftPlan: "准备一份他会用到的小礼物，再藏一句只给他的生日祝福。",
      heroImage:
        "https://images.unsplash.com/photo-1504196606672-aef5c9cefc92?auto=format&fit=crop&w=1600&q=84",
      musicNote: "轻快一点的生日和弦，像礼物盒打开的瞬间。",
      surpriseLeadDays: 7,
      surpriseTheme: "boy-birthday"
    },
    {
      id: "occasion-girl-birthday",
      title: "女生生日",
      date: "2026-03-24",
      note: "农历二月初六，记得让这一天比平常更甜一点。",
      calendar: "lunar",
      lunarMonth: 2,
      lunarDay: 6,
      recurring: true,
      displayDate: "农历二月初六",
      blessing: "愿这一天比平常更甜一点，愿你永远知道自己值得被认真珍惜。",
      giftPlan: "提前准备生日惊喜页、花、蛋糕和一段很真诚的话。",
      heroImage:
        "https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?auto=format&fit=crop&w=1600&q=84",
      musicNote: "像花瓣落在窗台上的轻音乐。",
      surpriseLeadDays: 7,
      surpriseTheme: "girl-birthday"
    }
  ],
  dailyMoods: [
    {
      id: "mood-today-soft",
      date: "2026-05-02",
      author: "我",
      mood: "miss",
      note: "今天也想被你认真抱一下。",
      needsHug: true
    }
  ],
  mailbox: [
    {
      id: "mailbox-first",
      author: "我",
      body: "如果今天有一点累，打开这里的时候就先休息一下。我一直在。",
      date: "2026-05-02",
      response: "hug",
      respondedAt: "2026-05-02"
    },
    {
      id: "mailbox-water",
      author: "你",
      body: "看到这里记得喝水，也记得想我。",
      date: "2026-04-30",
      response: "remember",
      respondedAt: "2026-05-01"
    }
  ],
  wishes: [
    {
      id: "wish-sunset",
      title: "一起去看一次晚霞",
      category: "place",
      status: "want",
      targetDate: "2026-06-20",
      note: "不用很远，只要天色好、身边是你。"
    },
    {
      id: "wish-hotpot",
      title: "下次见面吃火锅",
      category: "food",
      status: "planned",
      targetDate: "2026-05-18",
      note: "点一份毛肚，再把今天没说完的话慢慢说完。"
    },
    {
      id: "wish-photo-wall",
      title: "做一面我们的拍立得墙",
      category: "ritual",
      status: "done",
      targetDate: "2026-04-12",
      note: "把普通日子挂起来，就会发现我们已经一起走了很久。"
    }
  ],
  timeCapsules: [
    {
      id: "capsule-anniversary",
      title: "写给下一个纪念日",
      author: "我",
      body: "等到那天再打开：希望我们又多攒了一整年的小事。",
      openDate: "2026-10-31",
      createdAt: "2026-05-02",
      opened: false
    },
    {
      id: "capsule-open-now",
      title: "今天可以打开的一封信",
      author: "你",
      body: "今天也辛苦了。这个空间不用完美，它只要像我们就好。",
      openDate: "2026-05-01",
      createdAt: "2026-04-20",
      opened: true
    }
  ],
  quests: [
    {
      id: "quest-sky",
      title: "一起拍一张今天的天空",
      body: "两个人各自拍一张天空，晚上放进相册里。",
      status: "todo"
    },
    {
      id: "quest-fifty-words",
      title: "给对方写 50 个字",
      body: "不用华丽，只写今天最想让对方知道的话。",
      status: "todo"
    },
    {
      id: "quest-goodnight",
      title: "认真说一次晚安",
      body: "不是顺手发的两个字，是认真收尾今天。",
      status: "done",
      completedAt: "2026-05-01",
      proof: "晚安，今天也被好好存档了。"
    }
  ]
};
