// The real 'server-only' package throws when imported outside a React Server context,
// which is exactly right in the app and exactly wrong in unit tests. Vitest aliases the
// import here (see vitest.config.mts) so server modules stay importable from tests.
export {};
