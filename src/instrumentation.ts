// Runs once when the server boots: a container with a broken environment must die at
// start with the offending variable named, not on the first request.
export async function register(): Promise<void> {
  // `next build` needs no runtime environment — only the started server does.
  if (process.env.NEXT_PHASE === 'phase-production-build') {
    return;
  }
  if (process.env.NEXT_RUNTIME !== 'nodejs') {
    return;
  }
  const { env } = await import('./server/env');
  env();
}
