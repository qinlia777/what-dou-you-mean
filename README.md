# 这句话什么意思

AI 潜台词分析工具 —— 输入一句话，帮你读懂话外之音。

## 技术栈

- Next.js 14 (App Router) + TypeScript
- Tailwind CSS
- Anthropic Claude API (`@anthropic-ai/sdk`)

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置环境变量

```bash
cp .env.local.example .env.local
```

编辑 `.env.local`，填入你的 Anthropic API Key：

```
ANTHROPIC_API_KEY=sk-ant-xxxxx
```

API Key 获取地址：https://console.anthropic.com/settings/keys

### 3. 启动开发服务器

```bash
npm run dev
```

打开 http://localhost:3000 查看页面。

### 4. 测试 API 接口

```bash
curl -X POST http://localhost:3000/api/analyze \
  -H "Content-Type: application/json" \
  -d '{"message": "你忙吧", "context": "周末约饭被拒绝后", "relationship": "romantic"}'
```

## 部署到 Vercel

1. 将代码推到 GitHub
2. 在 [vercel.com](https://vercel.com) 导入项目
3. 在 Vercel 项目设置中添加环境变量 `ANTHROPIC_API_KEY`
4. 部署完成
