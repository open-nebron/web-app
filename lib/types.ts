export type UserTheme = 'light' | 'dark' | 'system';
export type MessageRequestPolicy = 'everyone' | 'known' | 'nobody';
export type PrivacyVisibility = 'everyone' | 'contacts' | 'nobody';

export interface UserPrivacy {
  showOnlineStatus: PrivacyVisibility;
  showLastSeen: PrivacyVisibility;
  sendReadReceipts: boolean;
}

export interface AuthUser {
  userId: string;
  email: string;
  sessionId?: string;
}

export interface LoginResponse {
  accessToken: string;
  expiresIn: number;
}

export interface RefreshResponse {
  accessToken: string;
  expiresIn: number;
}

export interface RegisterResponse {
  userId: string;
}

export type SocialConnectionProvider = 'youtube' | 'github' | 'facebook' | 'x' | 'linkedin' | 'spotify' | 'steam';

export interface ConnectedSocialAccount {
  provider: SocialConnectionProvider;
  externalId: string;
  username: string;
  name: string | null;
  avatar: string | null;
  count: number | null;
  countLabel: 'subscribers' | 'followers' | 'connections';
  profileUrl: string | null;
  verified: boolean;
  connectedAt: string;
  verifiedAt: string;
}

export interface UserProfile {
  userId: string;
  username: string;
  name: string | null;
  dateOfBirth: string | null;
  about: string | null;
  bio: string | null;
  link?: string | null;
  language: string;
  theme: UserTheme;
  avatarUrl: string | null;
  bannerUrl: string | null;
  messageRequestPolicy?: MessageRequestPolicy;
  followerCount?: number;
  followingCount?: number;
  postCount?: number;
  isFollowingViewer?: boolean;
  isFollowedByViewer?: boolean;
  isAdmin?: boolean;
  isBanned?: boolean;
  verified?: boolean;
  verifiedAt?: string | null;
  verificationCategory?: string | null;
  isPrivate?: boolean;
  enableCreatorStudio?: boolean;
  presence?: 'active' | 'away' | 'focus' | 'hidden' | 'offline';
  presenceVisibility?: 'everyone' | 'followers' | 'mutuals' | 'nobody';
  focus_auto_reply?: string | null;
  focus_auto_reply_enabled?: boolean;
  hasPendingRequest?: boolean;
  pendingRequestId?: string | null;
  premiumPlan?: 'free' | 'crystel_lite' | 'crystel';
  premiumUntil?: string | null;
  premiumBadgeLabel?: string | null;
  premiumBadgeColor?: string | null;
  driveBoostGb?: number;
  connectedAccounts?: ConnectedSocialAccount[];
  includedBoosts?: number;
  createdAt: string;
  updatedAt: string | null;
}

export interface PostAuthor {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
}

export interface CommentAuthor {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
}

export interface CommentReplyToUser {
  userId: string;
  username: string;
}

export interface CommentParentPreview {
  id: string;
  body: string;
  createdAt: string;
  author: CommentAuthor;
}

export interface CommentReactionSummary {
  emoji: string;
  count: number;
  userIds: string[];
}

export interface Comment {
  id: string;
  postId?: string;
  reelId?: string;
  targetType?: 'post' | 'reel';
  parentCommentId?: string | null;
  replyToUserId?: string | null;
  replyToUser?: CommentReplyToUser | null;
  body: string;
  likeCount?: number;
  replyCount?: number;
  saveCount?: number;
  shareCount?: number;
  likedByViewer?: boolean;
  savedByViewer?: boolean;
  savedAt?: string;
  pinned?: boolean;
  pinnedAt?: string | null;
  editedAt?: string | null;
  mentions?: string[];
  hashtags?: string[];
  viaBotId?: string | null;
  viaBotName?: string | null;
  deleted?: boolean;
  createdAt: string;
  author: CommentAuthor;
  topReplies?: Comment[];
  parent?: CommentParentPreview;
  reactions?: CommentReactionSummary[];
}

