import crypto from 'node:crypto';
import { createClient } from 'redis';

const CHANNEL_PREFIX = 'krikbuzz:match:';
const LEADER_KEY_PREFIX = 'krikbuzz:sim:leader:';

export class RedisFanoutBus {
  constructor({ redisUrl, instanceId = crypto.randomUUID() }) {
    this.redisUrl = redisUrl;
    this.instanceId = instanceId;
    this.pub = createClient({ url: redisUrl });
    this.sub = createClient({ url: redisUrl });
    this.connected = false;
  }

  async connect(onMatchEvent) {
    if (this.connected) return;
    await this.pub.connect();
    await this.sub.connect();
    await this.sub.pSubscribe(`${CHANNEL_PREFIX}*`, (rawMessage, channel) => {
      try {
        const matchId = channel.slice(CHANNEL_PREFIX.length);
        const payload = JSON.parse(rawMessage);
        onMatchEvent(matchId, payload);
      } catch (err) {
        console.error('Redis fan-out parse error:', err);
      }
    });
    this.connected = true;
  }

  async publish(matchId, payload) {
    if (!this.connected) return;
    await this.pub.publish(`${CHANNEL_PREFIX}${matchId}`, JSON.stringify(payload));
  }

  async tryAcquireOrRenewLeader(matchId = 'demo', ttlMs = 6000) {
    if (!this.connected) return true;
    const key = `${LEADER_KEY_PREFIX}${matchId}`;
    // Attempt atomic NX lock first
    const acquired = await this.pub.set(key, this.instanceId, { NX: true, PX: ttlMs });
    if (acquired === 'OK') return true;

    // If we already hold the lock, renew its TTL
    const current = await this.pub.get(key);
    if (current === this.instanceId) {
      await this.pub.pExpire(key, ttlMs);
      return true;
    }
    return false;
  }

  async close() {
    if (!this.connected) return;
    this.connected = false;
    try {
      await this.sub.pUnsubscribe(`${CHANNEL_PREFIX}*`);
    } catch {
      // ignore
    }
    await Promise.allSettled([this.pub.quit(), this.sub.quit()]);
  }
}
