export const flush = (): Promise<void> => new Promise((resolve) => queueMicrotask(resolve));
