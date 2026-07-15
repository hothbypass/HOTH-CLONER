/**
 * Shared in-memory store for clone request previews awaiting user confirmation.
 * Used by both the /clone command and the panel modal flow.
 * Entries auto-expire after 5 minutes (set via setTimeout at insertion time).
 */

import type { CloneOptions, SnapshotSummary } from './queue';

export interface PendingPreview {
  id: string;
  userId: string;
  username: string;
  sourceId: string;
  targetId: string;
  options: CloneOptions;
  priority: boolean;
  snapshotSummary: SnapshotSummary;
  userToken: string;
}

export const pendingPreviews = new Map<string, PendingPreview>();

export function storePendingPreview(preview: PendingPreview): void {
  pendingPreviews.set(preview.id, preview);
  // Auto-expire after 5 minutes
  setTimeout(() => pendingPreviews.delete(preview.id), 5 * 60 * 1000);
}
