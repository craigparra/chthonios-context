# Deployment

Run Chthonios and the eval service together, with Docker Compose or minikube. Chthonios is published on a port. Eval is
reachable only from Chthonios, because it has no authentication of its own.

```text
you ──> Chthonios :8080 ──> eval:8000
          ^                    │
          └────────────────────┘  reads evidence, writes assessments
```

These files build eval from this repository. To run published images instead, use the
[installer's `compose` command](../installer/README.md#if-you-have-no-server).

To run a public canary of Chthonios alone, see [the canary on Cloudflare](cloudflare/README.md).

> **Development only.** The `standalone` profile has public passwords, no roles and in-memory topics.

## Docker Compose

From the repository root, start both services, then load the pack and connect eval.

```bash
docker compose -f deploy/compose.yml up -d --build
BASE=http://localhost:8080/iac
until curl -fs -o /dev/null "$BASE/namespaces/default/ApiGroup/iac.chthonios.org?apiVersion=iac.chthonios.org/v1"; do sleep 2; done
npx @chthonios/context@next install --server "$BASE" --eval standalone
```

| Variable | Default | Sets |
|----------|---------|------|
| `CHTHONIOS_TAG` | `unstable` | The tag of the `chthonios/chthonios` image |
| `CHTHONIOS_PORT` | `8080` | The published port |
| `CHTHONIOS_PROFILES` | `standalone` | The Spring profiles |
| `CHTHONIOS_JAVA_OPTS` | `-Xmx1g` | Java options for Chthonios. 1 GB of heap holds the pack and a small corpus |
| `EVAL_TAG` | `dev` | The tag given to the eval image |
| `EVAL_DEBOUNCE_SECONDS` | `2` | How long eval waits for more evidence before it scores |
| `EVAL_CHECK_DEBOUNCE_SECONDS` | `30` | How long eval waits for more verdicts, or Statements with a claim, before it rescores their namespace |

To reach eval directly while debugging, add the development file. It publishes `127.0.0.1:8000`.

```bash
docker compose -f deploy/compose.yml -f deploy/compose.dev.yml up -d --build
```

## minikube

```bash
minikube image build -t chthonios/context-eval:dev services/eval
kubectl apply -k deploy/k8s
kubectl -n chthonios-context port-forward svc/chthonios 8080:8080
```

Leave the last command running. In a second terminal, load the pack.

```bash
npx @chthonios/context@next install --server http://localhost:8080/iac --eval standalone
```

## Upgrade eval

[Upgrade the pack](../installer/README.md#before-you-upgrade) before you replace the eval image. Eval's method 3.0.0
writes `evidenceGate` and new figures. With an older pack, Chthonios refuses the whole write, and the gate with it.

The Routes must be applied again too. With older ones, eval doesn't hear of a changed Statement, and a claim can stay accepted
after its check is out of date. The installer's `upgrade` applies them if the server's eval setting is `standalone` or `full`.
Otherwise, [run the script](#connect-eval-without-the-installer).

Going back to eval 0.1.8 accepts every claim that the checks hold back, once it is rescored, and removes `evidenceGate`. After you
return to method 3.0.0 and rescore, claims that failed their check are held back again. Claims that were never checked stay
accepted, so have the corpus checked after you return.

## Connect eval without the installer

On a server that was [loaded by hand](../docs/load-by-hand.md), this script applies the Routes and the index policy for
assessments. It needs `envsubst`, which is part of GNU gettext.

```bash
deploy/apply-eval.sh http://localhost:8080/iac deploy/eval/standalone.env
```

Use `full.env` instead on a stack with a message broker, and set `chthonios.eval.uri` on Chthonios to eval's URL.

The script deletes each Route and creates it again. Updating a Route that consumes the event topic holds up the topic
for about 45 seconds.

## The Routes

| Route | Does |
|-------|------|
| `eval/evidence-topic` | Takes evidence links, verdicts and Statements with a claim from the event topic and puts them on a queue |
| `eval/evidence-forward` | Sends each one to eval |
| `eval/statement-verbs` | Sends the `similar` and `rescore` verbs to eval and returns the reply |

They come from one template, `eval/routes.yaml.tmpl`. An env file fills in three values.

| Variable | `standalone.env` | `full.env` |
|----------|------------------|------------|
| `EVAL_TOPIC_URI` | In-process topic, `disruptor:` | JMS topic, read by one elected instance |
| `EVAL_QUEUE_URI` | In-process queue, `seda:` | JMS queue |
| `EVAL_URI` | `http://eval:8000` | The property `chthonios.eval.uri` |

If you write an env file or change the template, keep these properties.

- **One topic consumer.** Each consumer gets its own copy of every event.
- **Writes only.** Chthonios also publishes `list` and `get` events. Forwarding those makes eval react to its own reads.
- **Evidence links, verdicts and Statements with a claim only.** The Route forwards `context.chthonios.org/v1` Statements whose
  predicate is `eval:supports` or `eval:refutes`, or whose text has `"context.chthonios.org/claim"`, and
  `eval.chthonios.org/v1` `Verdict`s. This can let too much through, such as a status that has a claim. Eval decides, and
  ignores every status, so it never reacts to its own writes.
- **No identity headers.** The Route removes `x-chth-iam*` before the queue.
- **`spec.id` equals the route's `id`.** Chthonios uses it to replace and remove the route.

## Test

```bash
.venv/bin/python -I deploy/eval/test_render.py
groovy tools/test-eval-expressions.groovy
```

These run offline. For an end-to-end test, start a fresh Compose project, load the pack with `--eval standalone`, then
give the script the server and the project's name.

```bash
deploy/e2e.sh http://localhost:8080/iac deploy
```

It loads `eval/examples/alice.yaml` into the `eval-demo` namespace and checks the scores, the verbs and the event flow.

## Files

| File | Contents |
|------|----------|
| `compose.yml`, `compose.dev.yml` | The Compose project, and the port for debugging |
| `k8s/` | The minikube manifests |
| `eval/routes.yaml.tmpl` | The Route template |
| `eval/render.sh <env-file>` | Prints the Routes for a deployment |
| `eval/assessment-index-policy.yaml` | What is indexed on an `Assessment` |
| `apply-eval.sh <server> <env-file>` | Applies the Routes and the index policy |
| `e2e.sh <server> <project>` | The end-to-end test |
