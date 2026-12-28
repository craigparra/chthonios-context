// Tests the Groovy expressions eval puts on the server, outside the server: the Statement CRD's advice
// (default/CustomResourceDefinitions/Statement.yaml) and the Assessment index policy
// (deploy/eval/assessment-index-policy.yaml). Each expression is evaluated with `body`
// bound to a resource, as chthonios binds it. Exits 1 on any failure.
//   groovy tools/test-eval-expressions.groovy

import groovy.yaml.YamlSlurper

def failures = 0
def check = { String label, boolean ok -> println((ok ? 'PASS' : 'FAIL') + ': ' + label); if (!ok) failures++ }
def run = { String expr, Object body -> new GroovyShell(new Binding([body: body])).evaluate(expr) }
def throwsIAE = { Closure c -> try { c(); false } catch (IllegalArgumentException e) { true } }

def ref = { String api, String ns, String kind, String name -> [apiVersion: api, namespace: ns, kind: kind, name: name] }
def stmt = { subject, predicate, object -> [apiVersion: 'context.chthonios.org/v1', kind: 'Statement',
                                            metadata: [name: 't', namespace: 'acme'], spec: [subject: subject, predicate: predicate, object: object]] }
def EV = 'eval.chthonios.org/v1', CTX = 'context.chthonios.org/v1', OWL = 'owl.chthonios.org/v1'
def supports = ref(OWL, 'eval', 'ObjectProperty', 'supports')
def evidence = ref(EV, 'acme', 'Evidence', 'alice-ev-1')
def target = ref(CTX, 'acme', 'Statement', 'alice-rdf-type-foaf-Person')

// The Statement CRD's advice
def crd = new YamlSlurper().parse(new File('default/CustomResourceDefinitions/Statement.yaml'))
def advice = crd.spec.advice ?: []
check('Statement CRD: the first advice entry is before create and update (the link check)', advice.size() >= 1 && advice[0].advice == 'before' && advice[0].verbs as Set == ['create', 'update'] as Set)
check('Statement CRD: the second advice entry sends similar and rescore to the eval deployment', advice.size() == 2 && advice[1].advice == 'before' && advice[1].verbs as Set == ['similar', 'rescore'] as Set && advice[1].actions[0].uri == 'direct:eval-statement-verbs?block=false')
def expr = advice ? advice[0].actions[0].expression : null
check('the advice action is an inline groovy expression', expr?.lang == 'groovy' && expr?.expression)
if (expr?.expression) {
    def e = expr.expression
    def plain = stmt(ref('foaf.chthonios.org/v1', 'acme', 'Person', 'alice'), ref('rdf.chthonios.org/v1', 'foaf', 'Property', 'name'), 'Alice')
    check('a plain Statement passes unchanged', run(e, plain).is(plain))
    def freeText = stmt(ref('foaf.chthonios.org/v1', 'acme', 'Person', 'alice'), 'likes', 'tea')
    check('a free-text predicate passes', run(e, freeText).is(freeText))
    def link = stmt(evidence, supports, target)
    check('evidence supporting a Statement passes', run(e, link).is(link))
    check('evidence refuting evidence passes', run(e, stmt(evidence, ref(OWL, 'eval', 'ObjectProperty', 'refutes'), ref(EV, 'acme', 'Evidence', 'e2'))) != null)
    check('an eval link whose subject is not Evidence is rejected', throwsIAE { run(e, stmt(ref('foaf.chthonios.org/v1', 'acme', 'Person', 'alice'), supports, target)) })
    check('an eval link whose object is a literal is rejected', throwsIAE { run(e, stmt(evidence, supports, 'yes')) })
    check('an eval link whose object has no apiVersion is rejected', throwsIAE { run(e, stmt(evidence, supports, [namespace: 'acme', kind: 'Statement', name: 't'])) })
    check('an eval link to a Statement in the wrong API group is rejected', throwsIAE { run(e, stmt(evidence, supports, ref('rdf.chthonios.org/v1', 'acme', 'Statement', 't'))) })
    check('an eval link whose object is a Person is rejected', throwsIAE { run(e, stmt(evidence, supports, ref('foaf.chthonios.org/v1', 'acme', 'Person', 'alice'))) })
    def other = stmt(evidence, ref(OWL, 'eval', 'ObjectProperty', 'quote'), 'x')
    check('another eval predicate passes', run(e, other).is(other))
}

