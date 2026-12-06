// TRD §11 query keys.
export const queryKeys = {
  documents: ["documents"] as const,
  document: (id: string) => ["document", id] as const,
  messages: (id: string) => ["messages", id] as const,
  usage: ["usage"] as const,
};
