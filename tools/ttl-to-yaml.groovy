#!/usr/bin/env groovy
/*
 * Converts an RDF vocabulary in Turtle into chthonios Resource and Statement documents.
 *
 *   groovy tools/ttl-to-yaml.groovy <namespace> <out-dir> <vocabulary.ttl> [typed.yaml ...]
 *   groovy tools/ttl-to-yaml.groovy rdf rdf rdf/index.ttl \
 *       rdfs/classes.yaml rdfs/properties.yaml rdfs/instances.yaml rdf/classes.yaml rdf/properties.yaml rdf/instances.yaml
 *
 * Needs Apache Jena's riot on the PATH. riot parses the Turtle into N-Triples (one triple per line,
 * absolute IRIs), so this script never has to parse Turtle itself.
 *
 * Writes:
 *   <out-dir>/resources.yaml   one Resource (iac.chthonios.org/v1) per subject, its triples grouped by
 *                              predicate prefix: spec.<prefix>.<local>. rdf:type is spec.rdf.type.
 *   <out-dir>/statements.yaml  one Statement (context.chthonios.org/v1) per triple
 *
 * Statement references:
 *   With typed files (the classes/properties/instances.yaml written by generate-crds.groovy), each CURIE
 *   is resolved to its typed resource, so the reference carries that resource's apiVersion and kind
 *   (rdfs:label -> apiVersion rdf.chthonios.org/v1, kind Property). A predicate or object that isn't in
 *   the typed files (owl:Ontology, dcterms:title, xsd:string) is written as an unbounded CURIE string.
 *   A subject must resolve, because the Statement's subject has to be a reference.
 *   Without typed files, references point at the iac.chthonios.org/v1 Resource entries in resources.yaml.
 *
 * Naming:
 *   - IRIs become CURIEs using the @prefix lines of the Turtle file. IRIs outside those prefixes stay
 *     absolute (for example rdfs:seeAlso links to W3C documents).
 *   - A namespace IRI itself (the vocabulary's ontology, <http://www.w3.org/1999/02/22-rdf-syntax-ns#>)
 *     is named after its last path segment: rdf:22-rdf-syntax-ns, rdfs:rdf-schema. A version segment
 *     keeps the segment before it: <http://purl.org/dc/elements/1.1/> -> dc:elements-1_1.
 *   - Local names are mapped to chthonios names: '.' becomes '_' (rdf:version-1.2 -> version-1_2),
 *     because names may only contain letters, digits, '-' and '_'.
 *   - Statement names: <subject>-a-<prefix>-<Class> for rdf:type, <subject>-<prefix>-<predicate>-<prefix>-<object>
 *     for a resource object, <subject>-<prefix>-<predicate> for a literal or absolute-IRI object.
 */

import org.yaml.snakeyaml.Yaml

if (args.length < 3) {
    System.err.println 'usage: ttl-to-yaml.groovy <namespace> <out-dir> <vocabulary.ttl> [more.ttl ...] [typed.yaml ...]'
    System.exit 1
}
String target = args[0]
File outDir = new File(args[1])
// One or more Turtle files make up the vocabulary (rfc/index.ttl and rfc/rfc-bcp14-example.ttl); the first one's
// folder holds iris.yaml. The remaining .yaml arguments are typed files.
List<File> ttls = args[2..-1].findAll { it.endsWith('.ttl') }.collect { new File(it) }
File ttl = ttls[0]

// chthonios matches names case-insensitively, but RDF names are case-sensitive: FOAF has both givenName and
// the archaic givenname. When two terms in a namespace differ only in case, the first in ASCII order keeps its
// name and the others get -2, -3, ... (givenname-2). The renamed resource records its real CURIE here.
final String CURIE_ANNOTATION = 'rdf.chthonios.org/curie'

// CURIE ("rdfs:label") -> [apiVersion, kind, name] of its typed resource.
Map<String, List<String>> typed = [:]
args[2..-1].findAll { !it.endsWith('.ttl') }.each { f ->
    new Yaml().loadAll(new File(f).text).findAll { it }.each { d ->
        String c = d.metadata.annotations?.get(CURIE_ANNOTATION) ?: "${d.metadata.namespace}:${d.metadata.name}"
        typed[c.toString()] = [d.apiVersion, d.kind, d.metadata.name]
    }
}

