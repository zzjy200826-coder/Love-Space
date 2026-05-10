# Codex Skills Backup

这个目录用于迁移当前电脑上安装/下载过的 Codex skills。

## 内容

- `codex-skills/`: 来自 `C:\Users\zjy\.codex\skills`
- `agent-skills/`: 来自 `C:\Users\zjy\.agents\skills`
- `scripts\restore-skills.ps1`: 在新电脑上恢复 skills 的脚本

备份时已排除：

- `__pycache__`
- `*.pyc`
- skill 内部残留的 `.git` 元数据

## 在另一台电脑恢复

先 clone 这个仓库，然后在仓库根目录运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\codex-skills-backup\scripts\restore-skills.ps1
```

默认会复制到当前用户目录：

- `%USERPROFILE%\.codex\skills`
- `%USERPROFILE%\.agents\skills`

如果只想预览将会复制哪些内容：

```powershell
powershell -ExecutionPolicy Bypass -File .\codex-skills-backup\scripts\restore-skills.ps1 -WhatIf
```

## 注意

这个备份只包含 skill 文件本身，不包含 API key、环境变量、插件缓存、运行时安装包或 Codex 登录状态。新电脑上如果某个 skill 依赖额外工具，仍需要按该 skill 的说明安装对应依赖。
