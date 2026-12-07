# The eval deployment

chthonios and the eval service run together on a private network. chthonios is published. Eval is reached only by chthonios, as `http://eval:8000`, and agents reach it only through chthonios: the Route forwards evidence links to it, and the Statement kind's extended verbs `similar` and `rescore` are advised to it.

| | |
|---|---|
| `compose.yml` | chthonios (`craigparra/chthonios:${CHTHONIOS_TAG:-unstable}`, profile `standalone`, port `${CHTHONIOS_PORT:-8080}`) and eval (built from `services/eval`, `chthonios/context-eval:${EVAL_TAG:-dev}`), with no eval port |
| `compose.dev.yml` | Development only: adds `127.0.0.1:8000` for eval, for debugging |
| `k8s/` | The same for minikube, as a kustomization. Both Services are ClusterIP |
| `eval/routes.yaml.tmpl` | The Routes `eval/evidence-topic`, `evidence-forward` and `statement-verbs`, a template. A deployed Route is fixed and can't know the architecture it runs in, so it's rendered for each deployment. One Camel route per Route resource, with `spec.id` its route's id: chthonios finds, replaces and removes a Route's Camel route by `spec.id` |
| `eval/standalone.env`, `eval/full.env` | The renderings' variables: `EVAL_TOPIC_URI`, `EVAL_QUEUE_URI`, `EVAL_URI`. Standalone uses the image's in-process topic (`disruptor:`) and queue (`seda:`); the full stack a leader-elected JMS topic consumer, a JMS queue and the property `chthonios.eval.uri` |
| `eval/render.sh` | `render.sh <env-file>`: the rendered Route on stdout (`envsubst` of the three variables only) |
| `eval/assessment-index-policy.yaml` | The index policy of eval's Assessments (score, gate, ...) |
| `apply-eval.sh` | `apply-eval.sh <base> <env-file>`: renders the Route and applies it with the policy |
| `e2e.sh` | The end-to-end check on a fresh standalone deployment |

## Compose

```zsh
docker compose -f deploy/compose.yml up -d --build
# load the context pack into http://localhost:8080/iac (AGENTS.md), then:
deploy/apply-eval.sh http://localhost:8080/iac deploy/eval/standalone.env
```

## Minikube

```zsh
minikube image build -t chthonios/context-eval:dev services/eval
kubectl apply -k deploy/k8s
kubectl -n chthonios-context port-forward svc/chthonios 8080:8080
# load the context pack, then the same apply-eval.sh with standalone.env
```

Every rendering keeps the event path's safeguards: one topic consumer, writes only (`create,update,patch,delete`), only `context.chthonios.org/v1` Statements whose predicate is `eval:supports` or `eval:refutes`, and no `x-chth-iam*` headers past the topic.