final String RDF_TYPE = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type'
final String XSD = 'http://www.w3.org/2001/XMLSchema#'

// ---- prefixes from the Turtle file --------------------------------------------------------------

Map<String, String> prefixes = [:]      // namespace IRI -> prefix
// Turtle @prefix and SPARQL-style PREFIX declarations.
(ttls*.text.join('\n') =~ /(?m)^\s*(?:@prefix|[Pp][Rr][Ee][Ff][Ii][Xx])\s+([A-Za-z][\w-]*)?:\s*<([^>]+)>\s*\.?/).each { m, p, iri -> prefixes[iri] = p }
// The canonical prefixes (tools/prefixes.yaml) win over the file's own (skos.ttl's dct: is dcterms:).
File canonicalFile = new File(new File(getClass().protectionDomain.codeSource.location.path).parentFile, 'prefixes.yaml')
if (!canonicalFile.exists()) canonicalFile = new File('tools/prefixes.yaml')
if (canonicalFile.exists()) (new Yaml().load(canonicalFile.text) as Map).each { p, iri -> prefixes[iri.toString()] = p.toString() }

String chthoniosName(String local) { local.replace('.', '_') }

// Relative IRIs in the Turtle (prov.ttl's <#>) resolve against this base, not the file's location.
final String RELATIVE_BASE = 'http://relative.invalid/'
// <vocabulary>/iris.yaml names IRIs that aren't in a known namespace, but belong to this vocabulary
// (http://www.w3.org/ns/prov-o# -> prov:prov-o). A key starting with '#' or '/' is relative to RELATIVE_BASE.
// Every vocabulary's iris.yaml applies here, as names hold across the repository (bcp14's dcterms:source
// <https://www.rfc-editor.org/info/rfc2119/> is rfc:rfc2119, named in rfc/iris.yaml). Relative keys apply only to
// this vocabulary's own files.
IRIS = [:]
File ownDir = ttl.absoluteFile.parentFile
(ownDir.parentFile.listFiles()?.findAll { it.isDirectory() } ?: []).collect { new File(it, 'iris.yaml') }.findAll { it.exists() }.each { irisFile ->
    boolean own = irisFile.parentFile.canonicalPath == ownDir.canonicalPath
    (new Yaml().load(irisFile.text) as Map).each { k, v ->
        String key = k.toString()
        boolean relative = key.startsWith('#') || key.startsWith('/')
        if (relative && !own) return
        IRIS[relative ? RELATIVE_BASE + key.replaceAll('^/', '') : key] = v.toString()
    }
}

