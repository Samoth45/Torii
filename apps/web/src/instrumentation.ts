// Runs once when the server starts: a missing or invalid variable stops it (specs 9.1).
export const register = async (): Promise<void> => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { serverEnv } = await import('./config/env');
  serverEnv();
};
