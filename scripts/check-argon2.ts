// Proves the prebuilt argon2 bindings load and work inside the image. There is
// deliberately no bcrypt fallback (it would truncate at 72 bytes and silently change the
// 8-72 character password rule for cyrillic), so a broken binding is a blocker, not a
// warning. Runs as `docker compose run --rm migrate npm run check:argon2`.
import { hash, verify } from '@node-rs/argon2';

// Cyrillic on purpose: multi-byte passwords are exactly what a fallback would mangle.
const PASSWORD = 'перевірка-argon2-в-образі';

async function main(): Promise<void> {
  const digest = await hash(PASSWORD);
  if (!digest.startsWith('$argon2id$')) {
    throw new Error(`expected an argon2id digest, got ${digest.slice(0, 12)}`);
  }
  if (!(await verify(digest, PASSWORD))) {
    throw new Error('digest does not verify against the original password');
  }
  if (await verify(digest, 'не-той-пароль')) {
    throw new Error('digest verified against a wrong password');
  }
  console.log('argon2 ok: argon2id digest created and verified');
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