/** A CURIE for an IRI in a known namespace, or null. */
String curie(String iri, Map<String, String> prefixes) {
    if (IRIS.containsKey(iri)) return IRIS[iri]
    def ns = prefixes.keySet().findAll { iri.startsWith(it) }.max { it.length() }
    // The namespace IRI without its trailing '#' or '/' names the vocabulary too (<http://www.w3.org/2002/07/owl>).
    if (ns == null) ns = prefixes.keySet().find { it.replaceAll(/[#\/]+$/, '') == iri }
    if (ns == null) return null
    if (!iri.startsWith(ns)) iri = ns
    String local = iri.substring(ns.length())
    if (local.isEmpty()) {
        // The namespace itself: its last path segment, or the last two when the last is a version
        // (<http://purl.org/dc/elements/1.1/> -> dc:elements-1_1).
        List<String> segments = ns.replaceAll(/[#\/]+$/, '').tokenize('/')
        local = segments.last() ==~ /[\d.]+/ && segments.size() > 1 ? "${segments[-2]}-${segments.last()}" : segments.last()
    }
    String c = "${prefixes[ns]}:${chthoniosName(local)}"
    // Only a valid CURIE (the rdfs Curie schema): a prefix declared in a source file may not be a chthonios
    // namespace name (gleif-L1:), and a local part may be a path (schema.org's docs/collab/FIBO). Those stay IRIs.
    c ==~ /^[a-z][a-z0-9-]*:[A-Za-z0-9_][A-Za-z0-9_.-]*$/ ? c : null
}

// ---- parse N-Triples ----------------------------------------------------------------------------

def proc = (['riot', '--output=nt', "--base=${RELATIVE_BASE}"] + ttls*.path).execute()
String nt = proc.text
if (proc.waitFor() != 0) { System.err.println proc.err.text; System.exit 2 }

String unescape(String s) {
    s.replaceAll(/\\u([0-9A-Fa-f]{4})/) { m, h -> new String(Character.toChars(Integer.parseInt(h, 16))) }
     .replace('\\"', '"').replace('\\n', '\n').replace('\\t', '\t').replace('\\r', '\r').replace('\\\\', '\\')
}

// A term is [kind: 'iri'|'literal', value, datatype?, language?]
Map term(String t) {
    if (t.startsWith('<')) return [kind: 'iri', value: t[1..-2]]
    def m = t =~ /^"((?:[^"\\]|\\.)*)"(?:\^\^<([^>]+)>|@([A-Za-z0-9-]+))?$/
    if (m.matches()) return [kind: 'literal', value: unescape(m.group(1)), datatype: m.group(2), language: m.group(3)]
    if (t.startsWith('_:')) return [kind: 'bnode', value: t.substring(2)]
    throw new IllegalArgumentException("Unsupported term: ${t}")
}

List<List<Map>> triples = []
nt.eachLine { line ->
    line = line.trim()
    if (!line || line.startsWith('#')) return
    def m = line =~ /^(\S+)\s+(\S+)\s+(.+?)\s*\.$/
    if (!m.matches()) throw new IllegalArgumentException("Unparsed N-Triples line: ${line}")
    triples << [term(m.group(1)), term(m.group(2)), term(m.group(3))]
}
// A graph is a set: prov.ttl concatenates 6 ontologies, which repeat declarations (rdfs:label a owl:AnnotationProperty).
int duplicates = triples.size()
triples = new ArrayList<>(new LinkedHashSet<>(triples))
duplicates -= triples.size()

// ---- OWL axiom annotations ----------------------------------------------------------------------
//
// [ a owl:Axiom ; owl:annotatedSource s ; owl:annotatedProperty p ; owl:annotatedTarget o ; rdfs:comment "..." ]
// annotates the triple (s p o). That triple is a Statement here, so each annotation becomes a statement whose
// subject is that Statement (as in RDF 1.2 reification). The axiom's blank node is used by nothing, so it's taken
// out of the triples; a blank-node target (a copy of an anonymous class) is matched by its embedded structure.
final String OWL_NS = 'http://www.w3.org/2002/07/owl#'
List<Map> axioms = []
triples.findAll { it[0].kind == 'bnode' && it[1].value == 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type' && it[2].value == "${OWL_NS}Axiom".toString() }
        .collect { it[0].value }.unique().each { id ->
    List<List<Map>> own = triples.findAll { it[0].kind == 'bnode' && it[0].value == id }
    Closure<Map> one = { String l -> own.find { it[1].value == "${OWL_NS}${l}".toString() }?.getAt(2) }
    if (!one('annotatedSource') || !one('annotatedProperty') || !one('annotatedTarget'))
        throw new IllegalArgumentException("Axiom _:${id} doesn't name a source, property and target")
    axioms << [id: id, source: one('annotatedSource'), property: one('annotatedProperty'), target: one('annotatedTarget'),
               annotations: own.findAll { !(it[1].value in ["${OWL_NS}annotatedSource", "${OWL_NS}annotatedProperty", "${OWL_NS}annotatedTarget", 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type']*.toString()) }]
}
Set<String> axiomIds = axioms*.id as Set
// The target stays as a pseudo-triple, so its blank node counts as used once.
triples = triples.findAll { !(it[0].kind == 'bnode' && axiomIds.contains(it[0].value)) }
axioms.each { a -> if (a.target.kind == 'bnode') triples << [[kind: 'axiom', value: a.id], [kind: 'iri', value: "${OWL_NS}annotatedTarget".toString()], a.target] }

// ---- blank nodes --------------------------------------------------------------------------------
//
// A blank node is embedded in the value that refers to it, like Turtle's [ ... ] and JSON-LD:
//   - a node becomes a map of prefix groups, the same shape as a spec: { rdf: { type: owl:Class }, owl: { ... } }
//   - an RDF list (rdf:first/rdf:rest ... rdf:nil) becomes { '@list': [ ... ] }, because a plain array already
//     means several values of the property.
// Its own triples aren't written as resources or statements: they live inside the parent's value.
// A blank node must be used exactly once (a tree). Shared or unused blank nodes stop the conversion.

final String RDF_NS = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#'
Map<String, List<List<Map>>> bnodes = [:]
Map<String, Integer> bnodeUses = [:]
triples.each { tr ->
    if (tr[0].kind == 'bnode') bnodes.computeIfAbsent(tr[0].value) { [] } << tr
    if (tr[2].kind == 'bnode') bnodeUses.merge(tr[2].value, 1, Integer::sum)
}
bnodes.keySet().each { id ->
    if (bnodeUses[id] != 1) throw new IllegalArgumentException("Blank node _:${id} is used ${bnodeUses[id] ?: 0} times; only blank nodes used exactly once can be embedded")
}
bnodeUses.keySet().each { id -> if (!bnodes[id]) throw new IllegalArgumentException("Blank node _:${id} has no triples") }

/** A plain value (String, Number, Boolean or Map) for a term, with blank nodes embedded. */
Object plain(Map t, Map prefixes, String xsd, Map bnodes, String rdfNs, Set<String> path = []) {
    if (t.kind == 'iri') return curie(t.value, prefixes) ?: t.value
    if (t.kind == 'bnode') {
        if (path.contains(t.value)) throw new IllegalArgumentException("Blank node _:${t.value} is part of a cycle")
        Set<String> inner = path + [t.value]
        List<List<Map>> trs = bnodes[t.value]
        Set<String> preds = trs.collect { it[1].value } as Set
        if (preds.contains("${rdfNs}first".toString()) && (preds - ["${rdfNs}first", "${rdfNs}rest", "${rdfNs}type"]).isEmpty()) {
            List items = []
            Map cur = t
            while (cur.kind == 'bnode') {
                List<List<Map>> ct = bnodes[cur.value]
                items << plain(ct.find { it[1].value == "${rdfNs}first" }[2], prefixes, xsd, bnodes, rdfNs, inner + [cur.value])
                cur = ct.find { it[1].value == "${rdfNs}rest" }[2]
            }
            if (cur.value != "${rdfNs}nil") throw new IllegalArgumentException("RDF list _:${t.value} doesn't end in rdf:nil")
            return ['@list': items]
        }
        Map<String, Map<String, Object>> node = new LinkedHashMap<>()
        trs.each { tr ->
            String pc = curie(tr[1].value, prefixes) ?: tr[1].value
            def (pp, pl) = pc.contains(':') && !pc.contains('://') ? pc.split(':', 2) : ['iri', pc]
            Map g = node.computeIfAbsent(pp) { new LinkedHashMap<>() }
            Object v = plain(tr[2], prefixes, xsd, bnodes, rdfNs, inner)
            g[pl] = g.containsKey(pl) ? ((g[pl] instanceof List ? g[pl] : [g[pl]]) + [v]) : v
        }
        return node
    }
    switch (t.datatype) {
        case "${xsd}boolean": return Boolean.valueOf(t.value)
        case "${xsd}integer": return new BigInteger(t.value)
        case "${xsd}decimal":
        case "${xsd}double": return new BigDecimal(t.value)
    }
    if (t.language) return [value: t.value, language: t.language]
    if (t.datatype && t.datatype != "${xsd}string") return [value: t.value, datatype: curie(t.datatype, prefixes) ?: t.datatype]
    t.value
}

// ---- YAML rendering -----------------------------------------------------------------------------

String quote(String s) { '"' + s.replace('\\', '\\\\').replace('"', '\\"').replace('\n', '\\n').replace('\r', '\\r') + '"' }

/** The value for a Resource spec: a CURIE, an absolute IRI, or a literal. */
String yamlValue(Map t, Map prefixes, String xsd, Map bnodes = [:], String rdfNs = '') {
    if (t.kind == 'iri') return curie(t.value, prefixes) ?: quote(t.value)
    // An embedded blank node, as JSON (a YAML flow mapping).
    if (t.kind == 'bnode') return groovy.json.JsonOutput.toJson(plain(t, prefixes, xsd, bnodes, rdfNs))
    switch (t.datatype) {
        case "${xsd}boolean": return t.value
        case "${xsd}integer":
        case "${xsd}decimal":
        case "${xsd}double": return t.value
    }
    if (t.language) return "{ value: ${quote(t.value)}, language: ${t.language} }"
    if (t.datatype && t.datatype != "${xsd}string") return "{ value: ${quote(t.value)}, datatype: ${curie(t.datatype, prefixes) ?: quote(t.datatype)} }"
    quote(t.value)
}

// ---- resources.yaml -----------------------------------------------------------------------------

Map<String, List<List<Map>>> bySubject = new LinkedHashMap<>()
List<String> skippedSubjects = []
triples.findAll { !(it[0].kind in ['bnode', 'axiom']) }.each { tr ->
    if (tr[0].kind != 'iri' || curie(tr[0].value, prefixes) == null) {
        // A subject in a vocabulary with no prefix (geo:SpatialThing in FOAF) can't be named or referenced.
        skippedSubjects << tr[0].value
        return
    }
    bySubject.computeIfAbsent(curie(tr[0].value, prefixes)) { [] } << tr
}

StringBuilder resources = new StringBuilder()
// Triples about another vocabulary's terms (FOAF's `dc:title a owl:AnnotationProperty`) are that file's statements
// about them: they're kept in statements.yaml, but don't create or change the other vocabulary's resources.
List<String> foreign = bySubject.keySet().findAll { it.split(':', 2)[0] != target } as List
foreign.each { System.err.println "note: ${bySubject[it].size()} triple(s) about ${it} kept as statements only" }
Map<String, String> nameOf = [:]      // own CURIE -> metadata.name
bySubject.keySet().findAll { !foreign.contains(it) }.groupBy { it.split(':', 2)[1].toLowerCase() }.each { low, cs ->
    cs.sort().eachWithIndex { c, i -> nameOf[c] = c.split(':', 2)[1] + (i ? "-${i + 1}" : '') }
}
nameOf.findAll { c, n -> n != c.split(':', 2)[1] }.each { c, n -> System.err.println "note: ${c} is named ${n}: another term differs only in case" }
bySubject.findAll { subject, trs -> !foreign.contains(subject) }.each { subject, trs ->
    String sname = nameOf[subject]
    // prefix -> local -> values, in triple order
    Map<String, Map<String, List<String>>> groups = new LinkedHashMap<>()
    trs.each { tr ->
        String pc = curie(tr[1].value, prefixes) ?: tr[1].value
        def (pp, pl) = pc.split(':', 2)
        groups.computeIfAbsent(pp) { new LinkedHashMap<>() }.computeIfAbsent(pl) { [] } << yamlValue(tr[2], prefixes, XSD, bnodes, RDF_NS)
    }
    resources << """---
apiVersion: iac.chthonios.org/v1
kind: Resource
metadata:
  name: ${sname}
  namespace: ${target}
${sname == subject.split(':', 2)[1] ? '' : "  annotations:\n    ${CURIE_ANNOTATION}: ${subject}\n"}spec:
"""
    groups.each { p, props ->
        resources << "  ${p}:\n"
        props.each { k, vs ->
            if (vs.size() == 1) resources << "    ${k}: ${vs[0]}\n"
            else { resources << "    ${k}:\n"; vs.each { resources << "      - ${it}\n" } }
        }
    }
}

// ---- statements.yaml ----------------------------------------------------------------------------

/** A reference to the resource for a CURIE: typed when typed files were given, else an iac Resource. */
String ref(String label, String c, Map<String, List<String>> typed) {
    def (p, n) = c.split(':', 2)
    if (!typed) return "  ${label}:\n    namespace: ${p}\n    kind: Resource\n    name: ${n}\n"
    def t = typed[c]
    if (t == null) return null
    "  ${label}:\n    namespace: ${p}\n    apiVersion: ${t[0]}\n    kind: ${t[1]}\n    name: ${t[2]}\n"
}

/** A reference when the CURIE resolves, otherwise the CURIE as an unbounded string. */
String refOrCurie(String label, String c, Map<String, List<String>> typed) {
    ref(label, c, typed) ?: "  ${label}: ${c}\n"
}

StringBuilder statements = new StringBuilder()
Map<String, Integer> used = [:]
int skippedStatements = 0
Map<String, String> statementOf = [:]   // "s p o" key -> statement name, for axiom annotations
Closure<String> tripleKey = { String s0, String p0, Map o0 -> "${s0} ${p0} ${groovy.json.JsonOutput.toJson(plain(o0, prefixes, XSD, bnodes, RDF_NS))}".toString() }
triples.findAll { !(it[0].kind in ['bnode', 'axiom']) && curie(it[0].value, prefixes) != null }.each { tr ->
    String s = curie(tr[0].value, prefixes)
    String p = curie(tr[1].value, prefixes) ?: tr[1].value
    // A foreign subject's statement names carry its prefix, so they can't clash with this vocabulary's own
    // (dc:title -> dc-title-..., next to foaf:title -> title-...).
    String sname = s.split(':', 2)[0] == target ? nameOf[s] : s.replace(':', '-')
    String o = tr[2].kind == 'iri' ? curie(tr[2].value, prefixes) : null
    String name
    String object
    if (tr[1].value == RDF_TYPE && o) {
        name = "${sname}-a-${o.replace(':', '-')}"
        object = refOrCurie('object', o, typed)
    } else if (o) {
        name = "${sname}-${p.replace(':', '-')}-${o.replace(':', '-')}"
        object = refOrCurie('object', o, typed)
    } else {
        name = "${sname}-${p.replace(':', '-')}"
        // Literal, absolute-IRI and embedded blank-node objects are stored as plain values.
        String v = tr[2].kind == 'iri' ? quote(tr[2].value) : yamlValue(tr[2], prefixes, XSD, bnodes, RDF_NS)
        object = "  object: ${v}\n"
    }
    String subject = ref('subject', s, typed)
    if (subject == null && s.split(':', 2)[0] != target && typed) {
        // A foreign subject from a vocabulary that isn't loaded (vs:term_status): no resource to reference.
        System.err.println "note: skipped statement about ${s}: its vocabulary isn't loaded"
        skippedStatements++
        return
    }
    if (subject == null) throw new IllegalArgumentException("Subject ${s} isn't in the typed files")
    String predicate = p.contains(':') && !p.contains('://') ? refOrCurie('predicate', p, typed) : "  predicate: ${quote(p)}\n"
    int n = used.merge(name, 1, Integer::sum)
    if (n > 1) name = "${name}-${n}"
    statementOf[tripleKey(s, p, tr[2])] = name
    statements << """---
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: ${name}
  namespace: ${target}
spec:
${subject}${predicate}${object}"""
}

axioms.each { ax ->
    String s = curie(ax.source.value, prefixes) ?: ax.source.value
    String p = curie(ax.property.value, prefixes) ?: ax.property.value
    String annotated = statementOf[tripleKey(s, p, ax.target)]
    if (annotated == null) throw new IllegalArgumentException("Axiom _:${ax.id} annotates (${s} ${p} ...), which isn't a statement here")
    ax.annotations.each { tr ->
        String ap = curie(tr[1].value, prefixes) ?: tr[1].value
        String o = tr[2].kind == 'iri' ? curie(tr[2].value, prefixes) : null
        String name = "${annotated}-${ap.replace(':', '-')}"
        int n = used.merge(name, 1, Integer::sum)
        if (n > 1) name = "${name}-${n}"
        String object = o ? refOrCurie('object', o, typed) :
                "  object: ${tr[2].kind == 'iri' ? quote(tr[2].value) : yamlValue(tr[2], prefixes, XSD, bnodes, RDF_NS)}\n"
        String predicate = ap.contains(':') && !ap.contains('://') ? refOrCurie('predicate', ap, typed) : "  predicate: ${quote(ap)}\n"
        statements << """---
apiVersion: context.chthonios.org/v1
kind: Statement
metadata:
  name: ${name}
  namespace: ${target}
spec:
  subject:
    namespace: ${target}
    apiVersion: context.chthonios.org/v1
    kind: Statement
    name: ${annotated}
${predicate}${object}"""
    }
}

outDir.mkdirs()
new File(outDir, 'resources.yaml').text = resources.toString()
new File(outDir, 'statements.yaml').text = statements.toString()
if (skippedSubjects) System.err.println "note: skipped ${skippedSubjects.size()} triple(s) about subjects outside the known prefixes: ${skippedSubjects.unique().join(', ')}"
if (duplicates) System.err.println "note: dropped ${duplicates} duplicate triple(s)"
if (axioms) System.err.println "note: ${axioms.size()} OWL axiom(s) became ${axioms.sum { it.annotations.size() }} statement(s) about the statements they annotate"
println "Converted ${triples.size()} triples (${bnodes.values().sum { it.size() } ?: 0} of them inside ${bnodes.size()} embedded blank nodes) about ${bySubject.size()} subjects into ${outDir}/resources.yaml and ${outDir}/statements.yaml"
