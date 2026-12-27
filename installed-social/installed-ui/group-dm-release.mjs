// Enable only for the approved messaging bundle after protected QA and policy review.
const messagingBundleReleased = true;
export {
  messagingBundleReleased as installedGroupDmReleased,
  messagingBundleReleased as installedDmMediaReleased,
  messagingBundleReleased as installedPeerAvatarReleased,
  messagingBundleReleased as installedSharedWallpaperReleased,
};

// Independent private voice capability. Do not enable before paired provider acceptance.
export const installedVoiceReleased=false;
// Paired authenticated group-media acceptance must pass before activation.
export const installedGroupMediaReleased=false;
