import { blobStore, hasVercelBlob } from '../server/blob-store.js';
import { createLeaderboardHandler } from '../server/leaderboard.js';

function leaderboard(request) {
  return createLeaderboardHandler(hasVercelBlob() ? blobStore : null)(request);
}

export { leaderboard as GET, leaderboard as POST };
