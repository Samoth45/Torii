// Signed-in user of the request: set by SessionGuard (T-502), read by the rate limit (specs 4.4)
// and `@CurrentUser()`. Undefined for a guest.
const CURRENT_USER_ID = Symbol('currentUserId');

interface UserCarrier {
  [CURRENT_USER_ID]?: string;
}

export const setCurrentUserId = (request: object, userId: string): void => {
  (request as UserCarrier)[CURRENT_USER_ID] = userId;
};

export const currentUserIdOf = (request: object): string | undefined =>
  (request as UserCarrier)[CURRENT_USER_ID];
