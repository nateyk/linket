import {getCustomEchoAuthEndpoint} from '@common/http/echo-custom-auth-endpoint';
import {setEchoSocketId} from '@common/http/get-echo-socket-id';
import {getBootstrapData} from '@ui/bootstrap-data/bootstrap-data-store';
import EchoType, {EchoOptions} from 'laravel-echo';

let globalEcho: Promise<EchoType<'reverb' | 'pusher'>> | null = null;

export function bootEcho(): Promise<EchoType<'reverb' | 'pusher'> | undefined> {
  const config = getBootstrapData().settings.broadcasting;
  if (!config || config.driver === 'log' || config.driver === 'null') {
    return Promise.resolve(undefined);
  }

  // Subscribe immediately. Pusher establishes and re-establishes the transport
  // independently and automatically rejoins registered channels.
  globalEcho ??= createEcho().catch(error => {
    globalEcho = null;
    console.warn('Could not start realtime notifications.', error);
    throw error;
  });
  return globalEcho.catch(() => undefined);
}

async function createEcho(): Promise<EchoType<'pusher' | 'reverb'>> {
  const [{default: Echo}] = await Promise.all([
    import('laravel-echo'),
    import('pusher-js'),
  ]);
  const instance = new Echo({
    ...getCredentials(),
    authEndpoint: getCustomEchoAuthEndpoint() ?? 'broadcasting/auth',
    csrfToken: getBootstrapData().csrf_token,
  });

  if ('pusher' in instance.connector) {
    instance.connector.pusher.connection.bind('connected', (event: {socket_id: string}) => {
      setEchoSocketId(event.socket_id);
    });
  }

  return instance;
}

function getCredentials() {
  const config = getBootstrapData().settings.broadcasting;
  switch (config?.driver) {
    case 'pusher':
      return {
        broadcaster: 'pusher',
        key: config.key,
        cluster: config.cluster,
        forceTLS: true,
      } as EchoOptions<'pusher'>;
    case 'reverb':
      return {
        broadcaster: 'reverb',
        key: config.key,
        wsHost: config.host,
        wsPort: config.port,
        wssPort: config.port,
        forceTLS: (config.scheme ?? 'https') === 'https',
        enabledTransports: ['ws', 'wss'],
      } as EchoOptions<'reverb'>;
    case 'ably':
      return {
        broadcaster: 'pusher',
        key: config.key,
        cluster: 'any',
        wsHost: 'realtime-pusher.ably.io',
        wsPort: 443,
        disableStats: true,
        encrypted: true,
      } as EchoOptions<'pusher'>;
    default:
      return {
        broadcaster: 'pusher',
      } as EchoOptions<'pusher'>;
  }
}