export interface Post {
  id: string;
  contentType?: 'post' | 'reel';
  body: string;
  imageKey?: string | null;
  imageUrl?: string | null;
  blurhash?: string | null;
  videoUrl?: string | null;
  duration?: number;
  mentions?: string[];
  hashtags?: string[];
  likeCount: number;
  commentCount: number;
  saveCount?: number;
  shareCount?: number;
  likedByViewer: boolean;
  savedByViewer?: boolean;
  savedAt?: string;
  comments?: Comment[];
  viaBotId?: string | null;
  viaBotName?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  author: PostAuthor;
  recommendationReason?: 'following' | 'similar_interest' | 'trending' | 'discovery';
  reasonLabel?: string | null;
  scoreBreakdown?: RecommendationScoreBreakdown;
}

export type ShareContentType =
  | 'channel'
  | 'post'
  | 'reel'
  | 'comment'
  | 'live'
  | 'space_invite'
  | 'group_invite'
  | 'profile'
  | 'story'
  | 'message';

export interface ShareContentResponse {
  url: string;
  shareCount: number;
}

export interface TrendingHashtag {
  tag: string;
  postCount: number;
}

export interface HashtagPostsResponse {
  tag: string;
  postCount: number;
  data: Post[];
  hasMore: boolean;
}

export interface PostImageUploadUrlResponse {
  uploadUrl: string;
  objectKey: string;
  fields?: Record<string, string>;
  expiresAt?: string;
  maxBytes?: number;
  method?: string;
  headers?: Record<string, string>;
  expiresInSeconds?: number;
}

export interface PostImageConfirmResponse {
  verified: boolean;
  objectKey: string;
  url: string;
}

export interface UserFollowItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  isPrivate?: boolean;
  followerCount?: number;
  isFollowingViewer: boolean;
  isFollowedByViewer?: boolean;
}

export interface UserSuggestionItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  followerCount: number;
  reason?: 'followed_by_friends' | 'similar_interests' | 'popular';
  mutualFollowers?: number;
  contextLabel?: string;
}

export interface LanguageOption {
  code: string;
  name: string;
}

export interface MetaLimits {
  avatarMaxBytes: number;
  bannerMaxBytes: number;
  bioMaxChars: number;
  aboutMaxChars: number;
  nameMaxChars: number;
}

export interface MetaResponse {
  languages: LanguageOption[];
  themes: UserTheme[];
  defaultLanguage: string;
  limits: MetaLimits;
  acceptedImageTypes: string[];
}

export interface CheckUsernameResponse {
  available: boolean;
  reason?: 'taken' | 'reserved' | 'invalid_format';
}

export interface PresignedUploadSlot {
  uploadUrl: string;
  fields: Record<string, string>;
  objectKey: string;
  expiresAt: string;
  maxBytes: number;
}

export interface ConfirmUploadResponse {
  key: string;
  url: string;
}

export interface ApiErrorResponse {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface SessionDevice {
  browser?: string;
  os?: string;
  deviceType?: string;
  deviceName?: string;
}

export interface SessionItem {
  sessionId: string;
  userAgent?: SessionDevice | string;
  ip?: string;
  lastActiveAt?: string | null;
  createdAt: string;
  isCurrent?: boolean;
  isActive?: boolean;
}

export interface SessionsResponse {
  sessions: SessionItem[];
}

export type StoryMediaType = 'image' | 'video';

export interface StoryItem {
  id: string;
  authorId: string;
  mediaUrl: string;
  mediaType: StoryMediaType;
  thumbnailUrl?: string | null;
  duration: number;
  caption: string | null;
  viewedByMe: boolean;
  viewerCount?: number;
  createdAt: string;
  expiresAt: string;
}

export interface StoryGroup {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  isMine: boolean;
  stories: StoryItem[];
  hasUnviewed: boolean;
}

export interface StoriesFeedResponse {
  groups: StoryGroup[];
}

export interface StoryViewerItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  viewedAt: string;
}

export interface StoryViewersResponse {
  viewers: StoryViewerItem[];
  viewerCount: number;
}

export interface ReelAuthor {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  isFollowing: boolean;
}

