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
}

export type ClaimStatus = 'claimed' | 'already_owned' | 'failed' | 'not_implemented';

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
