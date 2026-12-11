import Pusher from 'pusher-js';
import { createApi } from './api.js';
import { createAuthService } from './firebase.js';

export function createServices(config) {
  const auth = createAuthService(config);
  const api = createApi({ getToken: auth.getToken });
  const { key, cluster, host, port } = config.pusher;

  const createRealtime = () =>
    new Pusher(key, {
      cluster,
      disableStats: true,
      ...(host && { wsHost: host, wsPort: port, forceTLS: false, enabledTransports: ['ws'] }),
      channelAuthorization: {
        customHandler: (params, callback) =>
          api.authorizeChannel(params).then(
            (data) => callback(null, data),
            (error) => callback(error, null)
          )
      }
    });

  return { auth, api, createRealtime };
}
