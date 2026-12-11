// All keys share a Redis Cluster hash tag so the reservation is atomic on a single shard.
export const RESERVE_SCRIPT = `
local existing = redis.call('HGET', KEYS[3], ARGV[1])
if existing then return {'duplicate', existing} end
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[4]) then return {'global_limit', ''} end
if redis.call('ZCARD', KEYS[2]) >= tonumber(ARGV[5]) then return {'user_limit', ''} end
redis.call('ZADD', KEYS[1], ARGV[3], ARGV[2])
redis.call('ZADD', KEYS[2], ARGV[3], ARGV[2])
redis.call('HSET', KEYS[3], ARGV[1], ARGV[2])
return {'reserved', ARGV[2]}
`;
export const RELEASE_SCRIPT = `
local existing = redis.call('HGET', KEYS[3], ARGV[1])
if existing ~= ARGV[2] then return 0 end
redis.call('ZREM', KEYS[1], ARGV[2])
redis.call('ZREM', KEYS[2], ARGV[2])
redis.call('HDEL', KEYS[3], ARGV[1])
return 1
`;
const globalKey = 'resumelens:{analysis}:pending';
const mapKey = 'resumelens:{analysis}:fingerprints';
const userKey = (owner) => `resumelens:{analysis}:user:${owner}`;
export async function reserveAdmission(
  redis,
  { owner, fingerprint, jobId, userLimit, globalLimit, now = Date.now() }
) {
  const [status, id] = await redis.eval(
    RESERVE_SCRIPT,
    3,
    globalKey,
    userKey(owner),
    mapKey,
    fingerprint,
    jobId,
    now,
    globalLimit,
    userLimit
  );
  return { status, jobId: id || null };
}
export async function releaseAdmission(redis, { owner, fingerprint, jobId }) {
  return (
    (await redis.eval(RELEASE_SCRIPT, 3, globalKey, userKey(owner), mapKey, fingerprint, jobId)) ===
    1
  );
}
