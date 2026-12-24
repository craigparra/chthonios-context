# The public canary on Cloudflare

This Worker serves [chth-canary.chthonios.org](https://chth-canary.chthonios.org). It serves the context reader's files itself,
and passes `/iac` and `/iam` to one Chthonios container. The container has no address of its own and no internet access.

- It sleeps after 10 minutes without a request. **Everything written to it is then lost.**
- The next request wakes it, and waits up to 90 seconds.
- Anyone may read. Only the passphrase can write.

## Before you begin

You need Docker, Node.js 22, `htpasswd`, `openssl` and a Cloudflare account with Workers Paid. The repositories `chthonios` and
`chthonios-context-ui` sit beside this one.

1. Sign in: `npx wrangler login`.
2. Build the image, in `chthonios`:

   ```bash
   mvn package -DskipTests -pl deployment-chth-canary -am
   deployment-chth-canary/build-primed.sh --platform linux/amd64 chthonios/chthonios-canary:amd64
   ```

3. Build the reader, in `chthonios-context-ui`: `npm ci && npm run build`.

## Deploy

Run these here, in `deploy/cloudflare`. The first makes the secrets, once, in a file that only you can read.

```bash
./secrets.sh
npm ci && npx wrangler deploy --secrets-file ~/.local/share/chth-canary/secrets.json
```

The first deploy also creates the DNS record, and the container can take a few minutes to become available. Then check it from
outside, in `chthonios`:

```bash
deployment-chth-canary/smoke.sh https://chth-canary.chthonios.org
```

## Look after it

| To | Run |
|---|---|
| Update it | Build the image and the reader again, then deploy again |
| Replace the secrets | `./secrets.sh --replace`, then deploy again. The next request replaces the running server, and what was written to it is lost |
| Read its log | `npx wrangler tail`, or the Worker's page in Cloudflare's dashboard for the container's own log |
| Take it down | `npx wrangler delete` |

To write to it, send the passphrase without putting it on a command line:

```bash
jq -r '"header = \"x-chth-iam-passphrase: \(.CHTHONIOS_PASSPHRASE)\""' ~/.local/share/chth-canary/secrets.json |
  curl -K - -H 'Content-Type: application/yaml' --data-binary @resource.yaml https://chth-canary.chthonios.org/iac/resources
```

> **Don't use `wrangler tail --format json`.** It prints each request's headers, and so the passphrase. For the same reason,
> leave `invocation_logs` off in `wrangler.jsonc`.

## Limits

Each visitor may make 300 requests a minute, and 10 that offer a credential or could write. An IPv6 visitor is counted by
network. A request ends after 60 seconds. Cloudflare counts them approximately, and
separately in each of its locations. A body may be 2 MB and an upload 20 MB.

## Test

`npm test` checks what the Worker decides. To run it all locally, put values for the five names in
[route.js](src/route.js) in `.dev.vars`, which Git ignores, with `CHTHONIOS_BASE_URL=http://127.0.0.1:8787`. Then run
`npx wrangler dev`, and `smoke.sh http://127.0.0.1:8787`.