// The Assessment index policy
def policy = new YamlSlurper().parse(new File('deploy/eval/assessment-index-policy.yaml'))
check('the policy indexes eval.chthonios.org/v1 Assessment', policy.metadata.name == 'eval-chthonios-org-v1-Assessment' && policy.spec.apiVersion == EV)
def cols = policy.spec.items.collectEntries { [(it.name): it] }
def expected = [assesses: 's0', gate: 's1', score: 'f0', fidelity: 'f1', veracity: 'f2', margin: 'f3',
                supportSources: 'i0', refuteSources: 'i1', depth: 'i2', dependents: 'i3']
check('columns: ' + expected, expected.every { k, v -> cols[k]?.column == v })
def assessment = [apiVersion: EV, kind: 'Assessment', metadata: [name: 't-assessment', namespace: 'acme'], spec: [eval: [
    assesses: target, gate: ref('skos.chthonios.org/v1', 'eval', 'Concept', 'auto-accepted'),
    score: 0.83, fidelity: [value: '0.9', datatype: 'xsd:decimal'], veracity: 0.4, margin: -0.25,
    supportSources: 3, refuteSources: 0, depth: 2, dependents: 7]]]
def val = { String n -> cols[n] ? run(cols[n].expression.expression, assessment) : null }
check('assesses is the Statement index key', val('assesses') == 'context.chthonios.org/v1/acme/Statement/alice-rdf-type-foaf-Person')
check('gate is the concept index key', val('gate') == 'skos.chthonios.org/v1/eval/Concept/auto-accepted')
check('score is a Double', val('score') instanceof Double && val('score') == 0.83d)
check('a typed literal score is read from its value', val('fidelity') == 0.9d)
check('a negative margin survives', val('margin') == -0.25d)
check('counts are Longs', val('supportSources') == 3L && val('refuteSources') == 0L && val('depth') == 2L && val('dependents') == 7L)
def empty = [apiVersion: EV, kind: 'Assessment', metadata: [name: 'x'], spec: [:]]
check('an empty Assessment indexes nulls', cols.values().every { run(it.expression.expression, empty) == null })

// The Route (deploy/eval/routes.yaml.tmpl), rendered for the full stack: structure only; the routes run in chthonios.
// deploy/eval/test_render.py checks the standalone rendering.
def routeText = ['deploy/eval/render.sh', 'deploy/eval/full.env'].execute().text
def routeDocs = routeText.split(/(?m)^---\s*$/).findAll { it.trim() && !it.readLines().every { l -> l.trim().startsWith('#') || !l.trim() } }.collect { new YamlSlurper().parseText(it) }
def defs = routeDocs.collect { it.spec.definition[0].route }
check('three iac Routes in eval, one Camel route each, spec.id the route id', routeDocs.size() == 3 && routeDocs.every { it.kind == 'Route' && it.metadata.namespace == 'eval' && it.spec.definition.size() == 1 && it.spec.id == it.spec.definition[0].route.id })
check('the topic consumer is leader-elected (master:)', defs[0].from.uri.startsWith('master:') && defs[0].from.uri.contains('PRIVILEGED.TOPIC.SERVICE.IAC.V1.EVENT'))
check('eval links are told by supports and refutes, and no filter names a score or a status', routeText.readLines().findAll { it.contains('simple:') }.with { f -> f.any { it.contains('(supports|refutes)') } && !f.any { it.contains('score') || it.contains('status') } })
check('the topic has exactly one consumer per node (concurrentConsumers=1&maxConcurrentConsumers=1)', defs[0].from.uri.contains('concurrentConsumers=1&maxConcurrentConsumers=1'))
check('the queue has bounded consumers', (defs[1].from.uri =~ /maxConcurrentConsumers=[1-4]\b/).find())
check('the queue is not transacted (no redelivery storms; the rescore verb repairs)', !defs[1].from.uri.contains('transacted'))
def simples = []; routeText.eachMatch(/simple: "([^"\n]*(?:\\"[^"\n]*)*)"/) { m -> simples << m[1] }
check('each filter has a single condition (no && or ||)', simples && simples.every { !it.contains('&&') && !it.contains('||') })
check('only writes are forwarded (chthonios also publishes list and get events)', routeText.contains('${header[x-chth-iac-event-verb]} in \'create,update,patch,delete\''))
check('IAM headers are removed before the queue', routeText.contains('x-chth-iam*'))
check('the verbs route goes to the service\'s /verbs', defs[2].from.uri == 'direct:eval-statement-verbs' && routeText.contains('/verbs?httpMethod=POST&bridgeEndpoint=true'))
check('the service URI is a site property with a local default', routeText.contains('{{chthonios.eval.uri:http://localhost:8000}}/events'))

println(failures ? "${failures} failed" : 'all passed')
System.exit(failures ? 1 : 0)
