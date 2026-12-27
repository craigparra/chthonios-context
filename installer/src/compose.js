// The compose file `chthonios-context compose` prints. Mirrors deploy/compose.yml, with images instead of a build.
import { stringify } from 'yaml';

export function composeFile({ serverImage, evalImage, eval: withEval = false, port = 8080 }) {
  const services = {
    chthonios: {
      image: serverImage,
      environment: {
        SPRING_PROFILES_ACTIVE: 'standalone',
        CHTHONIOS_SERVICE_IAC_DOCUMENT_STORES_DEFAULT_MAX_SIZE: '20000000',
        // Without a limit, Java may take a quarter of Docker's memory for its heap.
        JAVA_OPTS: '-Xmx1g',
      },
      ports: [`${port}:8080`],
      networks: ['context'],
    },
  };
  if (withEval) {
    services.eval = {
      image: evalImage,
      environment: { CHTHONIOS_BASE: 'http://chthonios:8080/iac' },
      depends_on: ['chthonios'],
      networks: ['context'],
      restart: 'unless-stopped',
      stop_grace_period: '60s',
    };
  }
  return stringify({ services, networks: { context: {} } });
}
