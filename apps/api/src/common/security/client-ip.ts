// Visitor IP (D-26, NFR-SEC-03): set by ProxySecretGuard from `x-client-ip` only when the proxy
// secret is valid. Undefined otherwise (cron, local calls without proxy): no limit by IP then.
const CLIENT_IP = Symbol('clientIp');

interface IpCarrier {
  [CLIENT_IP]?: string;
}

export const setClientIp = (request: object, ip: string): void => {
  (request as IpCarrier)[CLIENT_IP] = ip;
};

export const clientIpOf = (request: object): string | undefined =>
  (request as IpCarrier)[CLIENT_IP];
