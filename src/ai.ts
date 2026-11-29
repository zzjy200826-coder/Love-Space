import type { CoupleContent, MailboxLetter, MemoryEvent, MemoryEventKind, MoodKey, Wish } from "./content";
import {
  eventKindLabels,
  findNextOccasion,
  formatDate,
  formatDateKey,
  getEventCity,
  getRelated,
  moodMeta,
  wishCategoryLabels,
  wishStatusLabels
} from "./domain";

export type AiSignalDraft = {
  title: string;
  date: string;
  kind: MemoryEventKind;
  city: string;
  summary: string;
  tags: string;
  author: string;
  mood: MoodKey;
  photoTitle: string;
  journalBody: string;
  letterBody: string;
  wishTitle: string;
  relatedPhotos: AiLinkSuggestion[];
  relatedJournals: AiLinkSuggestion[];
  relatedLetters: AiLinkSuggestion[];
  relatedWishes: AiLinkSuggestion[];
  completionTips: string[];
};

export type AiLinkSuggestion = {
  id: string;
  title: string;
  meta: string;
  reason: string;
};

export type MailTone = "soft" | "serious" | "playful" | "repair" | "missLight";
export type MailLength = "short" | "medium" | "long";

export const mailToneLabels: Record<MailTone, string> = {
  soft: "温柔回应",
  serious: "认真解释",
  playful: "撒娇一点",
  repair: "道歉修复",
  missLight: "想念不沉重"
};

export const mailLengthLabels: Record<MailLength, string> = {
  short: "50 字",
  medium: "150 字",
  long: "长信"
};

export type MailDraft = {
  body: string;
  note: string;
};

export type OrganizerSuggestion = {
  id: string;
  title: string;
  body: string;
  action: string;
  tone: "rose" | "mint" | "amber" | "blue";
};

const compact = (items: string[]) => items.map((item) => item.trim()).filter(Boolean);

const unique = (items: string[]) => Array.from(new Set(compact(items)));

const hasAny = (text: string, words: string[]) => words.some((word) => text.includes(word));

const firstSentence = (text: string, fallback: string) => {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) {
    return fallback;
  }
  const sentence = normalized.split(/[。！？!?；;]/)[0]?.trim() || normalized;
  return sentence.length > 64 ? `${sentence.slice(0, 62)}...` : sentence;
};

const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

