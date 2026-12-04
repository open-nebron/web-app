import { socialApi } from './social-api';
import type { RecommendationFeedbackTargetType } from './types';

export async function undoFeedFeedback(params: {
  targetType: RecommendationFeedbackTargetType;
  targetId: string;
  onUndoSuccess?: () => void;
}): Promise<boolean> {
  try {
    await socialApi.deleteFeedFeedback(params.targetType, params.targetId);
    params.onUndoSuccess?.();
    return true;
  } catch {
    return false;
  }
}
