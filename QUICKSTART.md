# SocialSync AI - Quick Start Guide

## 🚀 Setup Instructions

### Prerequisites

Before you begin, ensure you have the following installed:

- **Node.js** 18+ and **npm**
- **pnpm** 8+ (`npm install -g pnpm`)
- **PostgreSQL** 14+ (or use Docker)
- **Redis** 7+ (or use Docker)

### 1. Clone and Install Dependencies

```bash
# Navigate to project directory
cd SocialSync

# Install dependencies
pnpm install

# This will install dependencies for all packages and apps
```

### 2. Set Up Environment Variables

```bash
# Copy environment template
cp .env.example .env.local

# Edit .env.local and fill in your values
nano .env.local
```

**Required variables:**
- `DATABASE_URL` - PostgreSQL connection string
- `REDIS_URL` - Redis connection string
- `OPENAI_API_KEY` - Your OpenAI API key

### 3. Set Up Database

```bash
# Generate Prisma client
pnpm db:generate

# Push schema to database (creates tables)
pnpm db:push

# Optional: Open Prisma Studio to inspect database
pnpm db:studio
```

### 4. Start Redis

**Using Docker:**
```bash
docker run -d -p 6379:6379 redis:7-alpine
```

**Or install Redis locally:**
```bash
# Ubuntu/Debian
sudo apt-get install redis-server

# macOS
brew install redis

# Start Redis
redis-server
```

### 5. Start Development Servers

```bash
# Start all services in development mode
pnpm dev

# This starts:
# - apps/web → Next.js frontend on http://localhost:3000
# - apps/api → Express API on http://localhost:3001
```

### 6. Run Example Workflow

```bash
# From the project root
cd examples

# Run the complete workflow example
node complete-workflow.js

# Or if using TypeScript directly
tsx complete-workflow.ts
```

## 🧪 Test the Components

### Test AI Transformation

```typescript
import { createTransformationService } from '@socialsync/ai';

const aiService = createTransformationService({
  openaiApiKey: process.env.OPENAI_API_KEY,
});

const result = await aiService.transformContent({
  originalIdea: "My content idea",
  platforms: [Platform.LINKEDIN, Platform.TWITTER],
});

console.log(result.content);
```

### Test Rate Limiting

```typescript
import { createSocialQueue } from '@socialsync/queue';
import Redis from 'ioredis';

const redis = new Redis();
const queueService = createSocialQueue({ redis });

const stats = await queueService.getRateLimiter().getStats({
  platform: Platform.LINKEDIN,
  accountId: 'test-account',
  window: '1hour',
});

console.log('Rate limit usage:', stats);
```

## 📦 Project Structure

```
SocialSync/
├── apps/
│   ├── web/              # Frontend (Next.js)
│   └── api/              # Backend API (Express)
├── packages/
│   ├── types/            # TypeScript types
│   ├── db/               # Database (Prisma)
│   ├── ai/               # AI transformation
│   ├── queue/            # Job queue (BullMQ)
│   └── api/              # Platform API clients
├── examples/             # Usage examples
└── README.md            # This file
```

## 🔧 Common Issues

### Issue: "Cannot connect to Redis"
**Solution:** Ensure Redis is running:
```bash
redis-cli ping  # Should return "PONG"
```

### Issue: "Database connection failed"
**Solution:** Check DATABASE_URL in .env.local:
```bash
# Test connection
psql $DATABASE_URL
```

### Issue: "Prisma client not generated"
**Solution:** Run:
```bash
pnpm db:generate
```

### Issue: "OpenAI API quota exceeded"
**Solution:** Check your OpenAI billing or use gpt-3.5-turbo instead of gpt-4:
```env
OPENAI_MODEL="gpt-3.5-turbo"
```

## 🎯 Next Steps

1. **Set up OAuth** for platform authentication (see `OAUTH_SETUP.md`)
2. **Build the frontend** with Next.js and Shadcn/UI
3. **Deploy** to production (see `DEPLOYMENT.md`)
4. **Monitor** queue health and rate limits
5. **Scale** workers based on load

## 📚 Learn More

- [Full Architecture](./ARCHITECTURE.md) - Detailed technical architecture
- [README](./README.md) - Complete feature overview
- [Examples](./examples/) - Practical usage examples

## 🆘 Need Help?

- Check the [GitHub Issues](https://github.com/your-repo/issues)
- Review [Architecture Documentation](./ARCHITECTURE.md)
- Run the example workflow to see the system in action

---

Happy building! 🚀
