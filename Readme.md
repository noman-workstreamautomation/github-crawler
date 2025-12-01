# GitHub Crawler

A TypeScript-based GitHub repository crawler that fetches star counts for 100,000 repositories using GitHub's GraphQL API and stores them in PostgreSQL.

## 🏗️ Architecture

This project follows **Clean Architecture** principles with clear separation of concerns:

```
src/
├── domain/              # Core business entities and interfaces (no dependencies)
│   ├── entities/        # Repository entity
│   └── interfaces/      # IGitHubClient, IRepositoryStore
├── infrastructure/      # External dependencies (GitHub API, PostgreSQL)
│   ├── github/          # GitHub GraphQL client implementation
│   └── database/        # PostgreSQL implementation & migrations
├── application/         # Use cases and business logic orchestration
│   └── usecases/        # CrawlStarsUseCase
└── presentation/        # CLI interface and logging utilities
```

### Design Principles

- ✅ **Dependency Injection**: Dependencies injected via constructors
- ✅ **Separation of Concerns**: Each layer has a single responsibility
- ✅ **Anti-Corruption Layer**: Domain layer is isolated from external dependencies
- ✅ **Immutability**: Readonly properties in domain entities
- ✅ **Interface Segregation**: Small, focused interfaces
- ✅ **Type Safety**: Strict TypeScript with no `any` types

## ✨ Features

- ✅ Crawls 100,000 GitHub repositories efficiently
- ✅ Respects GitHub API rate limits with intelligent backoff
- ✅ Retry mechanism with exponential backoff (max 5 retries)
- ✅ Efficient batch database operations using UPSERT
- ✅ PostgreSQL schema optimized for daily incremental updates
- ✅ GitHub Actions workflow with PostgreSQL service container
- ✅ CSV export functionality
- ✅ Full TypeScript with strict mode enabled
- ✅ Comprehensive logging and progress tracking

## 📋 Prerequisites

- **Node.js** 20+
- **PostgreSQL** 16+ (or Docker)
- **GitHub Personal Access Token**

## 🚀 Setup

### 1. Clone the repository

```bash
git clone https://github.com/noman-workstreamautomation/github-crawler.git
cd github-crawler
```

### 2. Install dependencies

```bash
npm install
```

### 3. Setup PostgreSQL

**Option A: Using Docker (Recommended)**

```bash
docker run --name github-crawler-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=github_crawler \
  -p 5432:5432 \
  -d postgres:16
```

**Option B: Local PostgreSQL Installation**

Install PostgreSQL and create a database named `github_crawler`. 

### 4. Configure environment variables

```bash
cp .env.example .env
```

Edit `.env` and add your credentials:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/github_crawler
GITHUB_TOKEN=your_github_token_here
```

**Get a GitHub Token:**
1. Go to https://github.com/settings/tokens
2. Click "Generate new token (classic)"
3. Select scope: `public_repo`
4. Copy the token to your `.env` file

### 5. Run database migrations

```bash
npm run setup-postgres
```

## 🎯 Usage

### Local Development

```bash
# Crawl repositories
npm run crawl-stars