export interface ReelItem {
  id: string;
  authorId: string;
  caption: string | null;
  videoUrl: string;
  thumbnailUrl: string | null;
  blurhash?: string | null;
  duration: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  saveCount?: number;
  shareCount?: number;
  likedByMe: boolean;
  savedByViewer?: boolean;
  savedAt?: string;
  createdAt: string;
  updatedAt: string;
  author: ReelAuthor;
  reasonLabel?: string | null;
  scoreBreakdown?: RecommendationScoreBreakdown;
}

export interface ReelsFeedResponse {
  items: ReelItem[];
  nextCursor: string | null;
}

export interface ReelCommentItem {
  id: string;
  reelId: string;
  targetType: 'reel';
  parentCommentId?: string | null;
  replyToUserId?: string | null;
  replyToUser?: CommentReplyToUser | null;
  body: string;
  likeCount?: number;
  replyCount?: number;
  saveCount?: number;
  shareCount?: number;
  likedByViewer?: boolean;
  savedByViewer?: boolean;
  savedAt?: string;
  deleted?: boolean;
  createdAt: string;
  author: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
  };
  topReplies?: ReelCommentItem[];
  parent?: CommentParentPreview;
}

export interface ReelLikerItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
}

export type AnalyticsPeriod = '7d' | '30d' | '90d';
export type AnalyticsContentType = 'post' | 'reel' | 'story';
export type AnalyticsSource =
  | 'feed'
  | 'profile'
  | 'explore'
  | 'shared'
  | 'hashtag'
  | 'recommendations';
export type FollowSourceType = 'profile' | 'feed' | 'reel' | 'search' | 'suggestion' | 'other';

export interface OverviewTopContentItem {
  contentType: AnalyticsContentType;
  contentId: string;
  preview: string;
  thumbnailUrl?: string | null;
  metrics: {
    impressions: number;
    reach: number;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    engagementScore: number;
  };
}

export interface OverviewDailyActivityPoint {
  date: string;
  followersGained: number;
  impressions: number;
  reach: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  engagement: number;
}

export interface AnalyticsDateRange {
  period: AnalyticsPeriod;
  from?: string;
  to?: string;
}

export interface AnalyticsOverviewDeltas {
  followersGained: number;
  profileVisits: number;
  posts: number;
  reels: number;
  stories: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  views: number;
  impressions: number;
  reach: number;
}

export interface AnalyticsOverviewResponse {
  period: AnalyticsPeriod;
  from?: string;
  to?: string;
  followers: { total: number; gained: number };
  profileVisits: number;
  content: { posts: number; reels: number; stories: number };
  engagement: {
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    views: number;
    impressions: number;
    reach: number;
  };
  topContent: OverviewTopContentItem[];
  topByType: {
    post: OverviewTopContentItem | null;
    reel: OverviewTopContentItem | null;
    story: OverviewTopContentItem | null;
  };
  dailyActivity: OverviewDailyActivityPoint[];
  activityHeatmap: number[][];
  bestPerformingDay: string | null;
  bestTimeToPost: number[];
  comparison?: AnalyticsOverviewResponse;
  deltas?: AnalyticsOverviewDeltas;
}

