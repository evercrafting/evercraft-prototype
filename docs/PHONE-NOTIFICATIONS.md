# Evercraft phone notifications

The public prototype can check the device permission and display a test notification from its service worker. The release checkboxes currently store browser-local preferences. Account-backed delivery belongs to the account-enabled app.

On iPhone, install Evercraft from the Home Screen and open it from its icon. Ask for permission after the user taps Enable phone notifications. Android Chrome and iPhone Home Screen are separate release checks. Keep saving releases and using the app available if permission is unavailable or declined.

## What triggers a notification

| Event | Recipient and timing | Tap destination |
| --- | --- | --- |
| Release reminder | An account actively following a release, when the latest verified date becomes due | The selected release |
| Friend request | The invited account, once when the request is created | Incoming friend requests |
| New message | The receiving conversation participant, after checking membership, block and mute settings | The conversation |
| Other updates | Accounts explicitly opted into the category | The related feature |

Use the posted instant when a source supplies one. For date-only releases, use 9 AM in the subscriber’s saved time zone and display that choice in the reminder interface. Re-read the current release date and the opt-in before sending. A moved release updates its pending job. Cancellation or unfollow suppresses the job. Retain the in-app event for users with phone delivery disabled.

## Account-backed delivery

- Register one Web Push subscription per browser installation after permission is granted. The authenticated endpoint derives the account ID from the session. Restrict access to subscription records and remove or disassociate them on sign-out. Keep VAPID private keys server-side in the existing deployment secret store.
- Write an outbox record in the same transaction as a committed social event. Use a unique event key per recipient and event. For release reminders, schedule and reconcile jobs against verified release records. A sender claims each due row with a lease, checks eligibility again and records the result per installation. Retry temporary network, 429 and 5xx failures with backoff. Remove provider-expired subscriptions on 404 or 410.
- Phone payloads use a stable event ID and allowlisted event type. Keep friend and message text generic by default on the Lock Screen. When tapped, resolve the destination in the signed-in app and re-check authorization. Unread counts and receipts come from server state.
- Release reminders, friend requests and messages each get their own push preference. Keep other announcements opt-in. Offer a device test and show whether the current installation has an active subscription.

## Release verification

1. Verify grants, dismissal and denial on an installed iPhone and Android Chrome. Check banner behavior, Notification Center and a tap into both an open and closed app. Confirm that real provider pushes arrive with the app closed.
2. Use two authorized test accounts for friend requests and DMs. Verify duplicate writes, reloads, multiple installations, blocked or muted recipients, sign-out and account switching. Confirm the previous account receives no pushes on a reassigned device.
3. Schedule a near-term test release, then test moving the date, cancelling and unfollowing before delivery. Exercise both posted times and date-only releases in two time zones.
4. Simulate duplicate jobs, a throttled push provider and a revoked subscription. Verify idempotency, stale-subscription removal, private Lock Screen text and safe tapping into signed-out or revoked content.

Platform guidance: https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/ and https://developer.mozilla.org/en-US/docs/Web/API/Push_API
