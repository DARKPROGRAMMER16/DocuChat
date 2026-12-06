// FRD §7: generic texts for failures that don't come with a server message. Shared by the API
// client and the auth error mapping (kept here so neither imports the other).
export const API_MESSAGES = {
  network: "Can't reach the server. Check your connection.",
  internal: "Something went wrong. Please try again.",
  // FRD §3.5 server waking banner.
  waking: "Waking up the server, this can take up to a minute…",
} as const;
