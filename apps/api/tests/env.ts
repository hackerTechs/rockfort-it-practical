// Runs before any module import — set a deterministic test environment.
process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = 'test-access-secret';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret';
process.env.JWT_ACCESS_TTL = '15m';
process.env.JWT_REFRESH_TTL = '7d';
process.env.BCRYPT_ROUNDS = '4'; // fast hashing in tests
process.env.MONGO_DB_NAME = 'rockfort_test';
delete process.env.REDIS_URL; // cache no-ops in tests
