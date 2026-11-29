# Love Space 正式版部署

`pnpm build:private` 生成空白共享空间。发布只需要 `dist-private/`、`server/index.mjs`、`server/database.mjs` 和 `deploy/`。共享记录、账号和照片保存在服务端 SQLite，图片请求与记录请求都要验证登录会话。

## 本地验收

使用 Node.js 24 LTS 或更新受支持版本。在项目目录运行以下命令。验收自行生成两个临时账户和合成图片，并使用独立临时数据库。

```sh
pnpm install --frozen-lockfile
pnpm build:private
pnpm audit:private
```

## 香港云主机

1. 使用 Ubuntu 24.04 LTS、持久系统盘和公网 IP。用于 HTTPS 的域名添加 A 记录指向主机 IPv4。AAAA 仅在已验证 IPv6 可达时配置。网站向公网开放 TCP 80、443。将 SSH 入站限制到管理来源。
2. 安装 [Node.js 24 LTS](https://nodejs.org/en/download) 和 [Caddy](https://caddyserver.com/docs/install)。配套 unit 默认使用 `/usr/local/bin/node`，按主机上 `command -v node` 的结果调整。
3. 将发布文件放在 `/opt/love-space`，应用目录和 unit 由 root 持有。创建不可登录的系统用户 `love-space`，保留 `/var/lib/love-space` 作为服务数据目录。

```sh
id love-space >/dev/null 2>&1 || sudo useradd --system --user-group --no-create-home --shell /usr/sbin/nologin love-space
sudo install -d -o love-space -g love-space -m 0700 /var/lib/love-space
sudo install -m 0644 /opt/love-space/deploy/love-space.service /etc/systemd/system/love-space.service
sudoedit /etc/love-space.env
```

将 `/etc/love-space.env` 中的域名替换成实际域名。值末尾省略斜杠。

```text
LOVE_SPACE_PUBLIC_ORIGIN=https://love.example.org
```

4. 在服务器的 Bash 终端为两位成员各创建一个独立账号。登录名只使用小写字母、数字、短横线和下划线，密码至少 12 个字符。每位成员使用自己的密码。输入时终端隐藏密码，密码通过标准输入传到程序。

```bash
sudo -v
read -rsp 'Member password: ' love_space_password
printf '\n'
printf '%s\n' "$love_space_password" |
  sudo -u love-space env LOVE_SPACE_DATA_DIR=/var/lib/love-space \
    /usr/local/bin/node /opt/love-space/server/index.mjs user set member-one '第一位成员'
unset love_space_password
```

对 `member-two` 重复一次。设置现有账号的密码会撤销其旧会话。

5. 将 `deploy/Caddyfile.example` 对应站点配置添加到 Caddyfile，改成相同域名。Caddy 在 DNS 生效且端口可达后会自动签发和续期证书。

```sh
sudo systemd-analyze verify /etc/systemd/system/love-space.service
sudo systemctl daemon-reload
sudo systemctl enable --now love-space
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
curl --fail https://love.example.org/api/session
```

匿名会话查询应返回 `{"user":null}`。分别用两个独立浏览器登录，保存一条测试回忆并上传合成图。另一端刷新后应看到同一条记录和图片。退出后，直接请求图片地址和共享内容 API 应返回 401。

## 备份与迁移

在试用释放时间之前，将 SQLite 备份复制到自己的私有存储。备份包含共享内容、账号密码哈希和原图，恢复后需要重新登录。导出的 JSON 只记录照片引用，用于同一数据库内的文本恢复。迁移旧版内容时先筛出两人同意共享的记录，再通过照片上传将旧本地路径改为服务器照片引用。

```sh
sudo -u love-space env LOVE_SPACE_DATA_DIR=/var/lib/love-space \
  /usr/local/bin/node /opt/love-space/server/index.mjs backup \
  "/var/lib/love-space/love-space-backup-$(date +%F-%H%M%S).sqlite"
```

恢复时，在目标服务器以同样的权限将备份作为 `love-space.sqlite` 放入一个空的私有数据目录，然后启动服务。保持原数据库与备份副本，直到用两位测试账号重新验收。
