import { seedContent, type CoupleContent } from "./content";
import { normalizeContent, type ContentStore, type ContentStoreStatus } from "./storage";

export { isHostedSpace } from "./hostedProfile";

export type SpaceMember = {
  username: string;
  displayName: string;
};

export class SpaceRequestError extends Error {
  constructor(readonly status: number) {
    super(`Love Space request failed (${status})`);
  }
}

export const spaceRequest = async <T>(path: string, init: RequestInit = {}): Promise<T> => {
  const response = await fetch(path, { cache: "no-store", signal: AbortSignal.timeout(65_000), ...init, credentials: "same-origin" });
  if (!response.ok) throw new SpaceRequestError(response.status);
  return response.status === 204 ? undefined as T : await response.json() as T;
};

export const jsonRequest = (method: "POST" | "PUT", value: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(value)
});

type Snapshot = { content: CoupleContent | null; revision: number };

const hostedStatus = (ok: boolean, message: string, savedContent?: CoupleContent): ContentStoreStatus => ({
  mode: "hosted",
  ok,
  message,
  savedContent,
  updatedAt: new Date().toISOString()
});

const isPrivateRecord = (content: CoupleContent) =>
  content.events.some((event) => event.visibility === "private") ||
  content.journalEntries.some((entry) => entry.isPrivate || entry.visibility === "private");

const isStoredMedia = (value: string) =>
  value === seedContent.config.heroImage || /^\/api\/photos\/[a-zA-Z0-9_-]+$/.test(value);
const localImagePattern = /^data:image\/(jpeg|png|webp|gif|avif);base64,/i;

export function validateSharedContent(content: CoupleContent) {
  if (isPrivateRecord(content)) return "个人私密记录请保留在本地。";
  const imageReferences = [
    content.config.heroImage,
    ...content.photos.map((item) => item.url),
    ...content.albums.map((item) => item.coverUrl),
    ...content.articles.map((item) => item.cover),
    ...content.memories.map((item) => item.cover),
    ...content.events.map((item) => item.cover),
    ...content.occasions.map((item) => item.heroImage),
    ...content.materialInbox.map((item) => item.fileUrl)
  ];
  if (imageReferences.some((value) => value && !isStoredMedia(value) && !localImagePattern.test(value))) {
    return "请用文件上传图片。旧相册路径、外链和音频需要单独迁移。";
  }
  return "";
}

const uploadMedia = async (content: CoupleContent, uploadedMedia: Map<string, string>) => {
  const next = structuredClone(content);
  const references = new Map<string, Array<(src: string) => void>>();
  const register = (value: string | undefined, assign: (src: string) => void) => {
    if (!value || isStoredMedia(value)) return;
    if (!localImagePattern.test(value)) {
      throw new Error("请选择本机图片上传。旧备份里的外链、原相册文件路径和音频需要单独迁移。");
    }
    const registered = references.get(value);
    if (registered) registered.push(assign);
    else references.set(value, [assign]);
  };
  const upload = async (value: string) => {
    const comma = value.indexOf(",");
    if (value.length - comma - 1 > 16 * 1024 * 1024) throw new Error("单张照片不能超过 12 MB。");
    const mime = value.slice(5, value.indexOf(";")).toLowerCase();
    const bytes = Uint8Array.from(atob(value.slice(comma + 1)), (character) => character.charCodeAt(0));
    const file = new Blob([bytes], { type: mime });
    const { src } = await spaceRequest<{ src: string }>("/api/photos", {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file
    });
    uploadedMedia.set(value, src);
  };

  next.config.password = "";
  delete next.config.inviteCode;
  register(next.config.heroImage, (src) => { next.config.heroImage = src; });
  for (const photo of next.photos) register(photo.url, (src) => { photo.url = src; });
  for (const album of next.albums) register(album.coverUrl, (src) => { album.coverUrl = src; });
  for (const article of next.articles) register(article.cover, (src) => { article.cover = src; });
  for (const memory of next.memories) register(memory.cover, (src) => { memory.cover = src; });
  for (const event of next.events) register(event.cover, (src) => { event.cover = src; });
  for (const occasion of next.occasions) register(occasion.heroImage, (src) => { occasion.heroImage = src; });
  for (const item of next.materialInbox) register(item.fileUrl, (src) => { item.fileUrl = src; });

  const pending = [...references.keys()].filter((value) => !uploadedMedia.has(value));
  const batchSize = 4;
  for (let offset = 0; offset < pending.length; offset += batchSize) {
    const batch = await Promise.allSettled(pending.slice(offset, offset + batchSize).map(upload));
    const failure = batch.find((result) => result.status === "rejected");
    if (failure?.status === "rejected") throw failure.reason;
  }
  for (const [source, assigners] of references) {
    const uploaded = uploadedMedia.get(source);
    if (!uploaded) throw new Error("照片上传未完成，请重新导入。");
    for (const assign of assigners) assign(uploaded);
  }
  return next;
};

export function createHostedStore(onSessionExpired: () => void): ContentStore {
  const uploadedMedia = new Map<string, string>();
  let revision: number | undefined;
  let requiresLogin = false;
  let queue = Promise.resolve();

  const expiredStatus = () => ({
    ...hostedStatus(false, "会话已过期。你可以先下载当前改动，再重新登录。"),
    sessionExpired: true
  });

  const failure = (error: unknown, fallback: string, loading = false) => {
    if (error instanceof SpaceRequestError) {
      if (error.status === 401) {
        revision = undefined;
        requiresLogin = true;
        if (loading) onSessionExpired();
        return expiredStatus();
      }
      if (error.status === 409) {
        revision = undefined;
        return hostedStatus(false, "对方已更新空间。你的改动未写入，可先保留这份改动，再查看云端版本。");
      }
      if (error.status === 413) return hostedStatus(false, "文件或记录超过云端大小上限。");
      if (error.status === 400 || error.status === 415 || error.status === 422) {
        return hostedStatus(false, "云端未接受这次提交。请检查图片格式与记录内容。");
      }
      return hostedStatus(false, fallback);
    }
    return hostedStatus(false, error instanceof TypeError || error instanceof DOMException ? fallback : error instanceof Error ? error.message : fallback);
  };

  return {
    mode: "hosted",
    load: async () => {
      try {
        const snapshot = await spaceRequest<Snapshot>("/api/content");
        const content = normalizeContent(snapshot.content ?? seedContent);
        revision = snapshot.revision;
        requiresLogin = false;
        return { content, status: hostedStatus(true, "已读取两人的共享空间。") };
      } catch (error) {
        return { content: normalizeContent(seedContent), status: failure(error, "无法读取云端空间，请重试。", true) };
      }
    },
    save: (content) => {
      const write = queue.then(async () => {
        if (requiresLogin) return expiredStatus();
        if (revision === undefined) return hostedStatus(false, "请保留改动，再读取最新云端版本。");
        const validation = validateSharedContent(content);
        if (validation) return hostedStatus(false, validation);
        try {
          const prepared = await uploadMedia(content, uploadedMedia);
          const result = await spaceRequest<Snapshot>("/api/content", jsonRequest("PUT", { content: prepared, revision }));
          uploadedMedia.clear();
          revision = result.revision;
          return hostedStatus(true, "已同步到两人的共享空间。", normalizeContent(result.content ?? prepared));
        } catch (error) {
          return failure(error, "云端保存失败，改动暂留在这个页面。");
        }
      });
      queue = write.then(() => undefined);
      return write;
    },
    reset: async () => hostedStatus(false, "共享空间请逐条处理记录。")
  };
}
