import { useEffect, useState, type FormEvent } from "react";
import { Heart, KeyRound, LockKeyhole, UserRound } from "lucide-react";
import App from "./App";
import { jsonRequest, spaceRequest, SpaceRequestError, type SpaceMember } from "./hostedSpace";
import { isPagesBuild } from "./hostedProfile";

type Session = { user: SpaceMember | null; loginWithEmail?: boolean };

export default function HostedEntrance() {
  const [session, setSession] = useState<Session>();
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const loginWithEmail = session?.loginWithEmail ?? isPagesBuild;

  useEffect(() => {
    const request = new AbortController();
    void spaceRequest<Session>("/api/session", { signal: request.signal }).then(
      (current) => {
        if (request.signal.aborted) return;
        setSession(current);
        setChecking(false);
      },
      () => {
        if (request.signal.aborted) return;
        setSession({ user: null });
        setError("暂时无法连接空间，可以稍后再试。");
        setChecking(false);
      }
    );
    return () => request.abort();
  }, []);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      setSession(await spaceRequest<Session>("/api/session", jsonRequest("POST", { username: username.trim(), password })));
      setPassword("");
    } catch (problem) {
      const code = problem instanceof SpaceRequestError ? problem.status : 0;
      setError(code === 429 ? "尝试太频繁，请稍后再试。"
        : code === 401 || code === 403 ? "请确认账号和密码，以及账号是否已加入空间。"
        : "现在无法登录，请稍后再试。");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    if (busy) return false;
    setBusy(true);
    try {
      await spaceRequest("/api/session", { method: "DELETE" });
      setSession({ user: null });
      return true;
    } catch (problem) {
      if (problem instanceof SpaceRequestError && problem.status === 401) {
        setSession({ user: null });
        return true;
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  if (session?.user) {
    return <App hosted={{
      member: session.user,
      signOut,
      onSessionExpired: () => {
        setSession({ user: null });
        setError("会话已过期，请重新登录。");
      }
    }} />;
  }

  return (
    <main className="gate journal-gate">
      <section className="gate-panel" aria-busy={checking || busy}>
        <div className="gate-panel__icon"><LockKeyhole size={28} /></div>
        <span>Love Space</span>
        <h1>打开我们的小宇宙</h1>
        {checking ? <p role="status">正在确认登录状态…</p> : (
          <form onSubmit={(event) => void signIn(event)}>
            <label>
              <span>{loginWithEmail ? "邮箱" : "账号"}</span>
              <div className="password-field">
                <UserRound size={18} />
                <input type={loginWithEmail ? "email" : "text"} autoComplete="username" autoCapitalize="none" required maxLength={loginWithEmail ? 254 : 64}
                  value={username} onChange={(event) => setUsername(event.target.value)}
                />
              </div>
            </label>
            <label>
              <span>密码</span>
              <div className="password-field">
                <KeyRound size={18} />
                <input type="password" autoComplete="current-password" required maxLength={256}
                  value={password} onChange={(event) => setPassword(event.target.value)}
                  aria-describedby={error ? "hosted-login-error" : undefined}
                />
              </div>
            </label>
            {error ? <strong className="form-error" id="hosted-login-error" role="alert">{error}</strong> : null}
            <button type="submit" disabled={busy}><Heart size={18} />{busy ? "正在登录…" : "登录空间"}</button>
          </form>
        )}
      </section>
    </main>
  );
}