# Export data to CSV
npm run export-data
```

The exported CSV will be available at `output/data.csv`.

### GitHub Actions

The workflow runs automatically:
- **Daily** at 2 AM UTC (via cron schedule)
- **Manually** via workflow_dispatch

To run manually:
1. Go to **Actions** tab in your GitHub repository
2. Select **GitHub Crawler** workflow
3. Click **Run workflow**

The crawled data will be uploaded as an artifact named `crawled-data`. 

## 🗄️ Database Schema

### `repositories` Table

| Column | Type | Description |
|--------|------|-------------|
| `id` | BIGINT | Primary key (GitHub internal ID) |
| `name` | VARCHAR(255) | Repository name |
| `owner` | VARCHAR(255) | Repository owner |
| `stars` | INTEGER | Star count |
| `created_at` | TIMESTAMPTZ | Repository creation date |
| `updated_at` | TIMESTAMPTZ | Last repository update |
| `last_crawled_at` | TIMESTAMPTZ | Last crawl timestamp |

### Indexes

- `idx_repos_stars`: Optimized for sorting by stars (DESC)
- `idx_repos_last_crawled`: Optimized for incremental updates
- `idx_repos_owner_name`: Optimized for repository lookups

### `repository_snapshots` Table

For future extensibility - tracks historical star counts over time.

| Column | Type | Description |
|--------|------|-------------|
| `id` | SERIAL | Primary key |
| `repository_id` | BIGINT | Foreign key to repositories |
| `stars` | INTEGER | Star count snapshot |
| `snapshot_date` | DATE | Date of snapshot |
| `created_at` | TIMESTAMPTZ | Record creation time |

## ⚡ Performance

### Current Implementation (100,000 repos)

- **API Calls**: ~1,000 requests (100 repos per request)
- **Expected Runtime**: 15-25 minutes (depending on rate limits)
- **Database Operations**: Batch upserts for efficiency
- **Rate Limit Handling**: Intelligent waiting when limits approached

### Key Optimizations

1. **Batch Processing**: Fetch 100 repos per GraphQL query
2. **Efficient Upserts**: `INSERT ...  ON CONFLICT DO UPDATE`
3. **Connection Pooling**: PostgreSQL connection pool
4. **Rate Limit Awareness**: Monitor and respect GitHub API limits
5. **Retry Logic**: Exponential backoff for transient failures

## 📈 Scaling to 500 Million Repositories

### What Would Change:

#### 1. **Distributed Architecture**
- **Message Queue**: RabbitMQ/SQS for work distribution
- **Worker Pool**: Multiple crawler instances with separate GitHub tokens
- **Coordinator Service**: Manages work assignment and progress tracking
- **Load Balancer**: Distribute API requests across workers

#### 2. **Database Optimization**
- **Horizontal Sharding**: Partition by repository ID ranges (e.g., 0-100M, 100M-200M)
- **Table Partitioning**: Partition by date ranges for time-series data
- **Read Replicas**: Separate read and write operations
- **Hot/Cold Storage**: Recent data in fast storage, historical in cheaper storage
- **Indexing Strategy**: Partial indexes for frequently queried subsets

#### 3. **API Strategy**
- **Multiple Tokens**: Rotate between 50-100 GitHub tokens (5000 req/hour each = 500K req/hour total)
- **Prioritization**: Crawl popular repos more frequently
- **Incremental Updates**: Only fetch repos changed since last crawl
- **Delta Synchronization**: Track and update only changed fields

#### 4. **Storage & Caching**
- **Object Storage**: S3/GCS for raw API responses (cheaper, archival)
- **Redis Cache**: Cache frequently accessed repo metadata
- **CDN**: Serve static exports via CloudFront/Cloudflare
- **Columnar Format**: Parquet files for analytics workloads

#### 5. **Data Pipeline**
- **Stream Processing**: Apache Kafka for real-time ingestion
- **Batch Processing**: Apache Spark for aggregations and analytics
- **Data Lake**: Long-term storage with query federation
- **ETL Jobs**: Scheduled transformations for reporting

#### 6. **Infrastructure**
- **Container Orchestration**: Kubernetes for auto-scaling
- **Service Mesh**: Istio for observability and resilience
- **Monitoring**: Prometheus + Grafana for metrics
- **Distributed Tracing**: Jaeger/OpenTelemetry for debugging
- **Alerting**: PagerDuty for critical failures

#### 7. **Cost Optimization**
- **Spot Instances**: Use for non-critical workers (50-70% cost savings)
- **Reserved Capacity**: For baseline infrastructure
- **Tiered Storage**: Move old data to Glacier/Coldline
- **Query Optimization**: Materialized views for common queries

#### 8. **Estimated Infrastructure**

| Component | Quantity | Purpose |
|-----------|----------|---------|
| Worker Nodes | 100-200 | Parallel crawling |
| PostgreSQL Shards | 50-100 | Distributed storage |
| Read Replicas | 10-20 per shard | Query distribution |
| Kafka Brokers | 10-15 | Event streaming |
| Redis Nodes | 5-10 | Caching layer |
| S3 Buckets | Multiple | Raw data archival |

#### 9. **Timeline & Throughput**

With 100 GitHub tokens and optimized architecture:
- **Throughput**: ~10M repos per hour
- **Total Time**: ~50 hours for initial crawl (2 days)
- **Daily Updates**: ~2-3 hours for changed repos only

## 🔄 Schema Evolution for Extended Metadata

### Future Requirements

Support for:
- Issues and their comments
- Pull requests and reviews
- Commits inside PRs
- CI checks and statuses

### Extended Schema Design

```sql
-- Issues table
CREATE TABLE issues (
    id BIGINT PRIMARY KEY,
    repository_id BIGINT REFERENCES repositories(id),
    number INTEGER NOT NULL,
    title TEXT,
    state VARCHAR(50),
    comment_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    UNIQUE(repository_id, number)
);

CREATE INDEX idx_issues_repo ON issues(repository_id);
CREATE INDEX idx_issues_updated ON issues(updated_at);

