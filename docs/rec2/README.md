# Nebron Recommendation V2 — Verification & Architecture Notes

## Decisions (`DECISIONS.md`)
- `DECISION_DIVERSITY_ALGORITHM`: `mmr` (Maximal Marginal Relevance, default `lambda = 0.65`, overridable via Redis key `rec:mmr:lambda`)
- `DECISION_EXPLORATION_STRATEGY`: `epsilon-greedy` (default `epsilon = 0.08`, deterministic per cursor/bucket PRNG)
- `DECISION_AFFINITY_REFRESH`: `streaming-5min` (Redis staging buffer + 5-min flush scheduler, with 6h full recompute fallback and 30-min session affinity `0.75 * longTerm + 0.25 * session`)
- `DECISION_AB_BUCKETING`: `user-id-hash-mod-100` (deterministic SHA-256 user+experiment bucketing, admin UI at `/admin/recommendations/experiments`)
- `DECISION_VECTOR_SEARCH`: `sampling` (Monte Carlo / `$sample` over `content_embeddings`; see Known Limitations below)

## Baseline vs Final Live Feed Comparison
- **Baseline snapshot** (`baseline-feed.json`, pre-REC2 cold-start rule-based ranking):
  - 20 items (`isColdStart: true`, all `reason: "trending"`), top-2 dominated back-to-back by the same author (`e2e_a_1795964694686`).
- **Final snapshot** (`final-feed.json`, Ranking v2 + MMR `lambda = 0.65` + Reason Labels + Debug Headers):
  - 20 items (`isColdStart: true`, `reason: "trending"`, `reasonLabel: "Trending now"`, `scoreBreakdown` populated).
  - **20 / 20 rank positions changed** vs `baseline-feed.json`.
  - **7 unique authors in Top 10** (MMR spreads consecutive creators instead of repeating one author).
  - Response headers on non-admin request: `X-Rec-Variant: v2`, `Cache-Control: private, max-age=60, stale-while-revalidate=300`, `X-Rec-Cache` withheld (`null` unless authenticated as admin).
  - Live feedback roundtrip verified: `POST /recommendations/feedback` (`not_interested`) hid the top item in subsequent `GET /recommendations/feed`, and `DELETE /recommendations/feedback/...` cleaned it up (`204`).

## Known Limitations & Future Work
1. **Vector Search (`DECISION_VECTOR_SEARCH: sampling`)**: Candidate generation in `getSimilarContent` and `recommendation-service` embedding similarity currently uses MongoDB `$sample` + in-process cosine similarity. Above ~50K active users or >250K embedded items, migrate candidate retrieval to Meilisearch vector indexes (already deployed in `infra`) to preserve `< 500ms` p95 latency.
2. **Offset-based cursor pagination**: `encodeCursor` / `decodeCursor` uses `{ offset, lastSeenId, pool }`; new content arriving between page fetches can shift offsets slightly across infinite-scroll pages.
3. **Cold-start threshold (`COLD_START_THRESHOLD = 5`)**: Newly registered accounts without 5 interactions or affinity vectors receive MMR-diversified trending items until the 5-minute streaming affinity flush populates `user_content_affinity`.
