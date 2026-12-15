/**
 * The status our model-list routes answer with when RAGdoll's call to an AI provider failed.
 *
 * session-expiry.ts logs the user out on any 401 from our /api/* routes. These routes have
 * already checked the user's session, so a 401 or 403 from RAGdoll here means the provider
 * (OpenAI, Gemini, IDUN) rejected the API key, not that the user is logged out. Older RAGdoll
 * versions passed the provider's 401 straight on. Answer 502 instead, with the provider's
 * message, which the model selectors show under the key.
 */
export function providerErrorStatus(upstreamStatus: number): number {
  return upstreamStatus === 401 || upstreamStatus === 403 ? 502 : upstreamStatus;
}
