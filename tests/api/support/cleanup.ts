// A Vitest setup file, so the release runs for every spec in the suite — including specs
// added later — without each of them having to remember a hook of its own.
import { afterAll } from 'vitest';

import { releaseCreatedBookings } from './client';

afterAll(releaseCreatedBookings);
