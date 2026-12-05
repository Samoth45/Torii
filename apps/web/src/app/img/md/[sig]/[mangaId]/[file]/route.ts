// MangaDex cover relay route (D-45): the logic lives in features/covers/cover-relay.ts.
import { serverEnv } from '../../../../../../config/env';
import { relayCover } from '../../../../../../features/covers/cover-relay';
import type { CoverRelayParams } from '../../../../../../features/covers/cover-relay';

export const GET = async (
  _request: Request,
  context: { params: Promise<CoverRelayParams> },
): Promise<Response> => {
  const env = serverEnv();
  return relayCover(await context.params, {
    imageProxySecret: env.IMAGE_PROXY_SECRET,
    userAgent: env.MANGADEX_USER_AGENT,
  });
};
