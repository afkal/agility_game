// The signed-in player's id, kept on the device. The calendar and the new
// game share it, so a player signed in to one is signed in to the other.

const PLAYER_STORAGE = 'agility-camp.player';

export function storedPlayerId(): string | null {
  try {
    return localStorage.getItem(PLAYER_STORAGE);
  } catch {
    return null;
  }
}

export function storePlayerId(id: string | null): void {
  try {
    if (id) localStorage.setItem(PLAYER_STORAGE, id);
    else localStorage.removeItem(PLAYER_STORAGE);
  } catch {
    // Private browsing: the player is asked again next time.
  }
}