export type ReportScheduleDayOfWeek = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface ReportScheduleItem {
  id: string;
  userId: string;
  scheduleType: 'weekly' | 'monthly';
  dayOfWeek: ReportScheduleDayOfWeek | null;
  dayOfMonth: number | null;
  timeOfDay: string;
  timezone: string;
  email: string;
  active: boolean;
  lastSentAt: string | null;
  lastReportSummary: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PostAnalyticsRow {
  postId: string;
  preview: string;
  thumbnailUrl: string | null;
  createdAt: string;
  impressions: number;
  reach: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  profileVisits: number;
  newFollowers: number;
  engagementRate: number;
}

export interface ReelAnalyticsRow {
  reelId: string;
  preview: string;
  thumbnailUrl: string | null;
  createdAt: string;
  views: number;
  uniqueViews: number;
  watchSeconds: number;
  avgWatchSeconds: number;
  completionRate: number;
  replays: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  newFollowers: number;
}

export interface StoryAnalyticsRow {
  storyId: string;
  preview: string;
  thumbnailUrl: string | null;
  mediaType: 'image' | 'video' | null;
  createdAt: string;
  uniqueViewers: number;
  totalViews: number;
  completionRate: number;
  tapsForward: number;
  tapsBack: number;
  exits: number;
  replies: number;
}

export interface AnalyticsTimeSeriesBucket {
  date: string;
  impressions: number;
  reach: number;
  views: number;
  uniqueViews: number;
  watchSeconds: number;
  completions: number;
  tapsForward: number;
  tapsBack: number;
  exits: number;
  replays: number;
  likes: number;
  comments: number;
  replies: number;
  shares: number;
  saves: number;
}

export interface ContentAnalyticsDeepDiveResponse {
  contentType: AnalyticsContentType;
  contentId: string;
  preview: string;
  thumbnailUrl: string | null;
  mediaType?: 'image' | 'video' | null;
  createdAt: string;
  period: AnalyticsPeriod;
  profileVisits: number;
  newFollowers: number;
  totals: Omit<AnalyticsTimeSeriesBucket, 'date'>;
  series: AnalyticsTimeSeriesBucket[];
  trafficSources: Array<{ source: string; count: number }>;
  watchThroughBuckets?: Array<{
    bucket: string;
    minPct: number;
    count: number;
    percentage: number;
  }>;
  funnel?: {
    impressions: number;
    views: number;
    completed: number;
    replied: number;
  };
  hourlyViews?: Array<{ hourOffset: number; label: string; views: number }>;
}

export interface AudienceAnalyticsResponse {
  followerGrowth: Array<{ date: string; count: number }>;
  activeHours: Array<{ hour: number; followers: number }>;
  followSources: Array<{ source: string; count: number }>;
  activityHeatmap: number[][];
}

export type ExploreTrendingType = 'posts' | 'reels';
export type ExploreTrendingPeriod = '24h' | '7d' | '30d';
export type HashtagFeedTab = 'top' | 'recent' | 'media';
export type ExploreSuggestionReason = 'friends_of_friends' | 'similar_interests' | 'popular';

export interface ExploreTrendingResponse<T = Post | ReelItem> {
  type: ExploreTrendingType;
  period: ExploreTrendingPeriod;
  items: T[];
}

export interface ExploreSuggestionItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  followerCount: number;
  reason: ExploreSuggestionReason;
  contextLabel?: string;
}

export interface UserProfileStats {
  userId: string;
  postCount: number;
  reelCount: number;
  totalLikesReceived: number;
  totalViewsReceived: number;
  followerCount: number;
  followingCount: number;
  online?: boolean;
  lastSeenAt?: string | null;
  savedCount?: number;
  totalSharesReceived?: number;
  totalSavesReceived?: number;
}

export type SocialSearchType = 'posts' | 'reels' | 'live';

export interface SocialSearchResponse<T = Post | ReelItem> {
  query: string;
  type: SocialSearchType;
  items: T[];
}

export interface FollowActionResponse {
  status: 'following' | 'requested';
  requestId?: string;
}

export interface FollowStatusResponse {
  isFollowing: boolean;
  isPrivate: boolean;
  hasPendingRequest: boolean;
  pendingRequestId: string | null;
  isFollowedByThem: boolean;
}

export interface FollowRequestUserSummary {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified: boolean;
  followerCount: number;
  isPrivate: boolean;
}

export interface IncomingFollowRequestItem {
  id: string;
  requester: FollowRequestUserSummary;
  createdAt: string;
}

export interface OutgoingFollowRequestItem {
  id: string;
  target: FollowRequestUserSummary;
  createdAt: string;
}

export interface DepthMetricCount {
  count: number;
  uniqueUsers: number;
}

export interface DepthReactionBreakdown extends DepthMetricCount {
  topEmojis: Array<{ emoji: string; count: number }>;
}

export interface TopCommenterEntry {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  commentCount: number;
}