const inferDate = (text: string) => {
  const today = new Date();
  const fullDate = text.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  if (fullDate) {
    const year = fullDate[1] ?? String(today.getFullYear());
    const month = fullDate[2] ?? "1";
    const day = fullDate[3] ?? "1";
    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const monthDay = text.match(/(\d{1,2})[-/.月](\d{1,2})/);
  if (monthDay) {
    const month = monthDay[1] ?? "1";
    const day = monthDay[2] ?? "1";
    return `${today.getFullYear()}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  if (text.includes("昨天")) return formatDateKey(addDays(today, -1));
  if (text.includes("前天")) return formatDateKey(addDays(today, -2));
  if (text.includes("明天")) return formatDateKey(addDays(today, 1));
  if (text.includes("下周")) return formatDateKey(addDays(today, 7));
  return formatDateKey(today);
};

const inferKind = (text: string): MemoryEventKind => {
  if (hasAny(text, ["火锅", "饭", "餐", "烤肉", "奶茶", "咖啡", "吃"])) {
    return "meal";
  }
  if (hasAny(text, ["旅行", "车票", "酒店", "路上", "出发", "城市", "散步"])) {
    return "trip";
  }
  if (hasAny(text, ["生日", "纪念日", "节日", "礼物", "惊喜"])) {
    return "festival";
  }
  if (hasAny(text, ["抱抱", "累", "难过", "委屈", "安慰", "和好"])) {
    return "comfort";
  }
  if (hasAny(text, ["下次", "想去", "约定", "计划", "愿望"])) {
    return "promise";
  }
  if (hasAny(text, ["见面", "约会"])) {
    return "date";
  }
  return "daily";
};

const inferMood = (text: string): MoodKey => {
  if (hasAny(text, ["开心", "快乐", "好甜", "笑", "喜欢"])) {
    return "happy";
  }
  if (hasAny(text, ["想你", "想念", "舍不得", "等你"])) {
    return "miss";
  }
  if (hasAny(text, ["累", "困", "疲惫"])) {
    return "tired";
  }
  if (hasAny(text, ["委屈", "难受", "生气"])) {
    return "wronged";
  }
  if (hasAny(text, ["期待", "下次", "计划", "愿望", "想去"])) {
    return "expecting";
  }
  if (hasAny(text, ["抱抱", "安慰", "和好"])) {
    return "hug";
  }
  return "happy";
};

const inferCity = (text: string, content: CoupleContent) => {
  const knownCities = unique([
    ...content.events.map(getEventCity),
    ...content.albums.map((album) => album.city),
    ...content.photos.map((photo) => photo.location ?? "")
  ]);
  return knownCities.find((city) => city !== "日常" && text.includes(city)) ?? "日常";
};

const inferTags = (text: string, kind: MemoryEventKind, mood: MoodKey, city: string) => {
  const tags = [city, moodMeta[mood].label];
  if (kind === "meal") tags.push("吃饭", "烟火气");
  if (kind === "trip") tags.push("旅行", "路上");
  if (kind === "festival") tags.push("纪念日", "惊喜");
  if (kind === "comfort") tags.push("安慰", "抱抱");
  if (kind === "promise") tags.push("愿望", "约定");
  if (kind === "daily") tags.push("日常", "普通但重要");
  if (hasAny(text, ["照片", "拍", "相册"])) tags.push("照片");
  if (hasAny(text, ["信", "想说", "没说完"])) tags.push("信箱");
  return unique(tags.filter((tag) => tag !== "日常" || city === "日常")).slice(0, 6).join("，");
};

const titleFromText = (text: string, kind: MemoryEventKind) => {
  const sentence = firstSentence(text, "");
  if (!sentence) {
    return kind === "promise" ? "一个新的约定" : "一段新的记忆";
  }
  const cleaned = sentence.replace(/^(今天|今晚|刚刚|我们|一起)/, "").trim();
  if (cleaned.length >= 4 && cleaned.length <= 16) {
    return cleaned;
  }
  if (kind === "meal") return "一起吃了一顿饭";
  if (kind === "trip") return "一起走过一段路";
  if (kind === "comfort") return "把今天轻轻接住";
  if (kind === "promise") return "下次一起完成";
  if (kind === "festival") return "把重要日子点亮";
  return sentence.slice(0, 14) || "今天也被记住";
};

const scoreText = (candidate: string, keywords: string[], city: string) => {
  const text = candidate.toLowerCase();
  let score = 0;
  for (const keyword of keywords) {
    if (keyword.length > 1 && text.includes(keyword.toLowerCase())) {
      score += keyword.length > 3 ? 3 : 2;
    }
  }
  if (city !== "日常" && text.includes(city.toLowerCase())) {
    score += 4;
  }
  return score;
};

const linkKeywords = (text: string, tags: string, city: string) =>
  unique([
    city,
    ...tags.split(/[，,、\n]/),
    ...text.split(/[\s，,。！？；、]+/).filter((item) => item.length >= 2)
  ]).slice(0, 10);

const pickSuggestions = <T extends { id: string }>(
  items: T[],
  build: (item: T) => { title: string; meta: string; text: string; reason: string },
  keywords: string[],
  city: string
): AiLinkSuggestion[] =>
  items
    .map((item) => {
      const entry = build(item);
      return {
        id: item.id,
        title: entry.title,
        meta: entry.meta,
        reason: entry.reason,
        score: scoreText(entry.text, keywords, city)
      };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ score: _score, ...item }) => item);

const buildLinkSuggestions = (text: string, content: CoupleContent, tags: string, city: string) => {
  const keywords = linkKeywords(text, tags, city);
  const relatedPhotos = pickSuggestions(
    content.photos.filter((photo) => !photo.eventId),
    (photo) => ({
      title: photo.title,
      meta: [photo.date, photo.location, photo.category].filter(Boolean).join(" · "),
      text: `${photo.title} ${photo.caption} ${photo.story ?? ""} ${photo.location ?? ""} ${photo.archiveTags?.join(" ") ?? ""}`,
      reason: "地点、标签或描述和这条记录相近"
    }),
    keywords,
    city
  );
  const relatedJournals = pickSuggestions(
    content.journalEntries.filter((entry) => !entry.eventId),
    (entry) => ({
      title: entry.title,
      meta: `${entry.date} · ${moodMeta[entry.mood].label}`,
      text: `${entry.title} ${entry.body} ${entry.tags.join(" ")} ${entry.weather}`,
      reason: "日记内容可以补成这段事件的内心旁白"
    }),
    keywords,
    city
  );
  const relatedLetters = pickSuggestions(
    content.mailbox.filter((letter) => !letter.eventId),
    (letter) => ({
      title: `${letter.author} 的信`,
      meta: letter.date,
      text: `${letter.author} ${letter.body}`,
      reason: "信里的表达和这条记录可以互相解释"
    }),
    keywords,
    city
  );
  const relatedWishes = pickSuggestions(
    content.wishes.filter((wish) => !wish.eventId && wish.status !== "done"),
    (wish) => ({
      title: wish.title,
      meta: `${wish.targetDate} · ${wish.status}`,
      text: `${wish.title} ${wish.note} ${wish.category} ${wish.status}`,
      reason: "这个愿望可能就是这条记录的后续约定"
    }),
    keywords,
    city
  );

  return { relatedPhotos, relatedJournals, relatedLetters, relatedWishes };
};

const buildCompletionTips = (
  links: ReturnType<typeof buildLinkSuggestions>,
  hasPhotoDraft: boolean,
  hasJournalDraft: boolean,
  hasLetterDraft: boolean,
  hasWishDraft: boolean
) =>
  compact([
    hasPhotoDraft || links.relatedPhotos.length ? "" : "缺照片：可以先保存事件，之后在归档抽屉补一张现场图或截图。",
    hasJournalDraft || links.relatedJournals.length ? "" : "缺日记：这条记录适合稍后补一段“当时为什么重要”。",
    hasLetterDraft || links.relatedLetters.length ? "" : "缺信箱：如果里面有没说完的话，可以生成一封可编辑草稿。",
    hasWishDraft || links.relatedWishes.length ? "" : "缺愿望：如果出现“下次/想去/约定”，可以把它拆成一个小愿望。"
  ]).slice(0, 3);

export const suggestSignalDraft = async (seed: string, content: CoupleContent): Promise<AiSignalDraft> => {
  const text = seed.trim();
  const kind = inferKind(text);
  const mood = inferMood(text);
  const city = inferCity(text, content);
  const title = titleFromText(text, kind);
  const summary = firstSentence(text, kind === "promise" ? "这是一个想一起完成的约定。" : "这是一段值得留下来的记忆。");
  const tags = inferTags(text, kind, mood, city);
  const date = inferDate(text);
  const journalBody = text
    ? `${summary}\n\n我想把这件事记下来，是因为它不只是发生过，也像是在提醒我们：普通的一天也可以被认真保存。`
    : "";
  const wantsLetter = hasAny(text, ["信", "想你", "想说", "没说完", "累", "抱抱", "委屈"]);
  const letterBody = wantsLetter
    ? `关于「${title}」，我想轻轻告诉你：${summary}。如果你看到这里，就当我正在认真靠近你。`
    : "";
  const wishTitle = kind === "promise" ? title : hasAny(text, ["下次", "想去", "愿望"]) ? `一起${title}` : "";
  const photoTitle = hasAny(text, ["照片", "拍", "相册"]) ? title : "";
  const links = buildLinkSuggestions(text, content, tags, city);
  const completionTips = buildCompletionTips(links, false, Boolean(journalBody), Boolean(letterBody), Boolean(wishTitle));

  return {
    title,
    date,
    kind,
    city,
    summary,
    tags,
    author: "我们",
    mood,
    photoTitle,
    journalBody,
    letterBody,
    wishTitle,
    ...links,
    completionTips
  };
};

const mailDrafts: Record<MailTone, Record<MailLength, (core: string) => string>> = {
  soft: {
    short: (core) => `我想温柔地告诉你：${core}。不急着回应，看到就好。`,
    medium: (core) =>
      `我想温柔地告诉你：${core}。\n\n这句话不是为了让你马上回答，只是想让你知道，我有认真把你放在心里。你看到的时候，先把自己照顾好也可以。`,
    long: (core) =>
      `我想把这封信写得慢一点。\n\n${core}。这件事在我心里停了一会儿，所以我想认真放进信箱里。它不需要立刻有答案，也不需要被说得很漂亮。\n\n你看到的时候，就当我轻轻坐到你旁边。我们可以慢慢说，也可以先安静一会儿。`
  },
  serious: {
    short: (core) => `我想认真说清楚：${core}。这不是催促，只是把我的真实想法放稳。`,
    medium: (core) =>
      `我想认真说清楚：${core}。\n\n我在意这件事，也在意我们说话的方式。所以这封信先不急着要结论，只把重点、感受和期待放在这里，等我们都准备好再继续说。`,
    long: (core) =>
      `我想认真解释一下，也尽量不把话说重。\n\n${core}。我真正想表达的是：这件事对我有意义，所以我希望它被好好看见，而不是被匆匆带过。\n\n如果你愿意，我们可以找一个不赶时间的时候继续说。我会听，也会把自己的想法讲清楚。`
  },
  playful: {
    short: (core) => `偷偷塞一张小纸条：${core}。查收一下，过期也有效。`,
    medium: (core) =>
      `偷偷塞一张小纸条给你：${core}。\n\n它没有很沉重，只是带一点点想贴近你的意思。看到这里可以笑一下，然后假装很淡定地把我收进今天。`,
    long: (core) =>
      `这是一封不太正经、但很认真的小纸条。\n\n${core}。我写到这里的时候，已经自动给它盖了一个“想被你看到”的章。\n\n不用立刻回，先收下。等你有空的时候，可以把这张纸条翻出来，再补给我一个小小的回应。`
  },
  repair: {
    short: (core) => `如果我有没说好的地方，先对不起。${core}。我想修复，不想让它变硬。`,
    medium: (core) =>
      `如果今天有哪里没有说好，我想先把语气放轻一点：${core}。\n\n我不是想争输赢，也不想让这件事变硬。我更想知道我们怎么重新靠近一点，把误会慢慢拆开。`,
    long: (core) =>
      `我想先认真道歉，也认真修复。\n\n${core}。如果这里面有我没有照顾到的感受，我不想用解释把它盖过去。我会先承认它存在，再和你一起把话说顺。\n\n我们不需要马上完美和好，但我希望这封信能先把门打开一点。`
  },
  missLight: {
    short: (core) => `今天有点想你：${core}。不是沉重的想，是轻轻靠近一下。`,
    medium: (core) =>
      `今天有点想你，所以想把这句话放进信箱：${core}。\n\n不是很沉重的想念，只是某个瞬间突然觉得，如果你也在就好了。等你看到，就当我轻轻碰了碰你的手。`,
    long: (core) =>
      `今天的想念不是很吵，只是一直在旁边亮着。\n\n${core}。我没有想把它变成压力，只是想诚实地告诉你：某些时刻，我会很自然地想到你。\n\n等你看到这封信的时候，希望它像一盏小灯，不催你赶路，只陪你一下。`
  }
};

export const suggestMailboxLetter = async (body: string, tone: MailTone, length: MailLength = "medium"): Promise<MailDraft> => {
  const seed = body.trim() || "今天有一点想你，也想把这句话认真放进信箱。";
  const core = (length === "long" ? seed : firstSentence(seed, seed)).replace(/[。！？!?；;]+$/, "");

  return {
    body: mailDrafts[tone][length](core),
    note: `已按「${mailToneLabels[tone]} · ${mailLengthLabels[length]}」生成草稿，发送前可以继续改。`
  };
};

const replyDrafts: Record<MailTone, Record<MailLength, (core: string) => string>> = {
  soft: {
    short: (core) => `我看见你写的「${core}」了。我会认真接住，也会慢慢回应你。`,
    medium: (core) =>
      `我看见你写的「${core}」了。\n\n谢谢你把它放在这里。我会认真接住，不会急着把它变成结论。我们可以慢慢靠近，也可以先让这句话被好好看见。`,
    long: (core) =>
      `我把你的信认真看完了。\n\n「${core}」这一句我会记住。谢谢你愿意把它放进信箱，而不是让它自己落在心里。\n\n我会慢慢回应你，也会把我的在意说清楚。我们不用急着解决所有事，先确认彼此都在。`
  },
  serious: {
    short: (core) => `我看懂你的重点了：${core}。我会认真回应，不敷衍。`,
    medium: (core) =>
      `我看懂你的重点了：${core}。\n\n我想认真回应这件事，也想把我的理解说清楚。谢谢你先写出来，我们之后可以找一个合适的时间继续说。`,
    long: (core) =>
      `我想认真回应你的这封信。\n\n你提到「${core}」，我理解这不是一句随便的话。它背后有感受，也有期待。\n\n我会把这件事放在心上。等我们继续聊的时候，我会先听你说完，再把我的想法讲清楚。`
  },
  playful: {
    short: (core) => `收到啦。「${core}」已经被我贴到心里，今日有效。`,
    medium: (core) =>
      `收到你的信啦。\n\n「${core}」这一句已经被我贴到心里了。今天也算被你成功击中一下，我会带着一点点开心继续过完这一刻。`,
    long: (core) =>
      `信箱提示：你刚刚成功投递了一封让我嘴角上扬的信。\n\n尤其是「${core}」这一句，已经被我放到今日重点收藏里。\n\n我先郑重查收，稍后再用同样认真又有一点点偏心的方式回你。`
  },
  repair: {
    short: (core) => `我看见你的感受了。关于「${core}」，我想先道歉，也想好好修复。`,
    medium: (core) =>
      `我看见你的感受了。关于「${core}」，我不想急着解释。\n\n如果我有哪里让你难过，先对不起。我愿意和你好好说，也愿意一起把这件事慢慢修复。`,
    long: (core) =>
      `我看见这封信里的委屈和在意了。\n\n关于「${core}」，我想先把姿态放下来。不是为了证明谁对谁错，而是因为我不想让我们卡在这里。\n\n如果我有没照顾到你的地方，对不起。我们可以慢一点，把话说开，也把彼此重新接住。`
  },
  missLight: {
    short: (core) => `看到「${core}」的时候，我也有点想你。轻轻的，但很明确。`,
    medium: (core) =>
      `看到「${core}」的时候，我也有点想你。\n\n不是很沉重的那种，只是突然觉得距离被拉近了一点。谢谢你写给我，我已经好好收到了。`,
    long: (core) =>
      `读到你的信时，我的想念也轻轻冒出来了。\n\n「${core}」这一句像一个很小的提醒：我们就算不在同一个地方，也还可以用这样的方式靠近。\n\n我已经收到，也会把它放在今天心里比较亮的位置。`
  }
};

export const suggestMailboxReply = async (letter: MailboxLetter, tone: MailTone, length: MailLength = "short"): Promise<MailDraft> => {
  const core = firstSentence(letter.body, "我看见你的这封信了。");

  return {
    body: replyDrafts[tone][length](core),
    note: `已生成「${mailToneLabels[tone]} · ${mailLengthLabels[length]}」回应草稿，没有自动发送。`
  };
};

const missingParts = (event: MemoryEvent) =>
  compact([
    event.linkedPhotoIds.length ? "" : "照片",
    event.linkedJournalIds.length ? "" : "日记",
    event.linkedMailboxIds.length ? "" : "信箱"
  ]);

export const buildOrganizerSuggestions = (content: CoupleContent): OrganizerSuggestion[] => {
  const suggestions: OrganizerSuggestion[] = [];
  const incomplete = content.events.filter((event) => missingParts(event).length > 0).slice(0, 4);
  const openLetters = content.mailbox.filter((letter) => !letter.response && (letter.replies?.length ?? 0) === 0);
  const activeWishes = content.wishes.filter((wish) => wish.status !== "done");
  const orphanJournals = content.journalEntries.filter((entry) => !entry.eventId).slice(0, 3);
  const orphanPhotos = content.photos.filter((photo) => !photo.eventId).slice(0, 3);

  if (incomplete.length) {
    suggestions.push({
      id: "incomplete-events",
      title: "先补最空的事件",
      body: incomplete.map((event) => `${event.title}：缺 ${missingParts(event).join("、")}`).join("；"),
      action: "去归档抽屉补齐照片、日记或信件",
      tone: "amber"
    });
  }

  if (openLetters.length) {
    suggestions.push({
      id: "open-letters",
      title: "有信适合被温柔回应",
      body: openLetters.slice(0, 3).map((letter) => `${letter.author}：${letter.body.slice(0, 24)}`).join("；"),
      action: "去信箱共写一版回应草稿",
      tone: "rose"
    });
  }

  if (activeWishes.length) {
    suggestions.push({
      id: "active-wishes",
      title: "愿望可以拆成下一步",
      body: activeWishes.slice(0, 3).map((wish) => `${wish.title}（${wish.targetDate}）`).join("；"),
      action: "把一个愿望转成下次见面的具体安排",
      tone: "mint"
    });
  }

  if (orphanJournals.length || orphanPhotos.length) {
    suggestions.push({
      id: "orphans",
      title: "有素材还没回到事件里",
      body: `未归档日记 ${orphanJournals.length} 条，未归档照片 ${orphanPhotos.length} 张。`,
      action: "建议按日期和城市关联到已有事件",
      tone: "blue"
    });
  }

  if (!suggestions.length) {
    suggestions.push({
      id: "quiet-room",
      title: "房间很整齐",
      body: "目前没有明显缺口。可以写一封新信，或者把最近一次见面补成故事。",
      action: "继续轻量记录就好",
      tone: "mint"
    });
  }

  return suggestions;
};

export type MemoryCuration = {
  filmTitle: string;
  polaroidLine: string;
  narration: string;
  relationKeywords: string[];
  hiddenLinks: AiLinkSuggestion[];
  storyLine: string[];
};

export type MapMemorySearchResult = {
  answer: string;
  routeTitle: string;
  matchedEventIds: string[];
  matchedCities: string[];
  tags: string[];
  routeNarration: string[];
};

export type PlanSuggestion = {
  id: string;
  title: string;
  subtitle: string;
  steps: string[];
  note: string;
  tone: "rose" | "mint" | "amber" | "blue";
};

const eventText = (event: MemoryEvent) =>
  `${event.title} ${event.summary} ${getEventCity(event)} ${event.location ?? ""} ${event.tags.join(" ")}`.toLowerCase();

const sharedTags = (left: string[], right: string[]) => left.filter((tag) => right.includes(tag));

const sortEventsByDateAsc = (events: MemoryEvent[]) => [...events].sort((a, b) => a.date.localeCompare(b.date));

const sortEventsByDateDesc = (events: MemoryEvent[]) => [...events].sort((a, b) => b.date.localeCompare(a.date));

const makeEventLink = (event: MemoryEvent, reason: string): AiLinkSuggestion => ({
  id: event.id,
  title: event.title,
  meta: `${formatDate(event.date)} · ${getEventCity(event)} · ${eventKindLabels[event.kind]}`,
  reason
});

const kindMoodLine: Record<MemoryEventKind, string> = {
  date: "像一张第一次靠近的底片，值得被单独冲洗出来。",
  trip: "这是一段路，也是一条把彼此带向同一个方向的线。",
  meal: "热气、桌边和慢慢说完的话，构成了这一段的味道。",
  festival: "重要日子被点亮以后，普通时间也会多一点回声。",
  daily: "它很普通，但普通正是这段记忆最耐看的地方。",
  comfort: "这段记录的重点不是解释，而是把彼此轻轻接住。",
  promise: "它还带着下一次的方向，所以适合被放进故事线里。"
};

export const curateMemoryEvent = (event: MemoryEvent, content: CoupleContent): MemoryCuration => {
  const related = getRelated(content, event);
  const city = getEventCity(event);
  const moodLabel = event.mood ? moodMeta[event.mood].label : "";
  const relationKeywords = unique([
    ...event.tags,
    city,
    moodLabel,
    ...related.albums.flatMap((album) => album.tags),
    ...related.journals.flatMap((entry) => entry.tags),
    ...related.wishes.map((wish) => wishCategoryLabels[wish.category])
  ]).slice(0, 8);

  const hiddenLinks = sortEventsByDateDesc(content.events)
    .filter((item) => item.id !== event.id)
    .map((item) => {
      const itemCity = getEventCity(item);
      const tags = sharedTags(event.tags, item.tags);
      const reason =
        itemCity === city && city !== "日常"
          ? `同样发生在 ${city}，可以并排看成一条城市支线`
          : tags.length
            ? `共享 ${tags.slice(0, 2).join("、")}，像同一个主题的另一张底片`
            : item.kind === event.kind
              ? `同属${eventKindLabels[event.kind]}，适合放进同一组回忆`
              : "";
      return reason ? makeEventLink(item, reason) : null;
    })
    .filter((item): item is AiLinkSuggestion => Boolean(item))
    .slice(0, 3);

  const anchors = sortEventsByDateAsc(content.events)
    .filter((item) => item.pinned || item.id === event.id || getEventCity(item) === city || sharedTags(item.tags, event.tags).length)
    .slice(0, 5);
  const storyLine = anchors.map((item) => {
    const prefix = item.id === event.id ? "现在打开" : formatDate(item.date);
    return `${prefix}：${item.title}`;
  });

  const relatedBits = compact([
    related.photos.length ? `${related.photos.length} 张照片` : "",
    related.journals.length ? `${related.journals.length} 篇日记` : "",
    related.letters.length ? `${related.letters.length} 封信` : "",
    related.wishes.length ? `${related.wishes.length} 个愿望` : ""
  ]);

  return {
    filmTitle: `${city === "日常" ? "日常胶片" : `${city} 胶片`} · ${event.title}`,
    polaroidLine: firstSentence(event.summary, kindMoodLine[event.kind]),
    narration: `${kindMoodLine[event.kind]}这次策展只把已经留下的素材重新排好：${relatedBits.join("、") || "封面和摘要"}先作为入口，${hiddenLinks.length ? "旁边再放几条隐藏关联，方便以后继续回看。" : "等补上照片、日记或信件以后，它会更完整。"}`,
    relationKeywords,
    hiddenLinks,
    storyLine
  };
};

const mapKindWords: Record<MemoryEventKind, string[]> = {
  date: ["见面", "约会", "第一次"],
  trip: ["旅行", "路线", "路上", "城市", "散步"],
  meal: ["吃", "饭", "火锅", "晚饭", "奶茶", "餐"],
  festival: ["纪念日", "生日", "节日", "惊喜"],
  daily: ["日常", "普通", "今天"],
  comfort: ["抱抱", "安慰", "修复", "和好"],
  promise: ["约定", "愿望", "计划", "下次"]
};

const extractSearchTokens = (query: string) =>
  unique(query.split(/[\s,，。！？?；;、]+/).filter((item) => item.length >= 2)).slice(0, 10);

export const searchMemoryMap = (query: string, content: CoupleContent): MapMemorySearchResult => {
  const rawQuery = query.trim();
  const normalizedQuery = rawQuery.toLowerCase();
  const tokens = extractSearchTokens(normalizedQuery);
  const knownCities = unique(content.events.map(getEventCity));
  const requestedCities = knownCities.filter((city) => city !== "日常" && normalizedQuery.includes(city.toLowerCase()));
  const requestedTags = unique(content.events.flatMap((event) => event.tags)).filter((tag) =>
    normalizedQuery.includes(tag.toLowerCase())
  );
  const currentYear = new Date().getFullYear();
  const requestedYears = unique([
    ...(normalizedQuery.match(/20\d{2}/g) ?? []),
    normalizedQuery.includes("去年") ? String(currentYear - 1) : "",
    normalizedQuery.includes("今年") ? String(currentYear) : ""
  ]);
  const requestedKinds = (Object.keys(mapKindWords) as MemoryEventKind[]).filter((kind) =>
    mapKindWords[kind].some((word) => normalizedQuery.includes(word))
  );
  const wantsPhoto = hasAny(normalizedQuery, ["照片", "相册", "拍"]);
  const wantsJournal = hasAny(normalizedQuery, ["日记", "记录", "写"]);
  const wantsLetter = hasAny(normalizedQuery, ["信", "信箱", "回应"]);
  const wantsWish = hasAny(normalizedQuery, ["愿望", "约定", "计划", "下次"]);

  const scored = content.events
    .map((event) => {
      const city = getEventCity(event);
      const text = eventText(event);
      let score = 0;
      if (!rawQuery) score += 1;
      if (requestedCities.includes(city)) score += 10;
      if (requestedYears.includes(event.date.slice(0, 4))) score += 8;
      if (requestedKinds.includes(event.kind)) score += 7;
      score += requestedTags.filter((tag) => event.tags.includes(tag)).length * 5;
      score += tokens.filter((token) => text.includes(token)).length * 3;
      if (wantsPhoto && event.linkedPhotoIds.length) score += 4;
      if (wantsJournal && event.linkedJournalIds.length) score += 4;
      if (wantsLetter && event.linkedMailboxIds.length) score += 4;
      if (wantsWish && event.linkedWishIds.length) score += 4;
      return { event, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || b.event.date.localeCompare(a.event.date));

  const matchedEvents = (rawQuery ? scored.map((item) => item.event) : sortEventsByDateDesc(content.events)).slice(0, 6);
  const routeEvents = sortEventsByDateAsc(matchedEvents);
  const matchedCities = unique(routeEvents.map(getEventCity));
  const tags = unique(routeEvents.flatMap((event) => event.tags)).slice(0, 6);
  const routeNarration = routeEvents.map((event) => `${getEventCity(event)} · ${formatDate(event.date)}：${event.title}`);
  const routeTitle = rawQuery
    ? matchedCities.length
      ? `${matchedCities.join(" → ")} 的回忆路线`
      : "暂时没有精确路线"
    : "最近记忆路线";

  return {
    answer: matchedEvents.length
      ? rawQuery
        ? `我找到了 ${matchedEvents.length} 段相关记忆，先按时间串成一条可以回看的路线。`
        : "可以问我“我们在成都有哪些记忆”“找一次和吃饭有关的旅行”“去年发生过哪些约定”。"
      : "暂时没有找到完全匹配的记忆，可以换一个城市、年份、标签或事件类型试试。",
    routeTitle,
    matchedEventIds: matchedEvents.map((event) => event.id),
    matchedCities,
    tags,
    routeNarration
  };
};

const daysUntil = (targetDate: string) => {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const target = new Date(`${targetDate}T00:00:00`);
  return Math.ceil((target.getTime() - start.getTime()) / 86400000);
};

const wishSteps = (wish: Wish) => {
  if (wish.category === "food") {
    return ["先选一家不需要排太久的店", "把想说但没说完的话写成 3 个小点", "吃完后补一张照片或一句日记"];
  }
  if (wish.category === "place") {
    return ["挑一个天气舒服的半天", "先定一个轻松版本，不把行程塞满", "回来后把地点、照片和一句旁白关联起来"];
  }
  if (wish.category === "ritual") {
    return ["先准备最小材料", "保留一个可以一起完成的动作", "完成后归档成一个事件"];
  }
  if (wish.category === "movie") {
    return ["先各自选 2 个片名", "约一个不赶时间的晚上", "看完写一句只属于这次的短评"];
  }
  return ["把愿望拆成一个小动作", "约一个不用赶进度的时间", "完成后补一条证据到故事页"];
};

export const planGentleArrangement = (content: CoupleContent): PlanSuggestion[] => {
  const suggestions: PlanSuggestion[] = [];
  const nextOccasion = findNextOccasion(content.occasions);
  const activeWishes = [...content.wishes]
    .filter((wish) => wish.status !== "done")
    .sort((a, b) => daysUntil(a.targetDate) - daysUntil(b.targetDate));
  const openLetter = content.mailbox.find((letter) => !letter.response && (letter.replies?.length ?? 0) === 0);
  const nextWish = activeWishes[0];

  if (nextOccasion) {
    const leadDays = nextOccasion.occasion.surpriseLeadDays ?? 7;
    suggestions.push({
      id: `occasion-${nextOccasion.occasion.id}`,
      title: `${nextOccasion.occasion.title} 的轻准备`,
      subtitle:
        nextOccasion.daysLeft <= leadDays
          ? `${nextOccasion.daysLeft} 天后 · 现在适合慢慢准备`
          : `${formatDate(nextOccasion.targetDate)} · 提前 ${leadDays} 天提醒`,
      steps: ["挑 3 张最舍不得删的照片", "先写一版可以继续编辑的长信", "准备一个不贵但很贴心的小动作"],
      note: nextOccasion.occasion.giftPlan || nextOccasion.occasion.note,
      tone: "rose"
    });
  }

  if (nextWish) {
    suggestions.push({
      id: `wish-${nextWish.id}`,
      title: `${nextWish.title} 的下一步`,
      subtitle: `${wishCategoryLabels[nextWish.category]} · ${wishStatusLabels[nextWish.status]} · ${formatDate(nextWish.targetDate)}`,
      steps: wishSteps(nextWish),
      note: nextWish.note,
      tone: "mint"
    });
  }

  if (openLetter) {
    suggestions.push({
      id: `letter-${openLetter.id}`,
      title: "今天适合做一个小回应",
      subtitle: `${formatDate(openLetter.date)} · ${openLetter.author} 的信`,
      steps: ["先用 50 字短回复接住重点", "再决定要不要写成长信", "发送前保留一次手动编辑"],
      note: firstSentence(openLetter.body, "有一封信适合被温柔回应。"),
      tone: "amber"
    });
  }

  const latestEvent = sortEventsByDateDesc(content.events)[0];
  if (latestEvent) {
    suggestions.push({
      id: `today-${latestEvent.id}`,
      title: "今天可以完成的一个很小动作",
      subtitle: `${latestEvent.title} · ${getEventCity(latestEvent)}`,
      steps: compact([
        latestEvent.linkedPhotoIds.length ? "" : "补一张照片或封面",
        latestEvent.linkedJournalIds.length ? "" : "补一句当时为什么重要",
        latestEvent.linkedWishIds.length ? "" : "如果它指向下一次，就拆成一个愿望"
      ]).slice(0, 3),
      note: "只补一个缺口就够了，不需要把整段故事一次整理完。",
      tone: "blue"
    });
  }

  return suggestions
    .filter((item) => item.steps.length)
    .slice(0, 4);
};
