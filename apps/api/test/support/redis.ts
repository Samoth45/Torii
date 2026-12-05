// Redis for integration tests (T-105, D-23): a Redis container behind serverless-redis-http, which
// emulates the Upstash REST API used in production. Same images as docker-compose.yml.
import { GenericContainer, Network, Wait } from 'testcontainers';

export const REDIS_IMAGE = 'redis:8.12.1';
export const REDIS_HTTP_IMAGE = 'hiett/serverless-redis-http:0.0.10';

export interface TestRedis {
  /** Values for UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN. */
  readonly url: string;
  readonly token: string;
  stop(): Promise<void>;
}

/** Starts an empty Redis and its REST proxy. Call in beforeAll, stop in afterAll. */
export const startTestRedis = async (): Promise<TestRedis> => {
  const token = 'test-redis-token';
  const network = await new Network().start();
  const redis = await new GenericContainer(REDIS_IMAGE)
    .withNetwork(network)
    .withNetworkAliases('redis')
    .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
    .start();
  const http = await new GenericContainer(REDIS_HTTP_IMAGE)
    .withNetwork(network)
    .withEnvironment({
      SRH_MODE: 'env',
      SRH_TOKEN: token,
      SRH_CONNECTION_STRING: 'redis://redis:6379',
    })
    .withExposedPorts(80)
    .withWaitStrategy(Wait.forListeningPorts())
    .start();
  return {
    url: `http://${http.getHost()}:${http.getMappedPort(80)}`,
    token,
    stop: async () => {
      await http.stop();
      await redis.stop();
      await network.stop();
    },
  };
};
