/* Keep artwork between app-shell releases. */
var V='ec5.0.release-259d192b-6b5860fdb4499254-spacing-backroute-credit-outline-home-pips-badges-forge-a6ccd564-typefit-wishlist1';
var ART='ec5-tile-art-v1';
// Match the classic script manifest and stylesheet in index.html.
const SHELL=[
  'synergy-intelligence.mjs?v=6',
  'evercraft-engine.js?v=score-calibration3-role-evidence1-upgrade-forecast1-commander-policy2',
  'commander-policy/v1/commander-deck-policy-v1.mjs',
  'commander-policy/v1/commander-publication-binding-v1.mjs',
  'commander-policy/v1/commander-publication-source-v1.mjs',
  'commander-policy/v1/format-consumer-v1.mjs',
  'commander-policy/v1/format-monitoring-v1.mjs',
  'commander-policy/v1/format-policy-view-v1.mjs',
  'commander-policy/v1/format-registry-v1.mjs',
  'commander-policy/v1/hosted-commander-adapter-v1.mjs',
  'commander-policy/v1/pages-commander-reader-v1.mjs',
  'commander-policy/v1/pages-commander-roster-v1.mjs',
  'commander-policy/v1/pages-commander-runtime-v1.mjs',
  'commander-intelligence/v1.mjs',
  'commander-intelligence/strategy-evidence.mjs',
  'commander-intelligence/discovery-facets.mjs',
  'commander-intelligence/community-discovery.mjs',
  'commander-intelligence/community-route.mjs',
  'commander-intelligence/community-view.mjs',
  'commander-intelligence/community-installed-host.mjs',
  'installed-social/community-discussion-outlet.mjs',
  'installed-social/community-decks-ui.mjs',
  'installed-social/community-decks-state.mjs',
  'installed-social/community-decks.css?v=community-discussion1-silver-white1',
  'commander-policy/v1/policy-catalog-supplement-v1.mjs',
  'commander-policy/v1/rules-publication-status-v1.mjs',
  'data/commander-artwork-rights.json?v=commander-art-v1-054af8bcf911e318d346345c',
  'data/commander-artwork.json?v=commander-art-v1-9e06881b45a5f00a5b24e974',
  'score-lab/analyzer-beta.mjs?v=plan-beta-1',
  './',
  'index.html',
  'privacy.html',
  'status-sampler-v1.css',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1-community-discovery1',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1-community-discovery1-profile-community1',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1-community-discovery1-profile-community1-collections-activation1',
  'installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1-community-discovery1-profile-community1-collections-activation1-grimoire-access1',
  'installed-social/auth/settings.mjs?v=account-settings-session1-profile-polish1-semantic-states1-success-notice1-syncsettings1',
  'installed-social/auth/app-account.mjs?v=phone-signin1-profile-polish1',
  'installed-social/pages-client.mjs?v=account-entry1',
  'installed-social/pages-client.mjs?v=social-session-recovery1',
  'installed-social/pages-client.mjs?v=social-session-recovery1-shared-session1',
  'installed-social/pages-client.mjs?v=social-session-recovery1-shared-session1-reject2',
  'installed-social/pages-client.mjs?v=social-session-recovery1-datamode1',
  'installed-social/pages-client.mjs?v=social-session-recovery1-datamode1-shared-session1',
  'installed-social/pages-client.mjs?v=social-session-recovery1-datamode1-shared-session1-reject2',
  'installed-social/pages-client.mjs?v=social-session-recovery1-datamode1-shared-session1-reject2-community-discovery1',
  'installed-social/community-decks-client.mjs',
  'deck-visibility/visibility-ui.mjs',
  'account-sync/account-value-sync.mjs',
  'account-sync/profile-sync.mjs',
  'account-sync/profile-media.mjs',
  'account-sync/feature-runtime.mjs',
  'account-sync/device-state.mjs',
  'account-sync/account-library.mjs',
  'account-sync/canonical-codec.mjs',
  'account-sync/guest-adoption.mjs',
  'account-sync/guest-consent-ui.mjs',
  'account-sync/guest-device-source.mjs',
  'account-sync/installed-backup.mjs',
  'account-sync/installed-shell-bootstrap.mjs',
  'account-sync/release-admission.mjs',
  'account-sync/release-admission.mjs?v=device-continuity1',
  'account-sync/release-admission.mjs?v=retained-device-sync1',
  'account-sync/release-admission.mjs?v=retained-device-sync1-grimoire1',
  'account-sync/inventory-reader.mjs',
  'collections/binder-preview.css',
  'collections/binder-preview.mjs',
  'collections/wishlist-account.mjs',
  'collections/wishlist-view-session.mjs',
  'collections/wishlist-viewer.mjs',
  'collections/grimoire-wishlist.mjs',
  'collections/collection-account-bridge.mjs',
  'collections/collection-deck-coverage.mjs',
  'collections/collection-deck-ownership-preview.mjs',
  'collections/collection-installed-surface.mjs',
  'collections/collection-photo-bands.mjs',
  'collections/collection-store.mjs',
  'account-sync/lifecycle.mjs',
  'account-sync/native-catalog.mjs',
  'account-sync/outbox.mjs',
  'account-sync/preference-contract.mjs',
  'account-sync/preference-panel.mjs',
  'account-sync/preference-sync.mjs',
  'account-sync/profile-contract.mjs',
  'account-sync/profile-panel.mjs',
  'account-sync/shell-library.mjs',
  'account-sync/shell-mount.mjs',
  'account-sync/verified-reader.mjs',
  'account-sync/verified-transport.mjs',
  'installed-social/device-renewal.mjs',
  'installed-social/device-renewal.mjs?v=shared-session1',
  'installed-social/feedback-form.mjs?v=installed-feedback3-support-polish1-verified-success1',
  'installed-social/installed-ui/friends.css?v=profile-layout1-composer-focus1-inbox-polish1-request-tabs1-add-friend1-qr-motion1-request-rows1-density1-social-return1-search-fields1-directory-search-skin1-original-search1-silver-white1',
  'installed-social/installed-ui/friends.mjs?v=profile-confirm2-inbox-polish1-request-tabs1-add-friend1-qr-motion1-request-rows1-verified-handle1-home-launch1-social-return1-drawer-back1',
  'installed-social/installed-ui/dm-wallpaper.mjs?v=dm-wallpaper1',
  'installed-social/installed-ui/profile-account.mjs?v=profile-confirm2',
  'installed-social/installed-ui/profile-account.mjs?v=profile-confirm2-request-tabs1',
  'installed-social/installed-ui/username-setup.mjs?v=username-lowercase1-synconboarding1',
  'installed-social/installed-ui/installed-transport.mjs',
  'installed-social/installed-ui/friend-invite.mjs',
  'installed-social/installed-ui/message-interaction.mjs',
  'installed-social/social-actions.mjs',
  'combo-snapshot.js?v=3',
  'rules-interactions.js?v=16',
  'vendor/lz-string-1.5.0.min.js?v=1',
  'commander-framing.js?v=10',
  'data/commander-artwork-entry.js?v=c8a986462c26e84515ecc300a2ea1363d983a5b034844f328e1775fbbfc1b1ed',
  'app.js?v=5.0.release-929def1e373a731933ba135fbc7609caca54c7d777e05ad811fa1e20669fe526-diagnostics1-integrated1',
  'data5.js?v=5.0.mobilepolish18i-headers62-synergy-art-sid1',
  'owner5.js?v=5.0.mobilepolish18i-headers62-synergy-art',
  'styles.css?v=release-a6ccd5643df7253e9537',
  'installed-dock-viewport.css?v=4',
  'deck-stat-chips.css',
  'fonts/inter.css',
  'fonts/InterVariable-latin.woff2',
  'fonts/InterVariable-Italic-latin.woff2',
  'fonts/InterVariable.woff2',
  'fonts/InterVariable-Italic.woff2',
  'brand/evercraft-logo-ivory.svg',
  'brand/evercraft-icon-small-ivory.svg',
  'brand/evercraft-icon-small-red.svg',
  'brand/evercraft-wordmark-ivory.svg',
  'img/decks-cloud-canyon.webp',
  'img/decks-cloud-canyon-tall.webp',
  'img/home-citadel.webp',
  'img/primary-3x2/mountain-kingdom-888.webp',
  'img/primary-3x2/mountain-kingdom-1290.webp',
  'img/primary-3x2/cosmic-vortex-painted-888.webp',
  'img/primary-3x2/cosmic-vortex-painted-1290.webp',
  'img/primary-3x2/uncharted-seas-888.webp',
  'img/primary-3x2/uncharted-seas-1290.webp',
  'img/primary-3x2/moonlit-citadel-888.webp',
  'img/primary-3x2/moonlit-citadel-1290.webp',
  'img/explore/champagne-grimoire-v1.svg',
  'img/explore/champagne-new-releases-v1.svg',
  'img/explore/champagne-commander-discovery-v1.svg',
  'img/explore/champagne-inbox-v1.svg',
  'img/explore/silver-tools-v1.svg',
  'img/primary-3x2/forgotten-realm-888.webp',
  'img/primary-3x2/forgotten-realm-1290.webp',
  'img/primary-3x2/golden-athenaeum-888.webp',
  'img/primary-3x2/golden-athenaeum-1290.webp',
  'img/primary-3x2/dwarven-citadel-888.webp',
  'img/primary-3x2/dwarven-citadel-1290.webp',
  'img/deck-library.webp',
  'img/cards-masthead.webp',
  'img/magic-eclipse.webp',
  'feed5.json?v=zeta-sale-details1',
  'printing-art.json?v=1',
  'upgrade-thumbnails.js?v=1',
  'icon-192.png',
  'monitor/client-errors.js?v=1',
  'apple-touch-icon.png',
  'installed-social/pages-client-messaging.mjs',
  'installed-social/installed-ui/group-dm-release.mjs?v=messaging2',
  'installed-social/installed-ui/friends-messaging.mjs?v=messaging8',
  'installed-social/pages-client-avatar.mjs',
  'installed-social/pages-client-avatar.mjs?v=presence-checked1',
  'installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1',
  'installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2',
  'installed-social/installed-ui/presence-lifecycle.mjs?v=presence-checked1',
  'installed-social/installed-ui/presence-checked-observer.mjs?v=presence-checked1',
  'installed-social/installed-ui/presence-controls.mjs?v=presence-checked1-status-polish1-header-presence1',
  'installed-social/installed-ui/friends-avatar.mjs?v=avatar1',
  'installed-social/installed-ui/dm-shared-wallpaper.css',
  'installed-social/installed-ui/dm-shared-wallpaper.mjs',
  'installed-social/installed-ui/dm-wallpaper-messaging.mjs',
  'installed-social/installed-ui/message-interaction-messaging.mjs',
  'installed-social/installed-ui/dm-media-picker.mjs',
  'installed-social/installed-ui/realtime-feed.mjs',
  'installed-social/installed-ui/dm-media-transport.mjs',
  'installed-social/installed-ui/conversation-avatar.mjs',
  'installed-social/installed-ui/avatar-view.mjs',
  'installed-social/installed-ui/list-avatars.mjs',
  'installed-social/installed-ui/peer-avatar-share.mjs',
  'installed-social/installed-ui/peer-avatar-share.mjs?v=photo-editor2',
  'installed-social/installed-ui/profile-account-avatar.mjs',
  'installed-social/installed-ui/profile-account-avatar.mjs?v=profile-polish1-save-draft1-photo-editor2-privacy-rows1-syncwriter1-synconboarding1',
  'installed-social/installed-ui/peer-avatar-share.css',
  'installed-social/installed-ui/catalog-client.mjs',
  'installed-social/installed-ui/group-dm-pane.mjs?v=groups6',
  'installed-social/installed-ui/group-dm-transport.mjs?v=groups6',
  'installed-social/installed-ui/chat.css',
  'installed-social/installed-ui/chat-tools.mjs',
  'installed-social/installed-ui/friends-chat.mjs?v=chat1',
  'installed-social/installed-ui/group-chat.mjs',
  'installed-social/installed-ui/hold.css',
  'installed-social/installed-ui/hold-tools.mjs',
  'installed-social/installed-ui/friends-hold.mjs?v=hold1',
  'installed-social/installed-ui/emoji.css',
  'installed-social/installed-ui/motion.css',
  'installed-social/installed-ui/emoji-data.mjs',
  'installed-social/installed-ui/emoji.mjs',
  'installed-social/installed-ui/reaction-release.mjs',
  'installed-social/installed-ui/emoji-tools.mjs',
  'installed-social/installed-ui/friends-emoji.mjs?v=emoji1',
  'installed-social/installed-ui/group-emoji.mjs',
  'installed-social/installed-ui/conversation.css',
  'installed-social/installed-ui/conversation.css?v=player-result1-profile1-silver-white1',
  'installed-social/installed-ui/reply-preview.mjs',
  'installed-social/installed-ui/action-shade.mjs',
  'installed-social/installed-ui/viewer-motion.mjs',
  'installed-social/installed-ui/conversation-tools.mjs',
  'installed-social/installed-ui/friends-conversation.mjs?v=conversation1-profile-polish1-save-draft1-photo-editor2-context-save1-privacy-rows1-presence-checked1-status-enabled1-status-polish1-header-presence1-social-live-lookup1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-premium1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-premium2',
  'installed-social/installed-ui/hub.css?v=hub1-current-presence1-inbox-live1-block-privacy1',
  'installed-social/installed-ui/chat-local.mjs',
  'installed-social/installed-ui/inbox-refresh.mjs',
  'installed-social/installed-ui/conversation-info.mjs',
  'installed-social/installed-ui/group-hub.mjs',
  'installed-social/installed-ui/group-hub.mjs?v=group-premium1',
  'installed-social/installed-ui/group-hub.mjs?v=group-premium2',
  'installed-social/installed-ui/group-premium.css?v=1-silver-white1',
  'installed-social/installed-ui/group-premium.css?v=2-silver-white1',
  'installed-social/installed-ui/hub-tools.mjs',
  'installed-social/installed-ui/pins-release.mjs',
  'installed-social/installed-ui/group-conversation.mjs?v=presence-checked1',
  'installed-social/installed-ui/emoji-conversation.mjs',
  'installed-social/installed-ui/search-clear.mjs',
  'installed-social/installed-ui/search-clear.css',
  'installed-social/installed-ui/touch.css?v=search-fields1-original-search1',
  'installed-social/installed-ui/emoji-touch.mjs',
  'installed-social/installed-ui/touch-tools.mjs',
  'installed-social/installed-ui/group-touch.mjs',
  'installed-social/installed-ui/friends-touch.mjs?v=touch1',
  'installed-social/installed-ui/friends-notifications.mjs?v=notifications1-search-fields1',
  'installed-social/installed-ui/motion-tools.mjs',
  'installed-social/installed-ui/friends-motion.mjs?v=motion1',
  'installed-social/installed-ui/group-motion.mjs',
  'installed-social/installed-ui/group-hold.mjs',
  'installed-social/installed-ui/group-dm-pane.css?v=groups6-silver-white1',
  'installed-social/installed-ui/group-dm-release.mjs?v=messaging2-media1',
  'installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2-group-media1',
  'installed-social/installed-ui/group-dm-transport.mjs?v=groups6-media1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media1',
  'installed-social/installed-ui/group-hub.mjs?v=group-media1',
  'installed-social/installed-ui/group-premium.css?v=3-silver-white1',
  'installed-social/installed-ui/group-media-composer.mjs',
  'installed-social/installed-ui/group-media-preview.mjs',
  'installed-social/installed-ui/group-media-transport.mjs',
  'installed-social/installed-ui/group-dm-release.mjs?v=messaging2-voice1',
  'installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2-voice1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-voice1',
  'installed-social/installed-ui/group-hub.mjs?v=voice1',
  'installed-social/installed-ui/voice-canonical.mjs',
  'installed-social/installed-ui/voice-note.mjs',
  'installed-social/installed-ui/voice-thread.mjs',
  'installed-social/installed-ui/voice-transport.mjs',
  'installed-social/installed-ui/voice-conversation.mjs',
  'installed-social/installed-ui/voice-conversation.css?v=2-silver-white1',
  'installed-social/installed-ui/group-dm-release.mjs?v=messaging2-media-voice1',
  'installed-social/installed-ui/group-dm-release.mjs?v=messaging2-media-voice1-enabled1',
  'installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2-group-media-voice1',
  'installed-social/installed-ui/group-hub.mjs?v=group-media-voice1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media-voice1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media-voice1-enabled1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media-voice1-enabled1-player-profile1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media-voice1-enabled1-player-profile1-public-decks7',
  'installed-social/installed-ui/profile-community-host.mjs',
  'installed-social/installed-ui/profile-community-destination-client.mjs',
  'installed-social/installed-ui/profile-community-navigation.mjs',
  'installed-social/installed-ui/profile-public-artwork.mjs',
  'installed-social/installed-ui/profile-public-decks.mjs',
  'installed-social/installed-ui/profile-public-decks.css',
  'installed-social/installed-ui/group-dm-release.mjs?v=messaging2-media1-enabled1',
  'installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media1-enabled1'
];
// Generated by scripts/update-shell-integrity.cjs.
const SHELL_INTEGRITY = {
  "./": "sha256-/8MXkMHMWBC+txg56cWMkPwT9raTCU8I1uVvADGiIvA=",
  "index.html": "sha256-/8MXkMHMWBC+txg56cWMkPwT9raTCU8I1uVvADGiIvA=",
  "synergy-intelligence.mjs?v=6": "sha256-F/TYwDSyQeBL9m3u0lS9xpO95EitGTPuTJhIJZvO/JE=",
  "evercraft-engine.js?v=score-calibration3-role-evidence1-upgrade-forecast1-commander-policy2": "sha256-bH/qBU+TmghA5eKjyV17hTNvBRkcSFYExujSBeEF024=",
  "commander-policy/v1/commander-deck-policy-v1.mjs": "sha256-tQxMWt1UrAFfkYY4KabWzL6lueaaVuX9fTX9e01rayg=",
  "commander-policy/v1/commander-publication-binding-v1.mjs": "sha256-Gs2w7/PHqpjynaE8rXs20Lsz5aAp2+OwPWC4UQuMt8s=",
  "commander-policy/v1/commander-publication-source-v1.mjs": "sha256-Rz/Qw4uouVGOciFUVOAyEbj0exaOn8gMwNIko73wJdw=",
  "commander-policy/v1/format-consumer-v1.mjs": "sha256-SlA6WDQaF9BPTlFVGa4bQffXRwXQbLFhnh8Ucu2+uSI=",
  "commander-policy/v1/format-monitoring-v1.mjs": "sha256-RgtRZuBIpWIk/JRtQ91YIBFrqa5XyxO3+BmTlBmz3Q4=",
  "commander-policy/v1/format-policy-view-v1.mjs": "sha256-zIkl0lOh6YZIvCYSGIza/o3QYiUBy7c4I6oK4C8ouWA=",
  "commander-policy/v1/format-registry-v1.mjs": "sha256-hXHB8kurXDTNR2sTujuf7IVPVrSF/IriPBb3QI17U00=",
  "commander-policy/v1/hosted-commander-adapter-v1.mjs": "sha256-k4MFYWCNbS6FGQhk3p2+AMe4i1n6OpcNeaO+uThBYD8=",
  "commander-policy/v1/pages-commander-reader-v1.mjs": "sha256-U488XBvWR4jgtT9OeJlDCtfkr/L7sS8JAjJSVv69W5A=",
  "commander-policy/v1/pages-commander-roster-v1.mjs": "sha256-B+2tq0lQoCYVBlv8b5I7CGKPo09QSYZP2lAEbVqThgg=",
  "commander-policy/v1/pages-commander-runtime-v1.mjs": "sha256-E5O7sROdHl5BN8zGjYF/cxEtFLY4A5HGOlZG+xA7O4E=",
  "commander-intelligence/v1.mjs": "sha256-AEScXoGe/bsx53HFctR1QzTZCR13o5QGKIUtl2aZov8=",
  "commander-intelligence/strategy-evidence.mjs": "sha256-TQjYMC/iUWexM4IpnIkqNiPvQoO42QARuszD5lhJcus=",
  "commander-intelligence/discovery-facets.mjs": "sha256-1OvY4oACTCoSoeuQdXWDQCOQTXwQgwA/yHxiRBK7mBA=",
  "commander-intelligence/community-discovery.mjs": "sha256-7reyb1iSuDNk8oVgxJeaZxX8xHQ09fjqaEtZsNWjk+k=",
  "commander-intelligence/community-route.mjs": "sha256-EMh1bbHO7eMZXctuFF0su4hPjidOkKcLDU3jn/AcyaQ=",
  "commander-intelligence/community-view.mjs": "sha256-K1u5E0gXYq0Q1OONL+xbuXKdjLqOkK4ur4ki3jUPivQ=",
  "commander-intelligence/community-installed-host.mjs": "sha256-kXYNULGwVzfLW8lZI7DRod7rVXGQHN01ajh52i4Uf9Q=",
  "installed-social/community-discussion-outlet.mjs": "sha256-p9ZR/EIjpPTYYc+V6GgL60lCTX/S3obThosATIAm0DY=",
  "installed-social/community-decks-ui.mjs": "sha256-utsp1XWWFv+c9zc17cruf91MdwrZxJ1d62ZPxoZu/N4=",
  "installed-social/community-decks-state.mjs": "sha256-2q+YE0fVawXw2QdbygG5ueIkVBo8dAqAqkfGvW3xY7c=",
  "installed-social/community-decks.css?v=community-discussion1-silver-white1": "sha256-0AoI6QkLfT3aAPnXTE2JdvtrjvopDZIvoHVUR0DqN8k=",
  "commander-policy/v1/policy-catalog-supplement-v1.mjs": "sha256-BVOZnSaF7Px6sKQIta/2z9FTrOUqgn0/8K0LRHuT9ic=",
  "commander-policy/v1/rules-publication-status-v1.mjs": "sha256-Tum5ol06zgM90ozmarafW9Gt3l1ExH/iVEqfTU7gAug=",
  "data/commander-artwork-rights.json?v=commander-art-v1-054af8bcf911e318d346345c": "sha256-BUr4vPkR4xjTRjRce034BmsTV2xIZrnUV7dZ3yT5m7g=",
  "data/commander-artwork.json?v=commander-art-v1-9e06881b45a5f00a5b24e974": "sha256-ngaIG0Wl8ApbJOl0JG8fc4DubwiO5lBKDIgb6lfyjoA=",
  "score-lab/analyzer-beta.mjs?v=plan-beta-1": "sha256-N+9qQhZTuwMSU5RT7unJ6Cr33XFl+xLTr50MnjBt0Qk=",
  "privacy.html": "sha256-PGqsS+PHp8JwTArxLapPyGIOZ82koWivIwvnU8oAesE=",
  "status-sampler-v1.css": "sha256-3FHUjRDwRVhU4MMuQp8eqlKzBu93aAKzVubU+He7aQw=",
  "installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1": "sha256-doRPmy5bmEysQ/FfroIvP1s+Hnxu12HizKR4P5XbNB4=",
  "installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1": "sha256-doRPmy5bmEysQ/FfroIvP1s+Hnxu12HizKR4P5XbNB4=",
  "installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2": "sha256-doRPmy5bmEysQ/FfroIvP1s+Hnxu12HizKR4P5XbNB4=",
  "installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1": "sha256-doRPmy5bmEysQ/FfroIvP1s+Hnxu12HizKR4P5XbNB4=",
  "installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1-community-discovery1": "sha256-doRPmy5bmEysQ/FfroIvP1s+Hnxu12HizKR4P5XbNB4=",
  "installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1-community-discovery1-profile-community1": "sha256-doRPmy5bmEysQ/FfroIvP1s+Hnxu12HizKR4P5XbNB4=",
  "installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1-community-discovery1-profile-community1-collections-activation1": "sha256-doRPmy5bmEysQ/FfroIvP1s+Hnxu12HizKR4P5XbNB4=",
  "installed-social/auth/bootstrap.mjs?v=phone-signin2-profile-polish1-semantic-states1-success-notice1-feedback-success1-syncwriter1-synconboarding1-collections1-datamode1-device-continuity1-shared-session1-reject2-retainedsync1-community-discovery1-profile-community1-collections-activation1-grimoire-access1": "sha256-doRPmy5bmEysQ/FfroIvP1s+Hnxu12HizKR4P5XbNB4=",
  "installed-social/auth/settings.mjs?v=account-settings-session1-profile-polish1-semantic-states1-success-notice1-syncsettings1": "sha256-SUg3CdDObNoTjvpcRy+fIC4ZI4keOsLBDum4DegRuJE=",
  "installed-social/auth/app-account.mjs?v=phone-signin1-profile-polish1": "sha256-Uz7rioNF9XOWRkndHqa0l3IivV7gbaI9h4Ya0VssCMs=",
  "installed-social/pages-client.mjs?v=account-entry1": "sha256-QIFq3u1LHGtm0nz9OEFpORh0gzL4MH0fAmFjYC+CI1A=",
  "installed-social/pages-client.mjs?v=social-session-recovery1": "sha256-QIFq3u1LHGtm0nz9OEFpORh0gzL4MH0fAmFjYC+CI1A=",
  "installed-social/pages-client.mjs?v=social-session-recovery1-shared-session1": "sha256-QIFq3u1LHGtm0nz9OEFpORh0gzL4MH0fAmFjYC+CI1A=",
  "installed-social/pages-client.mjs?v=social-session-recovery1-shared-session1-reject2": "sha256-QIFq3u1LHGtm0nz9OEFpORh0gzL4MH0fAmFjYC+CI1A=",
  "installed-social/pages-client.mjs?v=social-session-recovery1-datamode1": "sha256-QIFq3u1LHGtm0nz9OEFpORh0gzL4MH0fAmFjYC+CI1A=",
  "installed-social/pages-client.mjs?v=social-session-recovery1-datamode1-shared-session1": "sha256-QIFq3u1LHGtm0nz9OEFpORh0gzL4MH0fAmFjYC+CI1A=",
  "installed-social/pages-client.mjs?v=social-session-recovery1-datamode1-shared-session1-reject2": "sha256-QIFq3u1LHGtm0nz9OEFpORh0gzL4MH0fAmFjYC+CI1A=",
  "installed-social/pages-client.mjs?v=social-session-recovery1-datamode1-shared-session1-reject2-community-discovery1": "sha256-QIFq3u1LHGtm0nz9OEFpORh0gzL4MH0fAmFjYC+CI1A=",
  "installed-social/community-decks-client.mjs": "sha256-myOUBhJxCeByn64mK4HUZDKRexy7GqRDrJapVc7gh0s=",
  "deck-visibility/visibility-ui.mjs": "sha256-v7wak7Wz8lI/3ZVIojSr/yhRnQqdLodsNEQqSDHUD8A=",
  "account-sync/account-value-sync.mjs": "sha256-4TYsui/wv2dDE3xKt9s1SCA64wTJwNCvzgqEIkBYcOU=",
  "account-sync/profile-sync.mjs": "sha256-qVZvzRrAjjATsCi6Xe4f2M9qncm3iuAKXKmZcIvYE9k=",
  "account-sync/profile-media.mjs": "sha256-C2Q53DQQSYBoGrJgClYyz1cAqiHSerMcuItHnydHeCY=",
  "account-sync/feature-runtime.mjs": "sha256-h9T1rEY6f+j8j2voQdP3QsQ12lLPIvx7kkUv7afHaWk=",
  "account-sync/device-state.mjs": "sha256-bK0z9nSpiBLC0OLMW4hYraTOw30oL+eqOzrWHsA6yac=",
  "account-sync/account-library.mjs": "sha256-9T3h1ogfoCmsLXWAztJSsHlT95LKQxn4CtLYq8ZWTgE=",
  "account-sync/canonical-codec.mjs": "sha256-TuoBV6lje83s3iXt2jrnmgCqEhpeKR3Asx+uDNjOIAA=",
  "account-sync/guest-adoption.mjs": "sha256-mDbLRaIgZ1sqn4HITMa2oFhtu72qY9VNHwyb4RpMeM4=",
  "account-sync/guest-consent-ui.mjs": "sha256-iqevNI7T/huzMP0iA8JQxGnTrpOOQwosEdF9qRFj4Rs=",
  "account-sync/guest-device-source.mjs": "sha256-MAw/AJ5acL7PSUGHgWd/M75CEagG8gObjFPH3sWfEmM=",
  "account-sync/installed-backup.mjs": "sha256-LiU5JDFFWK7N4P6iDhTvBsm5/zXxRBFbqMNFKUUqoFQ=",
  "account-sync/installed-shell-bootstrap.mjs": "sha256-46+2PIdCjZUqnhlkHcUt7QdDAHiLf0jBTJ7NvQNgsTk=",
  "account-sync/release-admission.mjs": "sha256-UEA6fgKEN3vNMX3SYDYjUUlGiDU3pvjEhKSh08hNxbA=",
  "account-sync/release-admission.mjs?v=device-continuity1": "sha256-UEA6fgKEN3vNMX3SYDYjUUlGiDU3pvjEhKSh08hNxbA=",
  "account-sync/release-admission.mjs?v=retained-device-sync1": "sha256-UEA6fgKEN3vNMX3SYDYjUUlGiDU3pvjEhKSh08hNxbA=",
  "account-sync/release-admission.mjs?v=retained-device-sync1-grimoire1": "sha256-UEA6fgKEN3vNMX3SYDYjUUlGiDU3pvjEhKSh08hNxbA=",
  "account-sync/inventory-reader.mjs": "sha256-W7mW9V+17ZDbtQ9w9gD2uFixY2kjZMWiBFbKIb2unyM=",
  "collections/binder-preview.css": "sha256-YG0Pmswmtg85IvwxsymwT9Ggn4io90ZcVKSp2wyhoz0=",
  "collections/binder-preview.mjs": "sha256-/jANF5DdKwCArXgcvDt5pUTPUwQ8+qEiVPSwvj4l1zw=",
  "collections/wishlist-account.mjs": "sha256-r827raXQdlk/UcHCK+ADxflJMbZbUGBDiuaMS7mrhBQ=",
  "collections/wishlist-view-session.mjs": "sha256-hjRm3Mh6WYvR/7reHKs2Q/e+IWAe5kdsWm1zqDXCQvg=",
  "collections/wishlist-viewer.mjs": "sha256-uSRJp/D/Lhnqza9JXUkwXXjJDT7v1DhlWAatSoj0Nz4=",
  "collections/grimoire-wishlist.mjs": "sha256-evFs+C1K+FZ40D1dWlO/F+wIgoVASzN701QPzQmrBaY=",
  "collections/collection-account-bridge.mjs": "sha256-7KAtZ7UOt0mQuBCSML0bzbEgHcJ09KsbTOxeZkNAxv0=",
  "collections/collection-deck-coverage.mjs": "sha256-N7Cv9HRUa7vT6MdrmrcZPK38KGkgf/pAX5p4MSuvdH8=",
  "collections/collection-deck-ownership-preview.mjs": "sha256-xo4EZ/FMarjxOQZ+VWJ0gCLrilULjoPnv7NIYv+V6JE=",
  "collections/collection-installed-surface.mjs": "sha256-128ms8LX8gtjr8eyR+p8L1M3dNO08i3OH2cGDEpT3DQ=",
  "collections/collection-photo-bands.mjs": "sha256-uZOkjcp9Dosoizan2HPb69YfPZERg4jaD5K68PziLDI=",
  "collections/collection-store.mjs": "sha256-KRRMYRsOYENsd70z+PLp+G0JJRwe47Pg9OgxLUdttWs=",
  "account-sync/lifecycle.mjs": "sha256-p3dlOq8p1fJ0q4ss2+2JCgqKHxvgxFNZ+1wHdEeKvyM=",
  "account-sync/native-catalog.mjs": "sha256-dDRPhQ5uU7f3lrdZF/JkUR3pg7It46GlSjI5pHlRjuQ=",
  "account-sync/outbox.mjs": "sha256-R9EqG0NEtPiDQA4XXgkqW3XKpQnvwMs4GLkZw8KbT0I=",
  "account-sync/preference-contract.mjs": "sha256-QO8H2BEHgZDy3PyYWilrWBJ0OcOHoMF6uKeRD83FpHQ=",
  "account-sync/preference-panel.mjs": "sha256-wvP0goyUCy6rpz0SyTNmTmMmx6LCz5ZQu2es+QYHMIo=",
  "account-sync/preference-sync.mjs": "sha256-EP2IM3VgqcBx6cf43pIuSCRAVie5TSiy0ey73cDg5Oo=",
  "account-sync/profile-contract.mjs": "sha256-Xv1vI9v1h04IHI8NfeiptJoV1JYgjZBG0jnzVaKckbs=",
  "account-sync/profile-panel.mjs": "sha256-MyKFTouoTPtniRL33/+/K8r4MJPP+bqm125YcZoOXw0=",
  "account-sync/shell-library.mjs": "sha256-SiyNjvB5IiVWWUMLuZ7MVUH8p2CXwRs2ga/uULPcESg=",
  "account-sync/shell-mount.mjs": "sha256-93TqRFzG/ka98jaAjqvfzEZaDeXahe3DXztIkHpuooI=",
  "account-sync/verified-reader.mjs": "sha256-UfMnAnyVst4/TismlUkdP70dLW3lcVAWE7Xw1pLZQQY=",
  "account-sync/verified-transport.mjs": "sha256-RDaUXBGMoUXLLpF70dIVsJO1xrcRvEq6GwYRqEX2pIg=",
  "installed-social/device-renewal.mjs": "sha256-OFavtk8LYQaA/9/pzMZwuIrGV0rzvq5EhXuB37OR7vc=",
  "installed-social/device-renewal.mjs?v=shared-session1": "sha256-OFavtk8LYQaA/9/pzMZwuIrGV0rzvq5EhXuB37OR7vc=",
  "installed-social/feedback-form.mjs?v=installed-feedback3-support-polish1-verified-success1": "sha256-DwgTNdAUGMjbwuHxHB3HdQSDglHjJdBshrwDE3pwfHw=",
  "installed-social/installed-ui/friends.css?v=profile-layout1-composer-focus1-inbox-polish1-request-tabs1-add-friend1-qr-motion1-request-rows1-density1-social-return1-search-fields1-directory-search-skin1-original-search1-silver-white1": "sha256-4Ylj2JCXzs4Rn/sJ3/Nex1bbUIfMZSyBNYtUW+Qc6sw=",
  "installed-social/installed-ui/friends.mjs?v=profile-confirm2-inbox-polish1-request-tabs1-add-friend1-qr-motion1-request-rows1-verified-handle1-home-launch1-social-return1-drawer-back1": "sha256-UQgqv9y+HJcUP3lijL/Xg+MY90aWgK1qMIOrnoS/T6Q=",
  "installed-social/installed-ui/dm-wallpaper.mjs?v=dm-wallpaper1": "sha256-+74fyRyrrNHC8ZoN3OH0MqqB+MJFzU6tHPuKbJaIC1M=",
  "installed-social/installed-ui/profile-account.mjs?v=profile-confirm2": "sha256-SPIj836o/6CVysmBySHqxgLTgVjGKoYyA7UnMExU++Q=",
  "installed-social/installed-ui/profile-account.mjs?v=profile-confirm2-request-tabs1": "sha256-SPIj836o/6CVysmBySHqxgLTgVjGKoYyA7UnMExU++Q=",
  "installed-social/installed-ui/username-setup.mjs?v=username-lowercase1-synconboarding1": "sha256-qoCnJHkQAsBUTk1iqwqeonKg0z+LeVuXh9TlWWGxdkQ=",
  "installed-social/installed-ui/installed-transport.mjs": "sha256-S2RZJHbp93y02k7a+GLDWB0o5o02l8pjCL5Bbu5W/iQ=",
  "installed-social/installed-ui/friend-invite.mjs": "sha256-dl3ZaKwbRGeDQ/ZnSRvW45TJofGu3PhmZkVE4Nfonck=",
  "installed-social/installed-ui/message-interaction.mjs": "sha256-iD8MKqOWijwnnzbSyFGpaBlwdo3MY7ltyV+90guxuZQ=",
  "installed-social/social-actions.mjs": "sha256-+rRG/W1XpD3Bc/RxbbM4L8psze4lhILAyxP20LmirIg=",
  "combo-snapshot.js?v=3": "sha256-met6EhkfewjMxwDQC67OCmymmv37JAMIe83alp123QE=",
  "rules-interactions.js?v=16": "sha256-9ieUm4gGXbg0yhc8aw4QsxgpU1xZMZZxEMVqC0FgQdE=",
  "vendor/lz-string-1.5.0.min.js?v=1": "sha256-lfTRy/CZ9XFhtmS8BIQm7D35JjeAGkx5EW6DMVqnh+c=",
  "commander-framing.js?v=10": "sha256-OETWIh5cHNahf6Ju09bKAsSLbMJOZwxuTq9JCulkDl8=",
  "data/commander-artwork-entry.js?v=c8a986462c26e84515ecc300a2ea1363d983a5b034844f328e1775fbbfc1b1ed": "sha256-yKmGRiwm6EUV7MMAouoTY9mDpbA0hE8yjhd1+7/Bse0=",
  "app.js?v=5.0.release-929def1e373a731933ba135fbc7609caca54c7d777e05ad811fa1e20669fe526-diagnostics1-integrated1": "sha256-kp3vHjc6cxkzuhNfvHYJyspUx9d34FrYEfoeIGaf5SY=",
  "data5.js?v=5.0.mobilepolish18i-headers62-synergy-art-sid1": "sha256-EAfrHgOqMXnQagFiIKJ3ODTQNlmD9WDYoQmcCczgKi4=",
  "owner5.js?v=5.0.mobilepolish18i-headers62-synergy-art": "sha256-MXbTgCh0L+6ugEnkcRK29/i2IaKcxWWUyVO+AoO/wJk=",
  "styles.css?v=release-a6ccd5643df7253e9537": "sha256-pszVZD33JT6VN3GYLxJn+ls5Ty5KuAa43ereeYp93q8=",
  "installed-dock-viewport.css?v=4": "sha256-FmQYmGTN49xjRFg0EoV46iFiqZkMnH7Y+6HgK/r+zkE=",
  "deck-stat-chips.css": "sha256-v4nQfmPC1jdFjDi1lS1aTjYzuntBANdI6Dqzr13R010=",
  "fonts/inter.css": "sha256-JTAMc699rcch4jK9aYXyTXS/2a3hn8mB1y6ObYPU/k4=",
  "upgrade-thumbnails.js?v=1": "sha256-q/g3Uvhtgb4/4nPAqGoFFbTf7J6KULV308gAj5gaZFQ=",
  "monitor/client-errors.js?v=1": "sha256-xCCW6i8lt6+IvNBcHEpZNLZiU2p1GRY12zfSIXUBdz8=",
  "installed-social/pages-client-messaging.mjs": "sha256-KByDqN2b8jOe2n3hYnlPzrlmBoENiFFViI4MckYr8p0=",
  "installed-social/installed-ui/group-dm-release.mjs?v=messaging2": "sha256-7xJ0GMVYlXDx6GZSiaXsaGtBGcMCW9EXN/Q6mNBq1DE=",
  "installed-social/installed-ui/friends-messaging.mjs?v=messaging8": "sha256-0oiCbvZ73DEySntwRSmThxTBPZF30WvtAeMHWmPxTQs=",
  "installed-social/pages-client-avatar.mjs": "sha256-+WdulcqkK5TD8ClC/idZy4N7j9uIbR5sClXPRZ8JcQM=",
  "installed-social/pages-client-avatar.mjs?v=presence-checked1": "sha256-+WdulcqkK5TD8ClC/idZy4N7j9uIbR5sClXPRZ8JcQM=",
  "installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1": "sha256-+WdulcqkK5TD8ClC/idZy4N7j9uIbR5sClXPRZ8JcQM=",
  "installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2": "sha256-+WdulcqkK5TD8ClC/idZy4N7j9uIbR5sClXPRZ8JcQM=",
  "installed-social/installed-ui/presence-lifecycle.mjs?v=presence-checked1": "sha256-g1oib7tsNuWdav0RGviHpt4S8GcQGm/bC9+aBG+RjYQ=",
  "installed-social/installed-ui/presence-checked-observer.mjs?v=presence-checked1": "sha256-Ry8+vwNSwtEr6/1n1AfQSFXm1Kii7ot8mUvVPe+8kgs=",
  "installed-social/installed-ui/presence-controls.mjs?v=presence-checked1-status-polish1-header-presence1": "sha256-WZy05ilsTcsMcyLwO66YaImkEClyoM/KayZIIjq+WE0=",
  "installed-social/installed-ui/friends-avatar.mjs?v=avatar1": "sha256-HtNi6gzqEr69fFvzFti7C2wFZP784HYaLHLgkuxTF7g=",
  "installed-social/installed-ui/dm-shared-wallpaper.css": "sha256-C1p2EjTMQ79RyXxHk0b3mqlpQpW863rm2O5WRg9Bwys=",
  "installed-social/installed-ui/dm-shared-wallpaper.mjs": "sha256-fVDMrcWtLkUZ6j1jdTLq8ShiQcbp5KPNXCj4IAMLTMA=",
  "installed-social/installed-ui/dm-wallpaper-messaging.mjs": "sha256-J4JurUMw8i9M6wdMO9YIee1Vn6iK3QYg6aXx3ayy38s=",
  "installed-social/installed-ui/message-interaction-messaging.mjs": "sha256-oWR/RqQaFAxjkxpE6cBrH4bJZ2hDLVPapu5wwtRryiw=",
  "installed-social/installed-ui/dm-media-picker.mjs": "sha256-x4J3nrM9zpFp5hUkBC4enzfB6GLmrQpoUnjE7Xc9bKo=",
  "installed-social/installed-ui/realtime-feed.mjs": "sha256-NmAwShNeh/Z5Deb30RVgvgeW+KR6mTKa+Zl3I0oF9pc=",
  "installed-social/installed-ui/dm-media-transport.mjs": "sha256-IqUfoOIElRHJXT6AVuiSK5hmnmEBgqsXtdQMYA1Uvy8=",
  "installed-social/installed-ui/conversation-avatar.mjs": "sha256-RW+18/7tvUW6WeW0KFIOwwdBaohKakP4cnrSyH13XRU=",
  "installed-social/installed-ui/avatar-view.mjs": "sha256-Cd+otzloKIXZetZULB1E/BlT9io3+DO2+GaZBJDPT3g=",
  "installed-social/installed-ui/list-avatars.mjs": "sha256-V1NfQqNz9B1WaOyjPdmiR2NRoT0siNDDmXj55AVXlqg=",
  "installed-social/installed-ui/peer-avatar-share.mjs": "sha256-8Yvu3OfnjbIhwRSGSD/zMwda9/T0UT5VJlKK3cmR0b4=",
  "installed-social/installed-ui/peer-avatar-share.mjs?v=photo-editor2": "sha256-8Yvu3OfnjbIhwRSGSD/zMwda9/T0UT5VJlKK3cmR0b4=",
  "installed-social/installed-ui/profile-account-avatar.mjs": "sha256-YTQbpxSimAuTrgWuvsZvz1KI/LFXNs7OiWPLg956pcA=",
  "installed-social/installed-ui/profile-account-avatar.mjs?v=profile-polish1-save-draft1-photo-editor2-privacy-rows1-syncwriter1-synconboarding1": "sha256-YTQbpxSimAuTrgWuvsZvz1KI/LFXNs7OiWPLg956pcA=",
  "installed-social/installed-ui/peer-avatar-share.css": "sha256-Y74X9dwrC4x8tQfGXtitGj13EUN1Eo9QZ30VLH9OOrM=",
  "installed-social/installed-ui/catalog-client.mjs": "sha256-fkMDJSKO/TSyhTiIFkOfm+CNuNDiZjhJgVGSYVmOscE=",
  "installed-social/installed-ui/group-dm-pane.mjs?v=groups6": "sha256-lkcJY3eEl/0mYWBLUieE9w/j5ndi8aDkLwAimw/Y+og=",
  "installed-social/installed-ui/group-dm-transport.mjs?v=groups6": "sha256-sXQ8MxVh/9pI7YjAyhz4j7hKSWYUD8nv+9URaPauE3g=",
  "installed-social/installed-ui/chat.css": "sha256-HZvYP5C1wlxIjdz8R2GDqPUD2wpMveBSTuzxvc9QLbI=",
  "installed-social/installed-ui/chat-tools.mjs": "sha256-p24A1oxNslMDA5yOuf4+yWumOA6XyDVy8jB0wvpMyZU=",
  "installed-social/installed-ui/friends-chat.mjs?v=chat1": "sha256-W2gnw2wY/2DGj2kFr/YICB/7+s088KAruAFofYpXwW8=",
  "installed-social/installed-ui/group-chat.mjs": "sha256-7Pvb1J8f0poivYjpYkRWomiwN1f1zWV8hWR9qWILtaQ=",
  "installed-social/installed-ui/hold.css": "sha256-tRjmU8fmchkGBaFyalfNFZYbJgyQg8mVTV9XD+DH2/o=",
  "installed-social/installed-ui/hold-tools.mjs": "sha256-MTOnRJA3s3LdmNWmdw/MIy3xgbgWFVgkQCZ2FgYrrnA=",
  "installed-social/installed-ui/friends-hold.mjs?v=hold1": "sha256-OxWgW1GhT5Lpt4JnQ9BWVY9ydzQhYzPf4zq+GyFE3pw=",
  "installed-social/installed-ui/emoji.css": "sha256-bKC4BmiJdSIesREzqBXnM1p9b9xARiq6zgg5nSf2SOU=",
  "installed-social/installed-ui/motion.css": "sha256-S0Z9S1sUSf20egfm9Z0wtwE3h6uOaKHwYTIm+Ue1gFc=",
  "installed-social/installed-ui/emoji-data.mjs": "sha256-GEyVaXZiPZOuGtSjuWI3tEY+Cs1uZB/iGHZZ9bGM+Do=",
  "installed-social/installed-ui/emoji.mjs": "sha256-mgcaMSJVwvrfUtxXlvGTBBJlvnk3BRrhuqCnCzVV0Gg=",
  "installed-social/installed-ui/reaction-release.mjs": "sha256-soxch+F6WcHc5zf9EmyTIwIcBMNp9d9haRxq873p+Fk=",
  "installed-social/installed-ui/emoji-tools.mjs": "sha256-5o2n2Lt5l818CBJfoaIY1Dd+t1jPM43q4aaCQX+edE0=",
  "installed-social/installed-ui/friends-emoji.mjs?v=emoji1": "sha256-4KCjtJ1kRbA3bOJd3DQGKSpwjmMKbHDYE19XWqYkDH0=",
  "installed-social/installed-ui/group-emoji.mjs": "sha256-Hn5D0iSA1mNgV7ps43njBGV3IeZeHbQR1YW/ag8egtM=",
  "installed-social/installed-ui/conversation.css": "sha256-Pxasv/2Ns9i8PO6WTjBFAVrueYQ4MnyBTnqeVxw+Hp4=",
  "installed-social/installed-ui/conversation.css?v=player-result1-profile1-silver-white1": "sha256-Pxasv/2Ns9i8PO6WTjBFAVrueYQ4MnyBTnqeVxw+Hp4=",
  "installed-social/installed-ui/reply-preview.mjs": "sha256-sfnEIfspyKpLfkwsTzvUo8IfQkR2cfDXGHS2n8XRQR0=",
  "installed-social/installed-ui/action-shade.mjs": "sha256-3Aens1JMGqdPRxO1u9LTsQ6cs5p9c9sVwu6bis5S19Y=",
  "installed-social/installed-ui/viewer-motion.mjs": "sha256-SUJlSA9g/X2n30+pOu/1KABgDc2yKqnLz7Pfq8GmFeE=",
  "installed-social/installed-ui/conversation-tools.mjs": "sha256-wM8wpaUTgo2iIPl9viMw/2kuoiTnkGcJgMvNzeX5QS8=",
  "installed-social/installed-ui/friends-conversation.mjs?v=conversation1-profile-polish1-save-draft1-photo-editor2-context-save1-privacy-rows1-presence-checked1-status-enabled1-status-polish1-header-presence1-social-live-lookup1": "sha256-yudyzZbdG5B6LW41lcM0LN1DtVdeW4Xntnk7ynrzHeI=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-premium1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-premium2": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/hub.css?v=hub1-current-presence1-inbox-live1-block-privacy1": "sha256-d0KReKNfAoIcuJU+B9pZN+mme9gREv9EkStQQr6eJlk=",
  "installed-social/installed-ui/chat-local.mjs": "sha256-Nr6FFDU6nUIh3UKDY6d6EyxAamTv/Pa3XHB9LUCL8GQ=",
  "installed-social/installed-ui/inbox-refresh.mjs": "sha256-XqUAmW4hozT8ZzkcOs1zaW6RnvdTezxO+1OSiCUuw4A=",
  "installed-social/installed-ui/conversation-info.mjs": "sha256-gazw8e/7ShKiC4daWxjwA5/Cjd/22l/eLJmnazTf0DA=",
  "installed-social/installed-ui/group-hub.mjs": "sha256-F3xcuEb6XtvihklAJ0bf0H0GCMuJ03skEAupquN/9o4=",
  "installed-social/installed-ui/group-hub.mjs?v=group-premium1": "sha256-F3xcuEb6XtvihklAJ0bf0H0GCMuJ03skEAupquN/9o4=",
  "installed-social/installed-ui/group-hub.mjs?v=group-premium2": "sha256-F3xcuEb6XtvihklAJ0bf0H0GCMuJ03skEAupquN/9o4=",
  "installed-social/installed-ui/group-premium.css?v=1-silver-white1": "sha256-09Cwj2oODHhQH0LKYMu8X//T9RNOUut9nXXGxec1QNc=",
  "installed-social/installed-ui/group-premium.css?v=2-silver-white1": "sha256-09Cwj2oODHhQH0LKYMu8X//T9RNOUut9nXXGxec1QNc=",
  "installed-social/installed-ui/hub-tools.mjs": "sha256-5il6ucVq/8FNpUEYSDtgDDj228wtClxnCCHQ1aY7wNA=",
  "installed-social/installed-ui/pins-release.mjs": "sha256-T3RlU2p1IblsWm4YLr46Y5ZsNDgFr2vkbgALvEc7Qfo=",
  "installed-social/installed-ui/group-conversation.mjs?v=presence-checked1": "sha256-bqVUi2ZIsS+VfGaRMjkRlzhG0WxbcdOVfdCxlGqX1gI=",
  "installed-social/installed-ui/emoji-conversation.mjs": "sha256-s6a1JeJIkdmhfumOTUsQcBwMSd3zu39f7/fEilFIjt8=",
  "installed-social/installed-ui/search-clear.mjs": "sha256-FX663YhMLb2VjEy5RvTSnBM/MarI6OFMPwSDkv8yZj4=",
  "installed-social/installed-ui/search-clear.css": "sha256-LJSIORlUCtVKNMvGA3yrbTVaG8Z0v593JmAkLqRrAaw=",
  "installed-social/installed-ui/touch.css?v=search-fields1-original-search1": "sha256-g5Gz0kayD95qvQmgzrdRi8cWXOXd0yjQLslb7phC2mA=",
  "installed-social/installed-ui/emoji-touch.mjs": "sha256-cseQPDSQJJKxa7u8AGQ/KRGtzW2jXBcBINKSXPaJLm4=",
  "installed-social/installed-ui/touch-tools.mjs": "sha256-Gjo1W13hoDbff0lMFOQsSS+U6P0EZbgDcPxvS+BcLl0=",
  "installed-social/installed-ui/group-touch.mjs": "sha256-0gxB439SgfvcFmgHDpGMlkeh3SGe6yv2cL8TuWG+z+E=",
  "installed-social/installed-ui/friends-touch.mjs?v=touch1": "sha256-ZTI4hcGFL+Sb935YUjOVX6J5Q5d03rsgGnEY3E/1sOU=",
  "installed-social/installed-ui/friends-notifications.mjs?v=notifications1-search-fields1": "sha256-aqgD+LACDEMOklaUQXZC7LjFQqOyl1gXjGnk6xRHTnA=",
  "installed-social/installed-ui/motion-tools.mjs": "sha256-t3WlNvSkdXNeTmMPqMyjNehEAEVbb1FVXX04+jSd+e8=",
  "installed-social/installed-ui/friends-motion.mjs?v=motion1": "sha256-Ccq/KJrA7PVIhIq489B+BJyNnMbowR8GXLo7+JP8g+I=",
  "installed-social/installed-ui/group-motion.mjs": "sha256-BKRWS2Z3YM9h1eK4zpox+iI5nqIhkbwV1kAOllZOVCY=",
  "installed-social/installed-ui/group-hold.mjs": "sha256-sPRE/L86tsRO5pnLR/xRPFxxb9A7F1xp3x378k5jZak=",
  "installed-social/installed-ui/group-dm-pane.css?v=groups6-silver-white1": "sha256-sZARmFhBII5Auvfmd4WImcMWaGmyAITWGlFf+fV/3CM=",
  "installed-social/installed-ui/group-dm-release.mjs?v=messaging2-media1": "sha256-7xJ0GMVYlXDx6GZSiaXsaGtBGcMCW9EXN/Q6mNBq1DE=",
  "installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2-group-media1": "sha256-+WdulcqkK5TD8ClC/idZy4N7j9uIbR5sClXPRZ8JcQM=",
  "installed-social/installed-ui/group-dm-transport.mjs?v=groups6-media1": "sha256-sXQ8MxVh/9pI7YjAyhz4j7hKSWYUD8nv+9URaPauE3g=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/group-hub.mjs?v=group-media1": "sha256-F3xcuEb6XtvihklAJ0bf0H0GCMuJ03skEAupquN/9o4=",
  "installed-social/installed-ui/group-premium.css?v=3-silver-white1": "sha256-09Cwj2oODHhQH0LKYMu8X//T9RNOUut9nXXGxec1QNc=",
  "installed-social/installed-ui/group-media-composer.mjs": "sha256-bO96FceyUVmMycfVXw+Apx8WF3mAaswA1N8986HJZaQ=",
  "installed-social/installed-ui/group-media-preview.mjs": "sha256-wGw849PyDbAzOkCcgLQkLMqUyhaH89Q8wcaKNhbu/K8=",
  "installed-social/installed-ui/group-media-transport.mjs": "sha256-A9ZHOlPwfsqJIT/sdrg/P8RWco9+rH4H9CqkuurRCfM=",
  "installed-social/installed-ui/group-dm-release.mjs?v=messaging2-voice1": "sha256-7xJ0GMVYlXDx6GZSiaXsaGtBGcMCW9EXN/Q6mNBq1DE=",
  "installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2-voice1": "sha256-+WdulcqkK5TD8ClC/idZy4N7j9uIbR5sClXPRZ8JcQM=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-voice1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/group-hub.mjs?v=voice1": "sha256-F3xcuEb6XtvihklAJ0bf0H0GCMuJ03skEAupquN/9o4=",
  "installed-social/installed-ui/voice-canonical.mjs": "sha256-lHcZh9NrWXs4ANMliyOBLHFya0IyhbMFmjxNBtck+1k=",
  "installed-social/installed-ui/voice-note.mjs": "sha256-HHFsyKL1ta/p/3eKfKkDOV2NAGSzt7Z5aPI3BIDXqOQ=",
  "installed-social/installed-ui/voice-thread.mjs": "sha256-lZHiieXDX/d/a0KXdZjjoQ/gbod3+PtY3urKI+Y0OQA=",
  "installed-social/installed-ui/voice-transport.mjs": "sha256-RbuSgf1hmTMJ8DT7kSBnRyINHQge8NVLQzGPmXOjPH8=",
  "installed-social/installed-ui/voice-conversation.mjs": "sha256-fHhnG5EpSv/3VMBQmsu56dANx7SfP7KdtmY7rOKkgfk=",
  "installed-social/installed-ui/voice-conversation.css?v=2-silver-white1": "sha256-E/JkdjGwryMNbutiasKe01OpLDG/oW14ze/PigfqMeg=",
  "installed-social/installed-ui/group-dm-release.mjs?v=messaging2-media-voice1": "sha256-7xJ0GMVYlXDx6GZSiaXsaGtBGcMCW9EXN/Q6mNBq1DE=",
  "installed-social/installed-ui/group-dm-release.mjs?v=messaging2-media-voice1-enabled1": "sha256-7xJ0GMVYlXDx6GZSiaXsaGtBGcMCW9EXN/Q6mNBq1DE=",
  "installed-social/pages-client-avatar.mjs?v=presence-checked1-shared-session1-reject2-group-media-voice1": "sha256-+WdulcqkK5TD8ClC/idZy4N7j9uIbR5sClXPRZ8JcQM=",
  "installed-social/installed-ui/group-hub.mjs?v=group-media-voice1": "sha256-F3xcuEb6XtvihklAJ0bf0H0GCMuJ03skEAupquN/9o4=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media-voice1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media-voice1-enabled1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media-voice1-enabled1-player-profile1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media-voice1-enabled1-player-profile1-public-decks7": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ=",
  "installed-social/installed-ui/profile-community-host.mjs": "sha256-4dpEKcq/pGZZcWrGMQxLrqHJrvkNK2m7t47XaFRn3DM=",
  "installed-social/installed-ui/profile-community-destination-client.mjs": "sha256-bRCA9hKnwWv3dpIrSjQ5/YcKQ12kXR7bcKmQyAGUEQE=",
  "installed-social/installed-ui/profile-community-navigation.mjs": "sha256-Yqp1GmFmxqEOzKtH0jRV9Ux36a+R0nRL+cHah1wFIw8=",
  "installed-social/installed-ui/profile-public-artwork.mjs": "sha256-q05wWbsv7S3hoqgLMkcyuMR5xYkJjy8nsFUZBTbEXzc=",
  "installed-social/installed-ui/profile-public-decks.mjs": "sha256-5eCAZtVtImIirJekrWizwi2bdgJ7eKZorbqP0rgR/fE=",
  "installed-social/installed-ui/profile-public-decks.css": "sha256-DJJ9f43ivOntqsMQOPYntZbxNduBF0ROppZ+v5o4AL4=",
  "installed-social/installed-ui/group-dm-release.mjs?v=messaging2-media1-enabled1": "sha256-7xJ0GMVYlXDx6GZSiaXsaGtBGcMCW9EXN/Q6mNBq1DE=",
  "installed-social/installed-ui/friends-hub.mjs?v=hub1-current-presence1-live-lookup1-inbox-live1-reader-anchor1-block-privacy3-accountsync1-syncwriter1-synconboarding1-shared-session1-reject2-group-media1-enabled1": "sha256-5UNRdmZvc0kwfjJDWSia/bpCL8Q2N2SLwUkNq0jKqrQ="
};
var OCR='ec5-ocr-v1';
var CARD_ART='ec5-card-art-v1', cardRequests=new Map(), cardWrites=0;
// Keep enough exact card art for normal browsing without allowing the
// evictable long tail to consume the headroom required for an atomic shell
// candidate plus its last-good rollback. Launch artwork is held separately.
const CARD_ART_MAX_ENTRIES=480, LOCAL_ART_MAX_ENTRIES=96;
// The current 13.55 MiB shell needs room for one complete candidate while the
// active shell remains rollback-capable. Keep a conservative measured margin
// for Cache Storage metadata and a growing catalog.
const SHELL_INSTALL_HEADROOM_BYTES=20*1024*1024;
const LAUNCH_ART='ec5-launch-art-v1';
let launchWarmup=Promise.resolve();
function isLaunchArtwork(url) {
  const scope=new URL(self.registration.scope);
  if(url.username||url.password||(url.port&&url.origin!==scope.origin))return false;
  return url.origin===scope.origin&&url.pathname.startsWith(scope.pathname+'img/')||
    url.origin==='https://cards.scryfall.io'||
    (url.protocol==='https:'&&/^media[0-9]*\.giphy\.com$/.test(url.hostname));
}
function isScryfallDecoration(url){
  return url.origin==="https://cards.scryfall.io"&&
    /^\/(?:art_crop|art)\/front\/[a-f0-9]\/[a-f0-9]\/[a-f0-9-]{36}\.(?:jpg|webp)$/i.test(url.pathname);
}
function decorationRetrySource(url){
  if(!isScryfallDecoration(url)||!/^\?ec_art_retry=[12]$/.test(url.search))return null;
  return url.origin+url.pathname;
}
async function warmLaunchArtwork(entries) {
  const urls=[];
  for(const entry of entries.slice(0,24)){
    if(typeof entry!=='string'||entry.length>2048)continue;
    try{
      const url=new URL(entry,self.registration.scope);
      if(isLaunchArtwork(url)&&!urls.includes(url.href))urls.push(url.href);
    }catch(error){}
  }
  if(!urls.length)return;
  const cache=await caches.open(LAUNCH_ART);
  const existing=[await caches.open(ART),await caches.open(CARD_ART),await caches.open(V)];
  // The working set stays separate from the evictable, long-tail card cache.
  for(let i=0;i<urls.length;i+=3){
    await Promise.allSettled(urls.slice(i,i+3).map(async source=>{
      if(await cache.match(source))return;
      let response;
      for(const store of existing){
        response=await store.match(source);
        if(response)break;
      }
      if(!response){
        const url=new URL(source);
        if(isScryfallDecoration(url)){
          const entry=await sharedCardArtworkJob(source,null,false).result;
          response=entry.response.clone();
        }else response=await fetch(source,{mode:"cors",credentials:"omit",signal:AbortSignal.timeout?.(8000)});
      }
      if(canCachePublicResponse(response)&&response.headers.get("content-type")?.startsWith("image/")){
        const body=await response.blob();
        if(body.size<=2*1024*1024)await cache.put(source,new Response(body,{headers:{'Content-Type':response.headers.get('content-type')}}));
      }
    }));
  }
  const entriesInCache=await cache.keys();
  const excess=entriesInCache.length-36;
  if(excess>0){
    const current=new Set(urls);
    await Promise.all(entriesInCache.filter(entry=>!current.has(entry.url)).slice(0,excess).map(entry=>cache.delete(entry)));
  }
}
async function launchArtworkHit(request) {
  try { return await (await caches.open(LAUNCH_ART)).match(request); }
  catch(error) { return undefined; }
}
async function persistCardArtwork(cache, url, response) {
  try {
    await cache.put(url,response);
    if(++cardWrites%32===1){
      var entries=await cache.keys();
      await Promise.all(entries.slice(0,Math.max(0,entries.length-CARD_ART_MAX_ENTRIES)).map(entry=>cache.delete(entry)));
    }
  } catch(error) {}
}
async function cardArtwork(source,request,refresh){
  const decoration=isScryfallDecoration(new URL(source));
  if(!refresh){
    const launchHit=await launchArtworkHit(source);
    if(launchHit)return {response:launchHit};
  }
  let cache;
  try{
    cache=await caches.open(CARD_ART);
    if(!refresh){
      const hit=await cache.match(source);
      if(hit)return {response:hit};
    }
  }catch{}
  let response;
  try{
    response=await fetch(source,{mode:"cors",credentials:"omit",
      ...(decoration?{signal:AbortSignal.timeout?.(8000)}:{}),
      ...(refresh?{cache:"reload"}:{})});
  }catch(error){
    if(refresh||!request||decoration)throw error;
    return {response:await fetch(request)};
  }
  let persist;
  if(cache&&canCachePublicResponse(response)&&response.headers.get("content-type")?.startsWith("image/")){
    const cardCopy=response.clone();
    if(refresh){
      const launchCopy=response.clone();
      persist=Promise.allSettled([persistCardArtwork(cache,source,cardCopy),
        caches.open(LAUNCH_ART).then(async store=>{
          if(await store.match(source))await store.put(source,launchCopy);
        })]);
    }else persist=persistCardArtwork(cache,source,cardCopy);
  }
  return {response,persist};
}
const recentArtworkRefreshes=new Map();
function sharedCardArtworkJob(source,request,refresh){
  if(refresh&&(Date.now()-(recentArtworkRefreshes.get(source)||0)<30000))refresh=false;
  const key=refresh?"retry:"+source:source;
  let job=cardRequests.get(key);
  if(!job){
    const result=cardArtwork(source,request,refresh);
    const finished=result.then(async entry=>{
      await entry.persist;
      if(refresh&&entry.response.ok&&entry.response.headers.get("content-type")?.startsWith("image/")){
        recentArtworkRefreshes.set(source,Date.now());
        if(recentArtworkRefreshes.size>48)recentArtworkRefreshes.delete(recentArtworkRefreshes.keys().next().value);
      }
    }).catch(()=>{}).finally(()=>cardRequests.delete(key));
    job={result,finished};
    cardRequests.set(key,job);
  }
  return job;
}
function controlledReleaseName(value){
  return typeof value==="string"&&value.length<=2050&&/^ec5\.0\.release-[a-z0-9.-]+$/i.test(value);
}
function storedShellName(value){
  return controlledReleaseName(value)||
    /^ec5(?:-|\.0\.)(?:mobilepolish|chat1-|username2-)/.test(value);
}
function shellMetaUrl(name){
  try{return typeof self!=="undefined"&&self?.registration?.scope?new URL(name,self.registration.scope).href:null}
  catch{return null}
}
async function activeStoredShell(previous){
  const activeUrl=shellMetaUrl("__evercraft-shell-active");
  const handoffUrl=shellMetaUrl("__evercraft-shell-handoff");
  if(typeof caches.open==="function"&&(activeUrl||handoffUrl)){
    let activeMarked=null,handoffMarked=null;
    for(const key of previous){
      if(!controlledReleaseName(key))continue;
      try{
        const cache=await caches.open(key);
        if(activeUrl&&await cache.match(activeUrl))activeMarked=key;
        if(handoffUrl&&await cache.match(handoffUrl))handoffMarked=key;
      }catch{}
    }
    if(activeMarked)return activeMarked;
    if(handoffMarked)return handoffMarked;
  }
  return previous[0]||null;
}
async function pruneStoredShellsForInstall() {
  // Failed or superseded releases must not accumulate until Cache Storage
  // refuses the next atomic shell. Preserve exactly the active last-good shell
  // before creating the candidate. The candidate itself is the only additional
  // snapshot, so peak install storage stays bounded to two complete shells even
  // as pinned artwork registries grow. Activation retains the outgoing shell as
  // rollback; an extra pre-candidate snapshot has no recovery value.
  const previous=(await caches.keys()).filter(key=>storedShellName(key)&&key!==V);
  if(previous.length<=1)return;
  const active=await activeStoredShell(previous);
  // A handoff can leave a background app running the outgoing exact shell.
  // Do not evict its files to make room for a third release. Retry on a
  // subsequent foreground/update check once those document IDs have retired.
  if(active){
    const row=await (await caches.open(active)).match(shellMetaUrl("__evercraft-shell-handoff"));
    const handoff=row&&await row.json();
    const pinned=Array.isArray(handoff?.ids)?handoff.ids:handoff?.id?[handoff.id]:[];
    if(pinned.length&&previous.includes(handoff.from)){
      const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
      if(windows.some(client=>pinned.includes(client.id)))throw new Error("Outgoing shell still in use");
    }
  }
  const remove=previous.filter(key=>key!==active);
  await Promise.all(remove.map(key=>caches.delete(key)));
}
async function pruneEvictableArtworkForInstall() {
  // This runs before the candidate cache is opened. It cannot touch the
  // active/rollback shell or the bounded launch working set.
  const stores=[];
  for(const [name,limit] of [[CARD_ART,CARD_ART_MAX_ENTRIES],[ART,LOCAL_ART_MAX_ENTRIES]]){
    try{
      const cache=await caches.open(name);
      const entries=await cache.keys();
      const excess=Math.max(0,entries.length-limit);
      await Promise.all(entries.slice(0,excess).map(entry=>cache.delete(entry)));
      stores.push({cache,entries:entries.slice(excess)});
    }catch{}
  }
  // Count bounds keep growth deterministic. When the browser exposes an
  // actual quota measurement, keep trimming oldest evictable entries in small
  // batches until the full candidate has measured headroom.
  for(;;){
    let estimate;
    try{estimate=await self.navigator?.storage?.estimate?.()}catch{}
    if(!Number.isFinite(estimate?.usage)||!Number.isFinite(estimate?.quota)||
      estimate.quota-estimate.usage>=SHELL_INSTALL_HEADROOM_BYTES)break;
    const store=stores.find(entry=>entry.entries.length);
    if(!store)break;
    const batch=store.entries.splice(0,32);
    await Promise.all(batch.map(entry=>store.cache.delete(entry)));
  }
}
async function fetchShellAsset(asset) {
  const canonical=new URL(asset,self.registration.scope);
  const integrity=SHELL_INTEGRITY[asset]||"";
  const options={cache:"reload",integrity,redirect:"error",
    credentials:asset==='privacy.html'?'omit':'same-origin'};
  const request=new Request(canonical,options);
  const read=async url=>{
    const response=await fetch(new Request(url,options));
    if(!response.ok||response.redirected||response.status===206)throw new Error("Incomplete shell response");
    return response;
  };
  try{return {request,response:await read(canonical)}}
  catch(error){
    // The front door can cache previous bytes under a future query pin.
    // The same-origin canonical path may already serve the exact release.
    // SRI is mandatory on BOTH reads; never accept unverified retry bytes.
    if(!integrity||!canonical.search)throw error;
    const recovery=new URL(canonical);
    recovery.search="";
    return {request,response:await read(recovery)};
  }
}
async function installShell() {
  await pruneStoredShellsForInstall();
  await pruneEvictableArtworkForInstall();
  const cache=await caches.open(V);
  try{
    // Bound concurrent decoded responses. Wait for every in-flight write to
    // settle before discarding a failed candidate; it is never active mid-install.
    for(let i=0;i<SHELL.length;i+=6){
      const batch=await Promise.allSettled(SHELL.slice(i,i+6).map(async asset=>{
        const {request,response}=await fetchShellAsset(asset);
        await cache.put(request,response);
      }));
      if(batch.some(row=>row.status==="rejected"))throw new Error("Shell installation incomplete");
    }
    // Some storage backends acknowledge puts while retaining no entries.
    // Never promote a partial shell, even on first launch with no older client.
    const stored=new Set((await cache.keys()).map(request=>request.url));
    if(SHELL.some(asset=>!stored.has(new URL(asset,self.registration.scope).href)))
      throw new Error("Shell cache readback incomplete");
  }catch(error){
    await caches.delete(V);
    throw error;
  }
}
self.addEventListener('install',event=>{
  // Let a completed update wait for existing app windows to close.
  event.waitUntil(installShell());
});
async function retirePreviousShells() {
  let preserve;
  try{
    const current=await caches.open(V);
    const row=await current.match(shellHandoffKey());
    const handoff=row&&await row.json();
    if(controlledReleaseName(handoff?.from))preserve=handoff.from;
    if(typeof current?.put==="function"&&typeof self!=="undefined"&&self?.registration?.scope){
      await current.put(new URL("__evercraft-shell-active",self.registration.scope).href,
        new Response(JSON.stringify({version:V}),{headers:{"content-type":"application/json"}}));
    }
  }catch{}
  const previous=(await caches.keys()).filter(key=>
    storedShellName(key)&&key!==V&&key!==preserve);
  await Promise.all(previous.map(key=>caches.delete(key)));
}
self.addEventListener('activate',event=>{
  event.waitUntil(retirePreviousShells().then(()=>self.clients.claim()));
});
function isScopedUrl(url,scope) {
  return url.origin===scope.origin&&url.pathname.startsWith(scope.pathname);
}
function fromAppWindow(client) {
  if(client?.type!=="window")return false;
  try{
    const url=new URL(client.url),scope=new URL(self.registration.scope);
    return url.origin===scope.origin&&(url.pathname===scope.pathname||url.pathname===scope.pathname+"index.html");
  }catch{return false}
}
function canCachePublicResponse(response) {
  return response.ok&&response.status!==206&&!response.redirected&&
    !/(?:^|,)\s*(?:private|no-store)\b/i.test(response.headers.get("cache-control")||"");
}
const shellHandoffKey=()=>new URL("__evercraft-shell-handoff",self.registration.scope).href;
let shellHandoffSnapshot, shellActivationPending=false;
async function shellHandoffVersion(clientId){
  if(!clientId)return V;
  if(!shellHandoffSnapshot)shellHandoffSnapshot=caches.open(V).then(cache=>cache.match(shellHandoffKey()))
    .then(row=>row?.json()).catch(()=>null);
  const entry=await shellHandoffSnapshot;
  const ids=Array.isArray(entry?.ids)?entry.ids:entry?.id?[entry.id]:[];
  return ids.includes(clientId)&&controlledReleaseName(entry.from)?entry.from:V;
}
async function prepareShellActivation(source,port,request){
  // The existing initiating-page handshake remains compatible with retained
  // single-window clients. Every extra app document must explicitly confirm
  // its exact outgoing shell and safe state; static documents are not app tabs.
  if(!port||shellActivationPending||request.to!==V||request.from===V||!controlledReleaseName(request.from))return;
  shellActivationPending=true;
  const appWindows=async()=>(await self.clients.matchAll({type:"window",includeUncontrolled:true})).filter(fromAppWindow);
  const sameWindows=(before,after)=>before.length===after.length&&before.every(a=>after.some(b=>a.id===b.id));
  const peerReady=client=>new Promise(resolve=>{
    const channel=new MessageChannel();
    const finish=ready=>{clearTimeout(limit);channel.port1.close();resolve(ready)};
    const limit=setTimeout(()=>finish(false),1600);
    channel.port1.onmessage=e=>finish(e.data?.type==="shell-update-peer-decision"&&e.data?.ready===true&&e.data?.from===request.from);
    try{client.postMessage({type:"shell-update-peer-confirm",from:request.from,to:V},[channel.port2])}
    catch{finish(false)}
  });
  try{
    const windows=await appWindows();
    if(self.registration.waiting?.state!=="installed"||!windows.some(client=>client.id===source.id)||!await caches.has(request.from))return;
    if(!(await (await caches.open(request.from)).match("index.html"))?.ok)return;
    const cache=await caches.open(V);
    const resources=await Promise.all(SHELL.map(asset=>cache.match(asset)));
    if(resources.some(response=>!response?.ok))return;
    const initiatorReady=new Promise(resolve=>{
      const limit=setTimeout(()=>resolve(false),1800);
      port.onmessage=e=>{
        if(e.data?.type!=="shell-update-decision")return;
        clearTimeout(limit);resolve(e.data.ready===true);
      };
      port.postMessage({type:"shell-update-confirm",version:V});
    });
    const ready=await Promise.all([initiatorReady,...windows.filter(client=>client.id!==source.id).map(peerReady)]);
    if(ready.some(value=>!value)||!sameWindows(windows,await appWindows())||self.registration.waiting?.state!=="installed")return;
    // Every outgoing document remains pinned until its normal quiet reload.
    // A document beginning work just after confirmation can safely defer reload.
    const handoff={ids:windows.map(client=>client.id),from:request.from};
    await cache.put(shellHandoffKey(),new Response(JSON.stringify(handoff),{headers:{"content-type":"application/json"}}));
    if(!sameWindows(windows,await appWindows())){await cache.delete(shellHandoffKey());return;}
    shellHandoffSnapshot=Promise.resolve(handoff);
    await self.skipWaiting();
  }finally{
    shellActivationPending=false;
    try{port.postMessage({type:"shell-update-finished"});port.close()}catch{}
  }
}
self.addEventListener("message",event=>{
  if(!fromAppWindow(event.source))return;
  if(event.data?.type==="shell-version")event.ports[0]?.postMessage(V);
  if(event.data?.type==="shell-update-prepare")
    event.waitUntil(prepareShellActivation(event.source,event.ports[0],event.data).catch(()=>{}));
  if(event.data?.type==="warm-launch-art"&&Array.isArray(event.data.urls)){
    launchWarmup=launchWarmup.then(()=>warmLaunchArtwork(event.data.urls)).catch(()=>{});
    event.waitUntil(launchWarmup);
  }
});
async function cachedLaunch(shell, networkResponse) {
  if(!shell) return networkResponse || Response.error();
  const notice=`<aside id="offline-shell-notice" aria-label="Connection status"
    style="position:fixed;z-index:500;right:12px;bottom:calc(env(safe-area-inset-bottom) + 96px);left:12px;max-width:30rem;margin:auto;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid #454545;border-radius:12px;background:#181818;color:#f3efe7;font:var(--ec-type-subhead) var(--font)">
    <span role="status">Live site unavailable. Showing the saved version.</span>
    <button type="button" onclick="location.reload()" style="flex:none;min-height:44px;padding:0 10px;border:1px solid transparent;border-radius:8px;background:#adb1b5 linear-gradient(180deg,#ececee,#adb1b5);color:#131313;font:var(--ec-type-subhead) var(--font)">Try again</button>
  </aside>`;
  const html=(await shell.text()).replace('</body>',notice+'</body>');
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
async function exactLaunchShell(response) {
  if(!response?.ok)return null;
  try{
    const body=await response.clone().text();
    return body.includes('<meta name="evercraft-shell-version" content="'+V+'">')?response:null;
  }catch{return null}
}
async function pinnedLaunch(response) {
  if(!response?.ok)return null;
  try{
    const digest=await crypto.subtle.digest('SHA-256',await response.clone().arrayBuffer());
    let binary='';
    for(const byte of new Uint8Array(digest))binary+=String.fromCharCode(byte);
    return 'sha256-'+btoa(binary)===SHELL_INTEGRITY['index.html']?response:null;
  }catch{return null}
}
async function repairLaunchShell(cache,response) {
  if(!await pinnedLaunch(response))return false;
  if(!await exactLaunchShell(response))return false;
  try{
    await Promise.all([
      cache.put('index.html',response.clone()),
      cache.put('./',response.clone()),
    ]);
    return true;
  }catch{return false}
}
// A controlled launch uses the active worker's verified snapshot. The brief
// network probe distinguishes confirmed outages from healthy or slow launches.
async function fastLaunch(request) {
  const controller=new AbortController();
  // Integrity pins decide which bytes may be served or repaired, never whether
  // the live site is reachable. The probe reads the live response without the
  // pin so a newer release (HTTP 200 with different bytes) still counts as
  // available; pinnedLaunch only admits bytes matching this worker's pin.
  const network=fetch(request,{cache:"no-cache",signal:controller.signal}).catch(()=>null);
  const timedOut=Symbol("cached shell is ready");
  let timer;
  const quick=new Promise(resolve=>{timer=setTimeout(()=>resolve(timedOut),100)});
  try{
    let cache,shell;
    try{cache=await caches.open(V);shell=await cache.match("index.html")}catch{}
    if(!shell)return (await network)||Response.error();
    const exact=await exactLaunchShell(shell);
    if(!exact){
      const live=await network;
      if(live&&cache&&await repairLaunchShell(cache,live))return live;
      // The live site answered successfully; the saved copy is shown only
      // because it belongs to this worker, not because the site is down.
      if(live?.ok)return shell;
      return cachedLaunch(shell,live);
    }
    const first=await Promise.race([network,quick]);
    if(first===timedOut||first?.ok){controller.abort();return exact}
    return cachedLaunch(exact,first);
  }finally{clearTimeout(timer)}
}
self.addEventListener('fetch', function (event) {
  if (event.request.url.split(/[?#]/)[0] === new URL('account-social-callback.html', self.registration.scope).href) {
    event.respondWith(fetch(event.request, {cache:'no-store'}));
    return;
  }
  var request = event.request, url = new URL(request.url);
  if(request.method!=='GET'||request.cache==="no-store"||request.headers?.has("authorization"))return;
  var exactPrintingImage=url.origin==='https://api.scryfall.com'&&
    /^\/cards\/[^/]+\/[^/]+$/.test(url.pathname)&&url.searchParams.get('format')==='image';
  if(request.destination==="image"&&(url.origin==="https://cards.scryfall.io"||exactPrintingImage)){
    const retry=decorationRetrySource(url);
    const job=sharedCardArtworkJob(retry||request.url,request,!!retry);
    event.respondWith(job.result.then(entry=>entry.response.clone()).catch(()=>Response.error()));
    event.waitUntil(job.finished);
    return;
  }
  if(request.destination==='image'&&url.origin!==location.origin&&isLaunchArtwork(url)){
    event.respondWith(launchArtworkHit(request).then(hit=>hit||fetch(request)));
    return;
  }
  const scope=new URL(self.registration.scope);
  if(!isScopedUrl(url,scope)||/\/v[234]\//.test(url.pathname))return;
  if (request.mode === 'navigate') {
    const isLaunch=url.pathname===scope.pathname||url.pathname===scope.pathname+'index.html';
    if(isLaunch){
      event.respondWith(fastLaunch(request));
    }else if(url.pathname===new URL('privacy.html',scope).pathname){
      // Use the matching protected cache instead of serving Home at this URL.
      const credits=caches.open(V).then(cache=>cache.match('privacy.html')).catch(()=>null);
      event.respondWith(credits.then(hit=>hit||fetch(request,{cache:'no-cache'})));
    }else{
      event.respondWith(fetch(request,{cache:'no-cache'}).catch(()=>caches.open(V).then(cache=>cache.match('index.html'))));
    }
    return;
  }
  if(url.href===new URL("feed5.json?v=zeta-sale-details1",scope).href){
    const cache=caches.open(V);
    const valid=body=>{
      if(body?.error||!["previews","prints","precons","sl"].every(key=>Array.isArray(body?.[key])))return false;
      const ids=new Set();
      return body.sl.every(item=>{
        if(!item||typeof item.id!=="string"||!/^secret_lair:[a-z0-9:_-]+$/i.test(item.id)||
           ids.has(item.id)||typeof item.title!=="string"||!item.title.trim()||
           typeof item.source!=="string"||(item.start!=null&&typeof item.start!=="string"))return false;
        let source;
        try{source=new URL(item.source)}catch{return false}
        if(source.protocol!=="https:"||source.username||source.password||source.port||
           !["magic.wizards.com","www.magic.wizards.com","secretlair.wizards.com"].includes(source.hostname))return false;
        ids.add(item.id);
        return true;
      });
    };
    const cached=cache.then(async store=>{
      const response=await store.match(request);
      const data=response&&await response.clone().json();
      return valid(data)?{response,data}:null;
    }).catch(()=>null);
    const live=fetch(request,{cache:"no-cache"}).then(async response=>{
      if(!response.ok)throw new Error("Feed unavailable");
      const next=await response.clone().json();
      if(!valid(next))throw new Error("Invalid release feed");
      const previous=await cached;
      const saved=previous?.data;
      // Keep non-cacheable responses intact and never write them into a shared cache.
      if(!canCachePublicResponse(response))return {response};
      if(saved?.generated&&(!next.generated||next.generated<saved.generated))return {response:previous.response};
      const ids=new Set(next.sl.map(item=>item.id));
      const pending=next.sl.length<(saved?.sl.length||0)?saved.sl.filter(item=>!item.start&&
        /^(?:announced|upcoming_sale)$/.test(item.status||"")&&!ids.has(item.id)):[];
      // Do not overwrite the installed, last-good announcement with silence
      // from a reduced feed. Any explicit update for the same ID wins.
      let selected=response;
      if(pending.length){
        const headers=new Headers(response.headers);
        for(const key of ["content-length","content-encoding","etag","last-modified"])headers.delete(key);
        selected=new Response(JSON.stringify({...next,sl:[...next.sl,...pending]}),
          {status:response.status,statusText:response.statusText,headers});
      }
      const copy=selected.clone();
      return {response:selected,persist:cache.then(store=>store.put(request,copy))};
    });
    event.respondWith((async()=>{
      const snapshot=(await cached)?.response;
      if(!snapshot)return (await live).response;
      // A slow live catalog must not make the app's own request time out
      // before our verified installed snapshot is returned.
      let timer;
      try{
        return await Promise.race([
          live.then(result=>result.response).catch(()=>snapshot),
          new Promise(resolve=>{timer=setTimeout(()=>resolve(snapshot),1200);})
        ]);
      }finally{clearTimeout(timer)}
    })());
    event.waitUntil(live.then(result=>result.persist).catch(()=>{}));
    return;
  }
  if(url.pathname.startsWith(new URL('installed-social/',self.registration.scope).pathname)&&url.pathname.endsWith('.mjs')){
    event.respondWith((async()=>{
      const version=await shellHandoffVersion(event.clientId);
      const cache=await caches.open(version);
      const hit=await cache.match(request);
      // An outgoing client must never mix its old shell with a new Social module.
      return hit||(version!==V?Response.error():fetch(request));
    })());
    return;
  }
  var localArt = /\/img\/.+\.webp$/.test(url.pathname);
  var ocrAsset=/\/vendor\/tesseract\/(?:[a-z.-]+\.js|eng\.traineddata\.gz)$/.test(url.pathname);
  const recommendationAsset=/\/upgrade-catalog-[0-5]\.bin$/.test(url.pathname);
  const scopedStatic = url.pathname.slice(new URL(self.registration.scope).pathname.length)+url.search;
  // All bundled imagery belongs to its exact shell, never the mutable
  // launch/card cache. Responsive higher-resolution banners are lazy but
  // tied to the same version, protecting replacement art and rollback.
  const versionedArtwork=SHELL.includes(scopedStatic)&&/\.(?:webp|png|gif|svg)$/.test(scopedStatic)||
    /^img\/primary-3x2\/(?:voyager|uncharted-seas|moonlit-citadel|ancient-multiverse-gateway|cosmic-vortex|cosmic-vortex-painted|mountain-kingdom|forgotten-realm|golden-athenaeum|dwarven-citadel|eternal-forge)-(888|1290|1674)\.webp$/.test(scopedStatic);
  if(versionedArtwork){
    const result=(async()=>{
      const version=await shellHandoffVersion(event.clientId);
      const cache=await caches.open(version);
      const hit=await cache.match(request);
      if(hit)return {response:hit};
      if(version!==V)return {response:Response.error()};
      const response=await fetch(request,{cache:"reload"});
      const persist=canCachePublicResponse(response)?cache.put(request,response.clone()):undefined;
      return {response,persist};
    })();
    event.respondWith(result.then(entry=>entry.response));
    event.waitUntil(result.then(entry=>entry.persist).catch(()=>{}));
    return;
  }
  const pinnedModule = url.pathname.endsWith(".mjs") && SHELL.includes(scopedStatic);
  const pinnedAccountSync=/^account-sync\/[^/?]+\.mjs(?:\?|$)/.test(scopedStatic)||/^collections\/[^/?]+\.(?:mjs|css)(?:\?|$)/.test(scopedStatic)||/^deck-visibility\/visibility-ui\.mjs(?:\?|$)/.test(scopedStatic);
  const normalAsset=pinnedAccountSync||pinnedModule||ocrAsset||recommendationAsset||/\.(js|css|woff2|svg|png|webp|gif|json)$/.test(url.pathname);
  // Artwork policies and the bundled catalog must stay in the client’s exact shell.
  const pinnedCommanderArtwork=/^data\/commander-artwork(?:-rights)?\.json(?:\?|$)/.test(scopedStatic);
  const pinnedCommanderPolicy=/^commander-policy\/v1\/[^/]+\.mjs$/.test(scopedStatic)||scopedStatic.startsWith("evercraft-engine.js?v=");
  const executable=pinnedCommanderArtwork||request.destination==="script"||request.destination==="style"||request.destination==="font"||/\.(?:m?js|css|woff2)$/.test(url.pathname);
  if(!normalAsset&&!executable)return;
  const result=(async()=>{
    const version=executable?await shellHandoffVersion(event.clientId):V;
    if(version!==V){
      const previous=await caches.open(version);
      return {response:await previous.match(request)||Response.error()};
    }
    if(!normalAsset)return {response:await fetch(request)};
    if(pinnedAccountSync&&!SHELL_INTEGRITY[scopedStatic])return {response:Response.error()};
    const cache=await caches.open(ocrAsset ? OCR : localArt && !SHELL.includes(url.pathname.slice(scope.pathname.length)) ? ART : V);
    var hit = localArt&&await launchArtworkHit(request)||await cache.match(request);
    if (hit) return {response: hit};
    if((pinnedCommanderArtwork||pinnedCommanderPolicy||pinnedAccountSync)&&!SHELL_INTEGRITY[scopedStatic])return {response:Response.error()};
    var response = await fetch(request,pinnedCommanderArtwork||pinnedCommanderPolicy||pinnedAccountSync?{integrity:SHELL_INTEGRITY[scopedStatic]}:undefined);
    var persist = canCachePublicResponse(response) ? cache.put(request,response.clone()) : undefined;
    return {response: response, persist: persist};
  })();
  event.respondWith(result.then(entry => entry.response));
  event.waitUntil(result.then(entry => entry.persist).catch(() => {}));
});

self.addEventListener("notificationclick",event=>{
  if(event.notification.data?.kind!=="evercraft-device-test")return;
  event.notification.close();
  const route=new URL("./#/new?notification-test=opened",self.registration.scope);
  event.waitUntil((async()=>{
    const open=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const client=open.find(client=>{
      const url=new URL(client.url);
      return url.origin===route.origin&&url.pathname===route.pathname;
    });
    if(client){
      try{
        const target=await client.navigate(route.href);
        if(target){await target.focus();return}
      }catch(error){}
    }
    await self.clients.openWindow(route.href);
  })());
});
