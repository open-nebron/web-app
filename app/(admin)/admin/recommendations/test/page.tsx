'use client';

import * as React from 'react';
import { recommendationAdminApi } from '@/lib/social-api';
import { useProfile } from '@/hooks/use-profile';
import type { RecommendedFeedResponse } from '@/lib/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { toast } from '@/components/ui/use-toast';
import { FlaskConical, Loader2, Search } from 'lucide-react';

export default function AdminRecommendationTestPage() {
  const { data: myProfile } = useProfile();
  const [userId, setUserId] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<RecommendedFeedResponse | null>(null);

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId.trim()) return;
    setLoading(true);
    try {
      const data = await recommendationAdminApi.previewFeed(userId.trim(), 20);
      setResult(data);
    } catch (err: any) {
      toast({
        variant: 'destructive',
        title: 'Preview request failed',
        description: err?.message || 'Unable to compute preview feed',
      });
    } finally {
      setLoading(false);
    }
  };

  const poolCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of result?.data ?? []) {
      counts[item.reason] = (counts[item.reason] ?? 0) + 1;
    }
    return counts;
  }, [result]);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6" data-testid="admin-rec-test-page">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <FlaskConical className="w-5 h-5 text-primary" />
          Recommendation Feed Inspector
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Inspect candidate pools, scores, and raw payload returned for any target userId.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Query Feed for User</CardTitle>
          <CardDescription>
            Enter a userId to inspect why items appear in their personalized feed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleFetch} className="flex flex-wrap gap-2">
            <Input
              placeholder="Enter userId..."
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="max-w-md"
            />
            {myProfile?.userId && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setUserId(myProfile.userId)}
              >
                Use my userId
              </Button>
            )}
            <Button type="submit" disabled={!userId.trim() || loading} className="gap-1.5">
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              Get feed for user
            </Button>
          </form>
        </CardContent>
      </Card>

      {result && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={result.isColdStart ? 'secondary' : 'default'}>
              {result.isColdStart ? 'Cold Start Mode' : 'Personalized Blend'}
            </Badge>
            <Badge variant="outline">Items: {result.data.length}</Badge>
            {Object.entries(poolCounts).map(([reason, count]) => (
              <Badge key={reason} variant="outline">
                {reason}: {count}
              </Badge>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Ranked Candidates &amp; Scores</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              {result.data.length === 0 ? (
                <p className="text-xs text-muted-foreground">No items returned for this user.</p>
              ) : (
                result.data.map((item) => (
                  <div
                    key={`${item.contentType}-${item.content.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg border p-2.5 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-medium truncate">
                        [{item.contentType}] {item.content.id} — @{item.content.author?.username || 'unknown'}
                      </div>
                      <p className="text-muted-foreground truncate">
                        {item.content.body || item.content.caption || '(no text)'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant="secondary">{item.reason}</Badge>
                      <span className="font-mono text-[11px]">
                        score: {item.score.toFixed(3)}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Raw Response JSON</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="max-h-96 overflow-auto rounded-lg bg-muted p-3 text-xs">
                {JSON.stringify(result, null, 2)}
              </pre>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
