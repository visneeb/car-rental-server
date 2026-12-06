export const likeContains = (s: string) => `%${s.replace(/[\\%_]/g, "\\$&")}%`;
