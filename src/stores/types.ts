export type StoreId = 'epic' | 'steam' | 'gog' | 'prime';

export interface FreeGame {
  /** Store-specific unique id of the offer. */
  id: string;
  storeId: StoreId;
  title: string;
  /** Public store page of the game. */
  url: string;
  /** ISO date when the free offer ends, if known. */
  endsAt?: string;
  /** Store-specific data needed to claim (e.g. Epic namespace / offer id). */
  meta?: Record<string, string>;
}

export type ClaimStatus =
  | 'claimed'
  | 'already_owned'
  | 'failed'
  | 'not_implemented'
  /** Claiming needs the app open (it drives a WebView); not possible from a background task. */
  | 'requires_app';

export interface ClaimResult {
  game: FreeGame;
  status: ClaimStatus;
  message?: string;
}

/**
 * Common contract every store integration implements.
 * Adapters never see passwords: they act through the session the user
 * created in the in-app WebView.
 */
export interface StoreAdapter {
  readonly id: StoreId;
  readonly name: string;
  /** Whether the user has connected (logged into) this store. */
  isLoggedIn(): Promise<boolean>;
  /** Lists the games currently free on the store. */
  checkFreeGames(): Promise<FreeGame[]>;
  /** Claims one game using the user's session. */
  claim(game: FreeGame): Promise<ClaimResult>;
}

/** Lets adapters read connection state without depending on the database directly. */
export interface AccountStatusSource {
  isConnected(storeId: StoreId): Promise<boolean>;
}

/** Outcome reported by the script injected into a claim WebView. */
export interface WebClaimOutcome {
  /** `discovered` is used by pages that list offers instead of claiming one. */
  status: 'claimed' | 'already_owned' | 'login_required' | 'failed' | 'discovered';
  message?: string;
  /** Payload for `discovered` (untrusted: validate before use). */
  data?: unknown;
}

export interface WebClaimRequest {
  /** Page to open (official store URL). */
  url: string;
  /** JavaScript injected into the page; it must post a JSON `WebClaimOutcome` string. */
  script: string;
  /** Shown to the user while the claim runs. */
  title: string;
  timeoutMs?: number;
  /** Run without showing the WebView (only for read-only discovery; the user can't interact). */
  hidden?: boolean;
  /** Store this request belongs to (used for diagnostics). */
  storeId?: StoreId;
}

/**
 * Runs a claim inside a visible WebView that shares the user's login session.
 * Only available while the app is in the foreground.
 */
export interface WebClaimRunner {
  run(request: WebClaimRequest): Promise<WebClaimOutcome>;
}

export interface AdapterDeps {
  claimRunner?: WebClaimRunner;
  /** Called when a store reports the session is no longer valid. */
  onSessionExpired?: (storeId: StoreId) => Promise<void>;
  /** Injectable for tests. */
  fetchImpl?: typeof fetch;
  now?: () => Date;
}