-- Pull Requests table
CREATE TABLE pull_requests (
    id BIGINT PRIMARY KEY,
    repository_id BIGINT REFERENCES repositories(id),
    number INTEGER NOT NULL,
    title TEXT,
    state VARCHAR(50),
    comment_count INTEGER DEFAULT 0,
    review_count INTEGER DEFAULT 0,
    commit_count INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ,
    merged_at TIMESTAMPTZ,
    UNIQUE(repository_id, number)
);

CREATE INDEX idx_prs_repo ON pull_requests(repository_id);
CREATE INDEX idx_prs_state ON pull_requests(state);

-- Comments (polymorphic - for both issues and PRs)
CREATE TABLE comments (
    id BIGINT PRIMARY KEY,
    parent_type VARCHAR(20), -- 'issue' or 'pull_request'
    parent_id BIGINT NOT NULL,
    author VARCHAR(255),
    body TEXT,
    created_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
);

CREATE INDEX idx_comments_parent ON comments(parent_type, parent_id);

-- PR Reviews
CREATE TABLE reviews (
    id BIGINT PRIMARY KEY,
    pull_request_id BIGINT REFERENCES pull_requests(id),
    author VARCHAR(255),
    state VARCHAR(50), -- 'APPROVED', 'CHANGES_REQUESTED', 'COMMENTED'
    body TEXT,
    created_at TIMESTAMPTZ
);

CREATE INDEX idx_reviews_pr ON reviews(pull_request_id);

-- CI Checks
CREATE TABLE ci_checks (
    id BIGINT PRIMARY KEY,
    pull_request_id BIGINT REFERENCES pull_requests(id),
    name VARCHAR(255),
    status VARCHAR(50), -- 'SUCCESS', 'FAILURE', 'PENDING'
    conclusion VARCHAR(50),
    created_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ
);

CREATE INDEX idx_checks_pr ON ci_checks(pull_request_id);
```

### Efficient Update Strategy

**Problem**: A PR gets 10 comments today, then 20 comments tomorrow. 

**Solution**: Incremental updates with minimal row impact

```typescript
// 1. Fetch only new comments since last update
const lastUpdate = await getLastUpdateTime(prId);
const newComments = await fetchCommentsSince(prId, lastUpdate);

// 2. Insert only new comments (idempotent)
await db.query(`
  INSERT INTO comments (id, parent_type, parent_id, author, body, created_at, updated_at)
  VALUES ${newComments.map(formatComment)}
  ON CONFLICT (id) DO NOTHING
`);

// 3. Update denormalized count (1 row update)
await db.query(`
  UPDATE pull_requests
  SET comment_count = comment_count + ${newComments.length},
      updated_at = NOW()
  WHERE id = $1
`, [prId]);
```

**Result**: Only 1 row updated in `pull_requests` + 10 inserts for new comments = **minimal impact**

### Key Principles

1. **Denormalized Counts**: Store `comment_count`, `review_count` in parent tables
2. **Incremental Fetching**: Use `updated_at` timestamps to fetch only changes
3. **Idempotent Operations**: `ON CONFLICT DO NOTHING` for retry safety
4. **Batch Updates**: Update counts in batches, not per-comment
5. **Materialized Views**: Pre-computed aggregations for analytics
6. **Event Sourcing**: Optional audit trail for compliance

## 🧪 Testing

```bash
# Build the project
npm run build

# Run setup
npm run setup-postgres

# Test crawl (will fetch 100,000 repos)
npm run crawl-stars

# Export results
npm run export-data
```

## 📁 Project Structure

```
github-crawler/
├── src/
│   ├── domain/
│   │   ├── entities/
│   │   │   └── Repository.ts
│   │   └── interfaces/
│   │       ├── IRepositoryStore.ts
│   │       └── IGitHubClient.ts
│   ├── infrastructure/
│   │   ├── github/
│   │   │   └── GitHubGraphQLClient.ts
│   │   └── database/
│   │       ├── PostgresRepositoryStore.ts
│   │       └── migrations. ts
│   ├── application/
│   │   └── usecases/
│   │       └── CrawlStarsUseCase.ts
│   ├── presentation/
│   │   └── cli.ts
│   └── index.ts
├── scripts/
│   ├── setup-postgres.ts
│   ├── crawl-stars.ts
│   └── export-data.ts
├── . github/
│   └── workflows/
│       └── crawler.yml
├── output/                 # Generated CSV exports
├── dist/                   # Compiled JavaScript
├── package.json
├── tsconfig.json
├── . env.example
└── README. md
```

## 📝 License

MIT

## 👤 Author

**Noman** - [noman-workstreamautomation](https://github.com/noman-workstreamautomation)

---

**Assignment completed for**: Software Engineer Take-Home Assignment