export interface ContentEngagementDepthResponse {
  impressions: number;
  reach: number;
  engagements: {
    total: number;
    unique: number;
    breakdown: {
      like: DepthMetricCount;
      comment: DepthMetricCount;
      reply: DepthMetricCount;
      reaction: DepthReactionBreakdown;
      save: DepthMetricCount;
      share: DepthMetricCount;
      viewLong: DepthMetricCount;
    };
  };
  engagementRate: number;
  avgDepthPerUser: number;
  uniqueEngagedUsers: number;
  discussionScore: number;
  topCommenters: TopCommenterEntry[];
}

export type CompareAgainst = '7d_ago' | '30d_ago' | 'previous_post';

export interface ContentCurveResponse {
  contentType: AnalyticsContentType;
  contentId: string;
  totalViews?: number;
  curve?: Array<{ percent: number; viewers: number }>;
  avgWatchedPercent?: number;
  avgWatchSeconds?: number;
  completions?: number;
  completionRate?: number;
  tapsForward?: number;
  tapsBack?: number;
  exits?: number;
  timeline?: Array<{ hoursAfter: number; engagements: number }>;
}

export interface TrafficSourceStat {
  source: AnalyticsSource;
  impressions: number;
  engagements: number;
  engagementRate: number;
}

export interface ContentTrafficResponse {
  sources: TrafficSourceStat[];
  totalImpressions: number;
  topSource: AnalyticsSource | null;
}

export interface ComparisonMetricSnapshot {
  contentId: string;
  preview: string;
  createdAt: string;
  impressions: number;
  reach: number;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  engagements: number;
  engagementRate: number;
}

export interface CohortComparisonResponse {
  against: CompareAgainst;
  current: ComparisonMetricSnapshot;
  comparison: ComparisonMetricSnapshot | null;
  deltas: {
    impressions: number;
    engagements: number;
    engagementRate: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    views: number;
  } | null;
  verdict: 'better' | 'similar' | 'worse';
}

export interface HashtagPerformanceItem {
  tag: string;
  posts: number;
  impressions: number;
  reach: number;
  avgEngagementRate: number;
  avgLikes: number;
  avgComments: number;
  verdict: 'high' | 'medium' | 'low';
}

export interface ContentSpeedResponse {
  postedAt: string;
  firstEngagementAt: string | null;
  timeToFirstEngagement: number | null;
  firstEngagementType: string | null;
  speedRating: 'viral' | 'fast' | 'average' | 'slow' | 'no_engagement';
  halfEngagementsAt: string | null;
  halfLifeHours: number | null;
}

export interface ContentDecayBucket {
  ageHours: '0-6' | '6-12' | '12-24' | '24-48' | '48-168';
  engagements: number;
  rateVsPeak: number;
}

export interface ContentDecayResponse {
  buckets: ContentDecayBucket[];
  peakBucket: ContentDecayBucket['ageHours'];
  halfLifeHours: number;
}

export interface BestTimeHourEntry {
  hour: number;
  engagementRate: number;
  sampleSize: number;
  verdict: 'high' | 'medium' | 'low';
}

export interface BestTimeResponse {
  hours: BestTimeHourEntry[];
  top3Hours: number[];
  recommendation: string;
}

export interface AudienceActivityResponse {
  byHour: Array<{ hour: number; activeFollowers: number }>;
  byDayOfWeek: Array<{
    day: 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
    activeFollowers: number;
  }>;
  peakWindow: { startHour: number; endHour: number; totalActive: number };
}

export interface AudienceGrowthResponse {
  daily: Array<{ date: string; totalFollowers: number; gained: number; lost: number }>;
  weekly: Array<{ weekStart: string; totalFollowers: number; gained: number; lost: number }>;
  monthly: Array<{ monthStart: string; totalFollowers: number; gained: number; lost: number }>;
  churnRate: number;
  retentionRate: number;
}

export interface AudienceSourcesResponse {
  sources: Array<{ source: FollowSourceType; newFollowers: number }>;
  topSource: FollowSourceType | null;
  trend: Array<{ date: string; source: FollowSourceType; count: number }>;
}

