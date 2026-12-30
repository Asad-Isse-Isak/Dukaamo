function isLoopbackHost(host: string): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(host);
}

function isLocalNetworkHost(host: string): boolean {
  if (isLoopbackHost(host) || host.endsWith('.local')) return true;
  const octets = host.split('.').map(Number);
  if (
    octets.length !== 4 ||
    octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)
  ) {
    return false;
  }
  return (
    octets[0] === 10 ||
    (octets[0] === 192 && octets[1] === 168) ||
    (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
  );
}

export function resolveMobileApiOrigin(
  configuredApiUrl: string | undefined,
  metroHostUri: string | undefined,
  platform: string,
): string {
  const metroHost = metroHostUri ? new URL(`http://${metroHostUri}`).hostname : null;
  const expoHost = metroHost && isLocalNetworkHost(metroHost) ? metroHost : null;

  if (configuredApiUrl) {
    const apiUrl = new URL(configuredApiUrl);
    if (isLoopbackHost(apiUrl.hostname) && expoHost && !isLoopbackHost(expoHost)) {
      apiUrl.hostname = expoHost;
    } else if (isLoopbackHost(apiUrl.hostname) && platform === 'android') {
      apiUrl.hostname = '10.0.2.2';
    }
    apiUrl.pathname = apiUrl.pathname.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
    return apiUrl.toString().replace(/\/$/, '');
  }

  const host =
    expoHost && !(platform === 'android' && isLoopbackHost(expoHost))
      ? expoHost
      : platform === 'android'
        ? '10.0.2.2'
        : 'localhost';
  return `http://${host}:4000`;
}
