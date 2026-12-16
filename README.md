# FreeHunt Games

Open-source mobile app (Android and iOS) that claims free games from **Epic Games**, **Steam**, **GOG** and **Prime Gaming** for you, using the login sessions you create yourself on your own device.

> **Status: early development (Stage 7 – on-device verification tooling).** Epic Games, Steam, GOG and Prime Gaming lookup and claiming are implemented but **have not yet been verified against the live sites** (see [Epic Games](#epic-games-notes), [Steam](#steam-notes), [GOG](#gog-notes) and [Prime Gaming](#prime-gaming-notes) notes). See the [roadmap](#roadmap).

## How it works

1. You open **Stores** and tap **Connect** on a store. The app opens the store's **official login page** in an in-app WebView.
2. You sign in there, exactly as you would in a browser. Cookies and the session stay inside the WebView's own storage.
3. When the WebView lands on a signed-in page, FreeHunt marks the store as *connected* in its local database. Detection is intentionally simple (URL based).
4. Periodically (and on **Check now**) FreeHunt asks every connected store's adapter for free games, claims the new ones through your session, records them in **History** and sends a **local notification**.

Every store integration implements one small interface (`src/stores/types.ts`):

```ts
interface StoreAdapter {
  id: StoreId;               // 'epic' | 'steam' | 'gog' | 'prime'
  name: string;
  isLoggedIn(): Promise<boolean>;
  checkFreeGames(): Promise<FreeGame[]>;
  claim(game: FreeGame): Promise<ClaimResult>;
}
```

## Epic Games notes

- **Finding games** uses Epic's public promotions endpoint (no login needed), so it also works in background checks. Only offers that are 100% off *right now* count.
- **Claiming** opens Epic's checkout page for the offer in a visible WebView that shares your Epic session, then clicks the same buttons you would ("I agree", "Place order"). If Epic shows a captcha or verification, you complete it in that window.
- Because claiming needs a WebView, it only happens **while the app is open** (on launch and on **Check now**). Background checks only notify you that a free game is available.
- If Epic asks you to sign in again, the store is marked disconnected and you are asked to reconnect.
- The checkout URL and page heuristics are best-effort and will need maintenance when Epic changes its site.

## Steam notes

- **Finding games** reads Steam's public storefront feed (`featuredcategories`) and keeps items that are 100% off from a real price ("free to keep"). Free-to-play games and free weekends are ignored. Limitation: only promotions Steam features on its storefront are seen.
- **Claiming** opens the game's store page in the same visible WebView runner, handles the age gate, clicks **Add to Account**, then **Purchase for myself** and the final confirmation (accepting the agreement checkbox as you would). Like Epic, it only runs while the app is open.
- Steam page structure and button labels are heuristics written without live access and will need on-device verification and upkeep.

## GOG notes

- **Finding games** queries GOG's public catalog API for products discounted to exactly 0 from a real price (giveaways and 100% sales). That API is undocumented, so parsing is defensive and may need updates.
- **Claiming** opens the game's store page in the visible WebView runner and clicks **Add to library**, or **Add to cart** and then checkout, only while the app is open. Slugs are validated before building URLs.
- Page heuristics were written without live access and need on-device verification.

## Prime Gaming notes

- **Finding games:** Prime has no public offers API, so FreeHunt reads the "Free games" section of `gaming.amazon.com/home` as the signed-in user, through a hidden WebView. This only works **while the app is open**; background checks cannot see Prime offers (and send no notification for them).
- **Claiming** opens the offer page and clicks **Get game / Claim**, then confirms the button turned into "Claimed". Offers scraped from the page are validated (https, `gaming.amazon.com` only) before use.
- Out of scope for now: redeeming codes in linked stores (e.g. GOG/Epic/Legacy Games keys) and in-game loot.
- Selectors and button labels were written without live access and need on-device verification and upkeep.

## Troubleshooting

If a store does not connect or a claim fails, open **Settings > Diagnostics**, tap **Share log** and attach it to an issue. The log contains page paths (no query strings), outcomes, errors and, on timeouts, up to 15 visible button labels. It never contains passwords, but review it before sharing. Use **Clear log** afterwards.

## Privacy

- **No server.** There is no backend, no account, no analytics and no telemetry. The app talks only to the stores you connect.
- **No passwords.** You type credentials into the store's own page. The app never asks for, reads, captures or stores them.
- **Everything stays on your device.** Connection status, claim history and settings live in a local SQLite database; sessions live in the WebView's storage; notifications are local.
- Disconnecting a store removes it from FreeHunt's database. In this stage it does **not** clear the WebView's cookies; sign out on the store's site (or clear the app's data) to fully end the session.

## Project layout

```
src/
  app/          Expo Router screens (Home, Stores, History, Settings, connect/[storeId])
  components/   Reusable UI components
  db/           SQLite schema, migrations and repositories
  services/     Check runner, background scheduling, local notifications
  stores/       StoreAdapter interface, per-store adapters, claim scripts, login-detection config
__tests__/      Jest unit tests
```

## Running it

Requirements: Node.js 22+, and the [Expo Go](https://expo.dev/go) app or an Android/iOS emulator.

```bash
npm install
npm start
```

Scan the QR code with Expo Go, or press `a` (Android) / `i` (iOS) in the terminal.

Note: background checks use `expo-background-task`, which works best in a development build (`npx expo run:android` / `npx expo run:ios`) rather than Expo Go. The OS decides when background tasks actually run, so the configured interval is a minimum.

### Building

`eas.json` defines `development`, `preview` (Android APK) and `production` profiles. With the [EAS CLI](https://docs.expo.dev/eas/) installed and logged in to your own Expo account:

```bash
eas build --profile preview --platform android
```

The bundle identifier / package `com.freehunt.games` is a placeholder; change it in `app.json` before publishing.

### Scripts

| Command | What it does |
| --- | --- |
| `npm run typecheck` | TypeScript type check |
| `npm run lint` | ESLint (Expo config) |
| `npm test` | Jest unit tests |

CI (GitHub Actions) runs type check, lint and tests on every push and pull request.

## Roadmap

- [x] **Stage 1 – Foundation:** Expo + TypeScript scaffold, adapter interface and stubs, SQLite storage, WebView login flow, scheduling, notifications, CI.
- [x] **Epic Games:** free games lookup and WebView-based claiming (needs on-device verification).
- [x] **Steam:** free-to-keep promotions and WebView-based claiming (needs on-device verification).
- [x] **GOG:** giveaways lookup and WebView-based claiming (needs on-device verification).
- [x] **Prime Gaming:** monthly games discovery and WebView-based claiming (needs on-device verification; linked-store redemption not yet).
- [x] Session-expiry handling: a store whose session expired is flagged, you get a local notification, and the Stores tab shows **Reconnect**. Failed claims are not retried for 12 hours.
- [x] App icon, adaptive icon, splash screen and EAS build profiles.
- [x] Verification tooling: **Settings > Diagnostics** shows an on-device log (pages visited without query strings, outcomes, errors, and the visible button labels when a script times out) that can be shared to fix selectors; the connect screen has an **I'm signed in** fallback if login detection fails.
- [ ] On-device verification of all four stores (the main open item; use Diagnostics to report what failed).
- [ ] Store releases (Google Play / App Store) and linked-store redemption for Prime Gaming.

## Disclaimer

FreeHunt Games is an independent project and is not affiliated with Epic Games, Valve, GOG or Amazon. Automating a store's website may be restricted by its terms of service; you use this app at your own risk and with your own accounts.

## License

[GPL-3.0](LICENSE). Copyright © the FreeHunt Games contributors.