export interface CrossContentCompareResponse {
  items: Array<{
    contentId: string;
    preview: string;
    metrics: Omit<ComparisonMetricSnapshot, 'contentId' | 'preview' | 'createdAt'>;
  }>;
  winner: {
    contentId: string;
    why: 'highest_engagement_rate' | 'most_reach' | 'most_saves';
  } | null;
}

export type RecommendationFeedReason = 'following' | 'similar_interest' | 'trending' | 'discovery';
export type RecommendedUserReason = 'followed_by_friends' | 'similar_interests' | 'popular';

export interface RecommendationScoreBreakdown {
  velocity: number;
  quality: number;
  affinity: number;
  recency: number;
  exploration: number;
}

export interface RecommendationFeedItem {
  contentType: 'post' | 'reel';
  content: Post & {
    caption?: string | null;
    videoUrl?: string;
    thumbnailUrl?: string | null;
    duration?: number;
    likedByMe?: boolean;
  };
  score: number;
  reason: RecommendationFeedReason;
  scoreBreakdown?: RecommendationScoreBreakdown;
  reasonLabel?: string | null;
}

export interface RecommendedFeedResponse {
  data: RecommendationFeedItem[];
  hasMore: boolean;
  cursor: string | null;
  isColdStart: boolean;
}

export interface RecommendedUserItem {
  userId: string;
  username: string;
  name: string | null;
  avatarUrl: string | null;
  verified?: boolean;
  followerCount: number;
  reason: RecommendedUserReason;
  mutualFollowers: number;
}

export type RecommendationFeedbackTargetType = 'content' | 'author' | 'topic';
export type RecommendationFeedbackReason =
  | 'not_interested'
  | 'show_fewer_like_this'
  | 'mute_author'
  | 'report';

export interface RecommendationFeedbackItem {
  targetType: RecommendationFeedbackTargetType;
  targetId: string;
  reason: RecommendationFeedbackReason;
  at: string;
  author?: {
    userId: string;
    username: string;
    name: string | null;
    avatarUrl: string | null;
  } | null;
}

export interface SimilarContentItem {
  contentType: 'post' | 'reel';
  content: Post & {
    caption?: string | null;
    videoUrl?: string;
    thumbnailUrl?: string | null;
  };
  similarity: number;
}

export interface RecommendationAdminConfig {
  feedBlend: {
    following: number;
    similarity: number;
    trending: number;
    discovery: number;
  };
  coldStartThreshold: number;
  cacheTtlSeconds: number;
  embeddingsProvider: 'openai' | 'xenova' | 'degraded';
  embeddingsModel: string;
  lastAffinityUpdateAt: string | null;
  lastSimilarityUpdateAt: string | null;
}

export interface RecommendationAdminStats {
  totalEmbeddings: number;
  embeddingsByProvider: { openai: number; xenova: number };
  totalInteractions: number;
  usersWithAffinity: number;
  usersWithSimilarity: number;
  avgAffinityComputeAgeHours: number;
  feedCacheHitRate: number;
}

export type ExperimentStatus = 'draft' | 'running' | 'stopped';

export interface ExperimentVariant {
  key: string;
  weight: number;
  config: Record<string, unknown>;
}

export interface RecommendationExperiment {
  key: string;
  name: string;
  description: string;
  variants: ExperimentVariant[];
  status: ExperimentStatus;
  startedAt: string | null;
  stoppedAt: string | null;
  createdAt: string;
}

export interface ExperimentVariantMetricsSummary {
  key: string;
  exposures: number;
  uniqueEngaged: number;
  engagementRate: number;
  breakdown: {
    like: number;
    comment: number;
    share: number;
    save: number;
    viewLong: number;
  };
  daily: Array<{
    date: string;
    exposures: number;
    engagementRate: number;
  }>;
}

export interface ExperimentMetricsResponse {
  experiment: RecommendationExperiment;
  variants: ExperimentVariantMetricsSummary[];
  winner: string | null;
  confidence: 'high' | 'medium' | 'low';
}

