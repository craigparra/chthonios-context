#!/usr/bin/env groovy
/*
 * Generates chthonios kinds (CustomResourceDefinitions) and instances from RDF vocabulary Resource documents.
 *
 *   groovy tools/generate-crds.groovy <namespace> <out-dir> <resources.yaml> [<resources.yaml> ...]
 *   groovy tools/generate-crds.groovy rdfs rdfs         rdfs/resources.yaml rdf/resources.yaml
 *   groovy tools/generate-crds.groovy rdf  rdf  rdfs/resources.yaml rdf/resources.yaml
 *
 * Load every vocabulary at once, in every run, so that inherited properties, ranges and subclass kinds are
 * complete. A class or property from a vocabulary that isn't loaded is treated as a direct subclass of
 * rdfs:Resource, and a range in a vocabulary that isn't loaded accepts any resource.
 *
 * Kinds: every Resource whose rdf:type is rdfs:Class (or a subclass of it) in <namespace> becomes a kind
 * named after the class, for example rdfs:Datatype -> Datatype, in API group <namespace>.chthonios.org/v1.
 * The API group carries the vocabulary, so rdfs:Class and owl:Class are both kind Class in different
 * groups. Aliases keep the prefix (rdfs-datatype, rdfsdatatype) so they never clash across groups.
 * The CRD metadata.name is qualified the same way (rdfs-chthonios-org-v1-Datatype): chthonios resolves
 * a CRD by spec.apiVersion + spec.kind, but stores it by name, so bare names would overwrite each other.
 * Subclasses of rdfs:Literal get no kind: their instances are literal values, which have no name.
 *
 * Each kind's spec has one group per vocabulary prefix. A group for a loaded vocabulary is closed and lists
 * the properties whose rdfs:domain is the class or one of its super-classes, with a value schema chosen from
 * the property's rdfs:range. Groups for other vocabularies are open.
 *
 * Instances: every Resource in <namespace> is re-expressed as an instance of the kind of its rdf:type, with
 * references in the checked ResourceReference form. A Resource whose type has no kind (owl:Ontology while
 * OWL isn't loaded) becomes kind Resource in rdfs.chthonios.org/v1, and keeps its type in spec.rdf.type.
 *
 * Writes, in <out-dir>:
 *   CustomResourceDefinitions.yaml  one CRD per class in <namespace>
 *   ref-schemas.yaml                <Local>Ref(s) ResourceSchemas for each range class in <namespace>, and one for
 *                                   the body of each verb in verbs.yaml
 *   classes.yaml                    instances that are classes (kind Class, Datatype, ...)
 *   properties.yaml                 instances that are properties (kind Property, ContainerMembershipProperty, ...)
 *   instances.yaml                  every other instance (the ontology, rdf:nil, ...)
 *
 * The fixed value schemas (ResourceRef(s), Literal(s), Value(s), Curie, Iri) are in rdfs/schemas.yaml.
 */
import org.yaml.snakeyaml.DumperOptions
import org.yaml.snakeyaml.Yaml

if (args.length < 3) {
    System.err.println 'usage: generate-crds.groovy <namespace> <out-dir> <resources.yaml> [...]'
    System.exit 1
}
String target = args[0]
File outDir = new File(args[1])
List<File> inputs = args[2..-1].collect { new File(it) }

final String SCHEMAS = 'https://iac.chthonios.org/json-schemas/'
final String RESOURCE = 'rdfs:Resource', CLASS = 'rdfs:Class', LITERAL = 'rdfs:Literal', DATATYPE = 'rdfs:Datatype', PROPERTY = 'rdf:Property', TYPE = 'rdf:type'

// ---- load ---------------------------------------------------------------------------------------

// <namespace>/shape.yaml tightens the vocabulary's own group on its kinds: required fields, a schema that replaces a
// property's, and rules between fields. Without the file, nothing changes.
File shapeFile = new File(outDir, 'shape.yaml')
Map<String, Map> shape = shapeFile.exists() ? (new Yaml().load(shapeFile.text) ?: [:]) as Map<String, Map> : [:]
// Keys that start with x- hold YAML anchors for the file's own use, and name no kind.
shape = shape.findAll { k, v -> !k.startsWith('x-') }
// <namespace>/verbs.yaml gives a kind extra verbs, the endpoint its advice sends them to, and the schema of each verb's
// body. Without the file, a kind has the standard verbs only.
File verbsFile = new File(outDir, 'verbs.yaml')
Map<String, Map> extraVerbs = verbsFile.exists() ? (new Yaml().load(verbsFile.text) ?: [:]) as Map<String, Map> : [:]
DumperOptions blockStyle = new DumperOptions()
blockStyle.defaultFlowStyle = DumperOptions.FlowStyle.BLOCK
blockStyle.width = 4096
// A copy that shares no part with another. A shape file uses YAML anchors, so one object may stand in several places,
// and the dumper would write the second as an alias. The server stores an alias as text, and that part of the schema
// then refuses nothing.
Closure<Object> unshared
unshared = { Object value ->
    if (value instanceof Map) return (value as Map).collectEntries(new LinkedHashMap()) { k, v -> [(k): unshared(v)] }
    if (value instanceof List) return (value as List).collect { unshared(it) }
    value
}
Closure<String> block = { Object value, int indent ->
    new Yaml(blockStyle).dump(unshared(value)).readLines().collect { (' ' * indent) + it }.join('\n') + '\n'
}

Map<String, Map> terms = [:]          // CURIE -> Resource document, in file order
inputs.each { f ->
    new Yaml().loadAll(f.text).each { doc ->
        if (doc instanceof Map && doc.kind == 'Resource') {
            String ns = doc.metadata?.namespace ?: target
            // A term renamed for case (foaf:givenname is givenname-2) keeps its real CURIE in an annotation.
            terms[(doc.metadata.annotations?.get('rdf.chthonios.org/curie') ?: "${ns}:${doc.metadata.name}").toString()] = doc
        }
    }
}
Set<String> loadedPrefixes = terms.keySet().collect { it.split(':', 2)[0] } as Set

// Embedded blank nodes (Maps) are skipped: an anonymous class has no name to read a range, domain or super-class from.
List<String> values(Object v) { v == null ? [] : (v instanceof List ? v : [v]).findAll { !(it instanceof Map) }.collect { it.toString() } }
List<String> prop(Map doc, String prefix, String name) { values(doc?.spec?.get(prefix)?.get(name)) }

Map<String, List<String>> superOf = terms.collectEntries { c, d -> [c, prop(d, 'rdfs', 'subClassOf')] }

// All super-classes, nearest first, always ending with rdfs:Resource (RDFS entailment rule rdfs4).
List<String> ancestors(String c, Map<String, List<String>> superOf, String resource) {
    List<String> out = []
    List<String> queue = new ArrayList<>(superOf[c] ?: [])
    while (queue) {
        String s = queue.remove(0)
        if (s != c && !out.contains(s)) { out << s; queue.addAll(superOf[s] ?: []) }
    }
    out.remove(resource)
    c == resource ? out : out + [resource]
}
boolean isSubClassOf(String c, String of, Map superOf, String resource) {
    c == of || ancestors(c, superOf, resource).contains(of)
}

// The server allows no '_' in a kind name: bacm-cap:implements_0 -> Implements0, bacm-org:belongs_to -> BelongsTo.
String kindOf(String curie) { curie.split(':', 2)[1].split('_').findAll { it }*.capitalize().join('') }
String groupOf(String curie) { "${curie.split(':', 2)[0]}.chthonios.org/v1" }
String localOf(String curie) { curie.split(':', 2)[1] }
String prefixOf(String curie) { curie.split(':', 2)[0] }
String q(Object s) { "'" + s.toString().replace("'", "''").replaceAll(/\s+/, ' ').trim() + "'" }

/**
 * A term's types: its rdf:type values or, when it declares none, the types its properties' domains imply (RDFS rule
 * rdfs2). PROV's inverse properties (prov:hadDelegate owl:inverseOf prov:actedOnBehalfOf) declare no type, and the
 * domain of owl:inverseOf makes them owl:ObjectProperty.
 */
// Rule rdfs3: the object of a property with a declared range is an instance of that range. Untyped term -> the
// ranges of the properties whose values name it (dcat:dcat owl:imports dcterms:terms makes the DCMI Terms header,
// which declares no type, an owl:Ontology).
Map<String, Set<String>> rangeTypes = [:]
terms.each { t, d ->
    ((d.spec ?: [:]) as Map).each { prefix, group ->
        if (!(group instanceof Map)) return
        group.each { key, v ->
            String p = "${prefix}:${key}".toString()
            if (p == TYPE || !terms.containsKey(p)) return
            List<String> ranges = prop(terms[p], 'rdfs', 'range').findAll { it instanceof String && it != RESOURCE }
            if (!ranges) return
            (v instanceof List ? v : [v]).findAll { it instanceof String && terms.containsKey(it) }.each { o ->
                rangeTypes.computeIfAbsent(o) { new LinkedHashSet<String>() }.addAll(ranges)
            }
        }
    }
}
Closure<List<String>> typesOf = { String t ->
    List<String> declaredTypes = prop(terms[t], 'rdf', 'type')
    if (declaredTypes) return declaredTypes
    List<String> byDomain = ((terms[t]?.spec ?: [:]) as Map).collectMany { prefix, group -> (group instanceof Map ? group.keySet() : []).collect { "${prefix}:${it}".toString() } }
            .findAll { terms.containsKey(it) }.collectMany { prop(terms[it], 'rdfs', 'domain') }
            .findAll { it instanceof String && it != RESOURCE }
    (byDomain + (rangeTypes[t] ?: [])).unique()
}
List<String> classes = terms.keySet().findAll { c -> typesOf(c).any { isSubClassOf(it, CLASS, superOf, RESOURCE) } } as List
List<String> properties = terms.keySet().findAll { c -> typesOf(c).any { isSubClassOf(it, PROPERTY, superOf, RESOURCE) } } as List
// Literal classes: rdfs:Literal and its subclasses, every rdfs:Datatype instance (dcterms:W3CDTF), and every
// xsd: term whether or not XSD is loaded. Their values are literals, so they get no kind and no reference schema.
// schema.org's data types (schema:Text, schema:Number, ...) are instances of schema:DataType, its counterpart of
// rdfs:Datatype, and their subclasses (schema:URL, schema:Integer) are data types too.
final List<String> DATATYPE_CLASSES = [DATATYPE, 'schema:DataType']
Map<String, Boolean> literalCache = [:]
Closure<Boolean> isLiteral = { String c ->
    if (c == null) return false
    if (literalCache.containsKey(c)) return literalCache[c]
    boolean lit = isSubClassOf(c, LITERAL, superOf, RESOURCE) || prefixOf(c) == 'xsd' ||
            ([c] + ancestors(c, superOf, RESOURCE)).any { a ->
                prop(terms[a], 'rdf', 'type').any { t -> DATATYPE_CLASSES.any { isSubClassOf(t, it, superOf, RESOURCE) } }
            }
    literalCache[c] = lit
    lit
}
// OWL 2 RDF-Based Semantics (OWL 2 Full): these OWL classes have the same extension as their RDF(S)
// counterparts, so OWL's own domains and ranges are read as the RDF(S) class. OWL terms still get kinds;
// this only decides where a property may be used and what it may point at (owl:sameAs on any resource,
// owl:disjointWith to any class).
final Map<String, String> OWL_FULL = ['owl:Thing': RESOURCE, 'owl:Class': CLASS, 'owl:DataRange': DATATYPE,
                                      'owl:ObjectProperty': PROPERTY, 'owl:DatatypeProperty': PROPERTY]
Closure<String> equiv = { String c -> OWL_FULL[c] ?: c }
// RDFS: a property with no rdfs:domain can describe any resource, so its domain is rdfs:Resource.
// RDFS entailment (rdfs7 with rdfs2/rdfs3): a sub-property's values are its super-properties' values, so a
// property with no domain or range of its own takes the nearest one declared on a super-property
// (skos:prefLabel rdfs:subPropertyOf rdfs:label, range rdfs:Literal). Breadth-first, nearest wins.
Closure<List<String>> declared = { String p, String what ->
    List<String> queue = [p], seen = []
    while (queue) {
        String q = queue.remove(0)
        if (seen.contains(q)) continue
        seen << q
        // schema.org says schema:domainIncludes and schema:rangeIncludes: the property may be used on (or point at)
        // any of the listed classes. That's how a list of rdfs:domain values is read here anyway.
        List<String> v = prop(terms[q], 'rdfs', what) ?: prop(terms[q], 'schema', "${what}Includes".toString())
        if (v) return v
        queue.addAll(prop(terms[q], 'rdfs', 'subPropertyOf'))
    }
    []
}
Map<String, List<String>> rangesCache = [:]
Closure<List<String>> rangesOf = { String p -> rangesCache.computeIfAbsent(p) { declared(p, 'range').unique() } }
Closure<String> rangeOf = { String p -> rangesOf(p)[0] }
Closure<List<String>> domainsOf = { String p -> (declared(p, 'domain') ?: [RESOURCE]).collect { equiv(it) }.unique() }
Closure<Boolean> isTypedAs = { String p, String cls -> terms.containsKey(cls) && prop(terms[p], 'rdf', 'type').any { isSubClassOf(it, cls, superOf, RESOURCE) } }
Closure<Boolean> hasKind = { String c -> classes.contains(c) && !isLiteral(c) }

// ---- value schemas ------------------------------------------------------------------------------

/**
 * A property with several ranges (schema:author rangeIncludes schema:Organization, schema:Person) gets its own
 * value schema, <prefix>-chthonios-org-v1-<Property>Values, accepting a reference to an instance of any of them, and
 * a literal if any range is a literal class.
 */
Closure<Boolean> needsUnion = { String p ->
    List<String> rs = rangesOf(p).collect { equiv(it) }.unique()
    rs.size() > 1 && !rs.contains(RESOURCE) && !rs.every { isLiteral(it) } &&
            rs.findAll { !isLiteral(it) }.every { loadedPrefixes.contains(prefixOf(it)) }
}
Closure<String> unionBase = { String p -> "${prefixOf(p)}-chthonios-org-v1-${localOf(p).capitalize()}Value".toString() }

/** The schema id (without the base URL) for values of a property with this range. */
Closure<String> valueSchema = { String range, String p = null ->
    if (p != null && needsUnion(p)) return "${unionBase(p)}s".toString()
    List<String> rs = p != null ? rangesOf(p).collect { equiv(it) }.unique() : []
    if (rs.size() > 1) {
        if (rs.contains(RESOURCE)) return 'rdfs-chthonios-org-v1-Values'
        if (rs.every { isLiteral(it) }) return 'rdfs-chthonios-org-v1-Literals'
        return rs.any { isLiteral(it) } ? 'rdfs-chthonios-org-v1-Values' : 'rdfs-chthonios-org-v1-ResourceRefs'
    }
    range = range == null ? null : equiv(range)
    // No range: an owl:ObjectProperty takes references only, an owl:DatatypeProperty literals only.
    if (range == null && p != null && isTypedAs(p, 'owl:ObjectProperty')) return 'rdfs-chthonios-org-v1-ResourceRefs'
    if (range == null && p != null && isTypedAs(p, 'owl:DatatypeProperty')) return 'rdfs-chthonios-org-v1-Literals'
    // Literals are resources too (rdfs:Literal rdfs:subClassOf rdfs:Resource), so no range and range
    // rdfs:Resource both accept a literal or a reference.
    if (range == null || range == RESOURCE) return 'rdfs-chthonios-org-v1-Values'
    if (isLiteral(range)) return 'rdfs-chthonios-org-v1-Literals'
    if (!loadedPrefixes.contains(prefixOf(range))) return 'rdfs-chthonios-org-v1-ResourceRefs'
    "${prefixOf(range)}-chthonios-org-v1-${localOf(range).capitalize()}Refs".toString()
}

// ---- CRDs ---------------------------------------------------------------------------------------

classes.findAll { prefixOf(it) == target }.groupBy { kindOf(it).toLowerCase() }.findAll { k, cs -> cs.size() > 1 }.each { k, cs ->
    throw new IllegalArgumentException("Classes ${cs.join(', ')} would share the kind ${kindOf(cs[0])}")
}
final List<String> STANDARD_VERBS = ['create', 'update', 'delete', 'delete-collection', 'get', 'list']
extraVerbs.each { kind, entry ->
    if (!classes.any { prefixOf(it) == target && kindOf(it) == kind && !isLiteral(it) }) throw new IllegalArgumentException("${verbsFile}: ${target} has no kind ${kind}")
    if (!entry.uri || !entry.verbs) throw new IllegalArgumentException("${verbsFile}: ${kind} needs a uri and verbs")
}
StringBuilder crds = new StringBuilder()
List<String> skipped = []
classes.findAll { prefixOf(it) == target }.each { c ->
    if (isLiteral(c)) { skipped << "${c} (a literal class: its values have no name)"; return }
    Map doc = terms[c]
    String kind = kindOf(c)
    String group = groupOf(c)
    List<String> lineage = ancestors(c, superOf, RESOURCE)
    // Most general domain first, then file order.
    List<String> order = (lineage.reverse() + [c])
    List<String> applicable = properties.findAll { p -> domainsOf(p).any { order.contains(it) } }
            .sort { p -> order.indexOf(domainsOf(p).find { order.contains(it) }) }
    Map<String, List<String>> byPrefix = applicable.groupBy { prefixOf(it) }
    byPrefix.putIfAbsent('rdf', [])
    // Every loaded vocabulary gets a closed group, even when none of its properties applies to this kind (rfc:Series
    // has no rfc properties). Without it, the open fallback for other vocabularies would accept anything.
    loadedPrefixes.each { byPrefix.putIfAbsent(it, []) }
    String comment = prop(doc, 'rdfs', 'comment')[0] ?: prop(doc, 'rdfs', 'label')[0] ?: c
    // What the vocabulary's shape file adds to this kind's own group. A kind with required fields needs its group.
    Map rules = (shape[kind] ?: [:]) as Map
    boolean needsGroup = rules.required as boolean
    List<String> added = ((extraVerbs[kind]?.verbs ?: [:]) as Map).keySet() as List

    crds << """---
apiVersion: iac.chthonios.org/v1
kind: CustomResourceDefinition
metadata:
  name: ${target}-chthonios-org-v1-${kind}
  annotations:
    iac.chthonios.org/version: '1.0.0'
    ${target}.chthonios.org/class: '${c}'
"""
    if (lineage) crds << "    ${target}.chthonios.org/super-classes: '${lineage.join(', ')}'\n"
    String low = "${target}-${localOf(c).replaceAll(/([a-z])([A-Z])/, '$1-$2').toLowerCase()}"
    def plural = { String s -> s.endsWith('s') ? s + 'es' : (s.endsWith('y') ? s[0..-2] + 'ies' : s + 's') }
    crds << """    ${target}.chthonios.org/generated-from: '${inputs*.path.join(', ')}'
spec:
  apiVersion: '${group}'
  kind: ${kind}
  aliases: ['${low}', '${plural(low)}', '${target}${localOf(c).toLowerCase()}', '${plural(target + localOf(c).toLowerCase())}']
  verbs: [${(STANDARD_VERBS + added).collect { "'${it}'" }.join(', ')}]
${added ? "  advice:\n" + block([[advice: 'before', verbs: added, actions: [[uri: extraVerbs[kind].uri]]]], 4) : ''}  schema:
    type: 'https://json-schema.org/draft/2020-12/schema'
    schema:
      \$id: '${SCHEMAS}${target}-chthonios-org-v1-${kind}'
      \$schema: 'https://json-schema.org/draft/2020-12/schema'
      title: '${group}/${kind}'
      description: ${q("${comment} (${c})")}
      type: object
      additionalProperties: false
${needsGroup ? "      required: ['spec']\n" : ''}      properties:
        apiVersion:
          const: '${group}'
        kind:
          const: '${kind}'
        metadata:
          \$ref: "${SCHEMAS}iac-chthonios-org-v1-Metadata-context"
        spec:
          type: ${needsGroup ? 'object' : '["object", "null"]'}
          description: Properties grouped by vocabulary prefix. Groups for other vocabularies are allowed.
          additionalProperties:
            type: object
${needsGroup ? "          required: ['${target}']\n" : ''}          properties:
"""
    byPrefix.keySet().sort { it == 'rdf' ? '' : it }.each { prefix ->
        boolean loaded = loadedPrefixes.contains(prefix)
        crds << """            ${prefix}:
              type: object
              description: ${q(loaded ? "${prefix} properties whose domain is ${c} or one of its super-classes" : "${prefix} properties. Open until the ${prefix} vocabulary is loaded.")}
              additionalProperties: ${!loaded}
              properties:${byPrefix[prefix] || (prefix == 'rdf' && !terms.containsKey(TYPE)) ? '' : ' {}'}
"""
        // Without the rdf vocabulary, rdf:type is still needed for additional types.
        if (prefix == 'rdf' && !terms.containsKey(TYPE)) crds << """                type:
                  \$ref: "${SCHEMAS}${valueSchema(CLASS)}"
                  description: ${q("Classes this resource is an instance of, in addition to ${c} (rdf:type, range rdfs:Class)")}
"""
        byPrefix[prefix].each { p ->
            Map pd = terms[p]
            String range = rangeOf(p)
            String domain = domainsOf(p).find { order.contains(it) }
            String note = p == TYPE ? ". Classes in addition to ${c}" : ''
            String about = "${prop(pd, 'rdfs', 'comment')[0] ?: localOf(p)}${note} (${p}, domain ${domain}, range ${rangesOf(p).join(' or ') ?: 'none'}${prop(pd, 'rdfs', 'range') || !range ? '' : ', inherited'}${declared(p, 'domain') ? '' : ', no declared domain'})"
            // The shape file may replace a property's schema, or forbid the property with `false`.
            Object tight = prefix == target && rules.properties instanceof Map ? (rules.properties as Map).get(localOf(p)) : null
            if (tight == false) {
                crds << "                ${localOf(p)}: false\n"
                return
            }
            if (tight instanceof Map) {
                crds << "                ${localOf(p)}:\n" << block((tight as Map) + [description: about], 18)
                return
            }
            crds << """                ${localOf(p)}:
                  \$ref: "${SCHEMAS}${valueSchema(range, p)}"
                  description: ${q("${prop(pd, 'rdfs', 'comment')[0] ?: localOf(p)}${note} (${p}, domain ${domain}, range ${rangesOf(p).join(' or ') ?: 'none'}${prop(pd, 'rdfs', 'range') || !range ? '' : ', inherited'}${declared(p, 'domain') ? '' : ', no declared domain'})")}
"""
        }
        // The rest of the shape: required fields and rules between fields.
        if (prefix == target) {
            Map rest = rules.findAll { k, v -> k != 'properties' }
            if (rest) crds << block(rest, 14)
        }
    }
}

// ---- reference schemas for range classes in this namespace --------------------------------------

Set<String> rangeClasses = new LinkedHashSet<>()
if (!terms.containsKey(TYPE)) rangeClasses << CLASS
properties.each { p -> rangesOf(p).each { rangeClasses << equiv(it) } }
rangeClasses.retainAll { r -> prefixOf(r) == target && r != RESOURCE && !isLiteral(r) }

StringBuilder refs = new StringBuilder()
rangeClasses.each { r ->
    // The range class and every loaded subclass of it that has a kind.
    // Kinds are only unique within an API group, so the allowed kinds are listed per group.
    Map<String, List<String>> kindsByGroup = ([r] + classes.findAll { it != r && isSubClassOf(it, r, superOf, RESOURCE) })
            .unique().findAll { hasKind(it) }.groupBy { groupOf(it) }.collectEntries { g, cs -> [g, cs.collect { kindOf(it) }] }
    String base = "${prefixOf(r)}-chthonios-org-v1-${localOf(r).capitalize()}Ref"
    refs << """---
# A reference whose target must be an instance of ${r}: a CURIE or an absolute IRI (not type-checked), an embedded
# blank node or RDF list (an anonymous class, a restriction; not type-checked), or a
# ResourceReference whose apiVersion (if given) and kind are ${r} or one of its subclasses.
# Generated; re-run when vocabularies are added.
apiVersion: iac.chthonios.org/v1
kind: ResourceSchema
metadata:
  name: ${base}
spec:
  type: 'https://json-schema.org/draft/2020-12/schema'
  schema:
    \$id: '${SCHEMAS}${base}'
    \$schema: 'https://json-schema.org/draft/2020-12/schema'
    title: '${prefixOf(r)}.chthonios.org/v1/ResourceSchema/${localOf(r).capitalize()}Ref'
    description: A reference to an instance of ${r}
    oneOf:
      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-Curie"
      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-Iri"
      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-Node"
      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-List"
      - \$ref: "${SCHEMAS}iac-chthonios-org-v1-ResourceReference-context"
        anyOf:
${kindsByGroup.collect { g, ks -> """          - properties:
              apiVersion:
                const: '${g}'
              kind:
                enum: [${ks.join(', ')}]
""" }.join('')}---
apiVersion: iac.chthonios.org/v1
kind: ResourceSchema
metadata:
  name: ${base}s
spec:
  type: 'https://json-schema.org/draft/2020-12/schema'
  schema:
    \$id: '${SCHEMAS}${base}s'
    \$schema: 'https://json-schema.org/draft/2020-12/schema'
    title: '${prefixOf(r)}.chthonios.org/v1/ResourceSchema/${localOf(r).capitalize()}Refs'
    description: One or more references to instances of ${r}
    oneOf:
      - \$ref: "${SCHEMAS}${base}"
      - type: array
        minItems: 1
        items:
          \$ref: "${SCHEMAS}${base}"
"""
}

// Union value schemas for this namespace's properties with several ranges (see needsUnion).
properties.findAll { prefixOf(it) == target && needsUnion(it) }.each { p ->
    List<String> rs = rangesOf(p).collect { equiv(it) }.unique(), cls = rs.findAll { !isLiteral(it) }, lits = rs.findAll { isLiteral(it) }
    Map<String, List<String>> kindsByGroup = cls.collectMany { r -> [r] + classes.findAll { it != r && isSubClassOf(it, r, superOf, RESOURCE) } }
            .unique().findAll { hasKind(it) }.groupBy { groupOf(it) }.collectEntries { g, cs -> [g, cs.collect { kindOf(it) }.sort()] }
    String base = unionBase(p)
    String ref = """      - \$ref: "${SCHEMAS}iac-chthonios-org-v1-ResourceReference-context"
        anyOf:
${kindsByGroup.collect { g, ks -> """          - properties:
              apiVersion:
                const: '${g}'
              kind:
                enum: [${ks.join(', ')}]
""" }.join('')}"""
    refs << """---
# A value of ${p}, whose ranges are ${rs.join(', ')}: ${lits ? 'a literal, or ' : ''}a CURIE or an absolute IRI (not
# type-checked), an embedded blank node or RDF list (not type-checked), or a ResourceReference to an instance of one
# of the class ranges or their subclasses. Generated; re-run when vocabularies are added.
apiVersion: iac.chthonios.org/v1
kind: ResourceSchema
metadata:
  name: ${base}
spec:
  type: 'https://json-schema.org/draft/2020-12/schema'
  schema:
    \$id: '${SCHEMAS}${base}'
    \$schema: 'https://json-schema.org/draft/2020-12/schema'
    title: '${prefixOf(p)}.chthonios.org/v1/ResourceSchema/${localOf(p).capitalize()}Value'
    description: ${q("A value of ${p}: ${rs.join(' or ')}")}
    anyOf:
${lits ? """      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-Literal"
""" : ''}      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-Curie"
      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-Iri"
      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-Node"
      - \$ref: "${SCHEMAS}rdfs-chthonios-org-v1-List"
${ref}---
apiVersion: iac.chthonios.org/v1
kind: ResourceSchema
metadata:
  name: ${base}s
spec:
  type: 'https://json-schema.org/draft/2020-12/schema'
  schema:
    \$id: '${SCHEMAS}${base}s'
    \$schema: 'https://json-schema.org/draft/2020-12/schema'
    title: '${prefixOf(p)}.chthonios.org/v1/ResourceSchema/${localOf(p).capitalize()}Values'
    description: ${q("One or more values of ${p}")}
    oneOf:
      - \$ref: "${SCHEMAS}${base}"
      - type: array
        minItems: 1
        items:
          \$ref: "${SCHEMAS}${base}"
"""
}

// The body of each extra verb. The server checks a verb's body against <the kind's schema>-<verb>, and against the kind's
// whole schema when there is none.
extraVerbs.each { kind, entry ->
    (entry.verbs as Map).each { verb, body ->
        String name = "${target}-chthonios-org-v1-${kind}-${verb}"
        refs << """---
# The body of the verb ${verb} on ${target}:${kind}. Generated from verbs.yaml.
apiVersion: iac.chthonios.org/v1
kind: ResourceSchema
metadata:
  name: ${name}
spec:
  type: 'https://json-schema.org/draft/2020-12/schema'
  schema:
    \$id: '${SCHEMAS}${name}'
    \$schema: 'https://json-schema.org/draft/2020-12/schema'
    title: '${target}.chthonios.org/v1/ResourceSchema/${kind}-${verb}'
    description: The body of the verb ${verb} on a ${kind}
""" << block(body, 4)
    }
}

// ---- instances ----------------------------------------------------------------------------------

/**
 * The class whose kind a term is stored as: its most specific rdf:type that has a kind (owl:ObjectProperty over
 * rdf:Property, owl:Class over rdfs:Class), whatever order the file lists them in; ties keep file order.
 * Else rdfs:Resource. The other types stay in spec.rdf.type.
 */
Closure<String> instanceClass = { String t ->
    List<String> withKind = typesOf(t).findAll { hasKind(it) }
    // owl:NamedIndividual only declares that a term is an individual, and owl:Thing and rdfs:Resource are every
    // individual's types, so any other type wins (bibo:bdarcus is an owl:Thing, an owl:NamedIndividual and a
    // foaf:Person: it's a Person). Vocabularies rarely declare their classes subclasses of owl:Thing, so without
    // this owl:Thing would tie with them on specificity.
    List<String> uninformative = ['owl:NamedIndividual', 'owl:Thing', RESOURCE]
    if ((withKind - uninformative)) withKind -= uninformative
    withKind.find { c -> !withKind.any { d -> d != c && isSubClassOf(d, c, superOf, RESOURCE) } } ?: RESOURCE
}

/** A checked reference to a loaded term, or the value unchanged. */
Closure<Object> toRef = { Object v ->
    if (!(v instanceof String) || !terms.containsKey(v)) return v
    String cls = instanceClass(v)
    [namespace: prefixOf(v), apiVersion: groupOf(cls), kind: kindOf(cls), name: terms[v].metadata.name]
}

Closure<Object> convert = { String p, Object v ->
    // Literal-valued properties, and properties from vocabularies that aren't loaded, are kept as written.
    List<String> ranges = terms.containsKey(p) ? rangesOf(p) : [LITERAL]
    if (ranges && ranges.every { isLiteral(it) }) return v
    v instanceof List ? v.collect { toRef(it) } : toRef(v)
}

Map<String, StringBuilder> files = [classes: new StringBuilder(), properties: new StringBuilder(), instances: new StringBuilder()]
DumperOptions opts = new DumperOptions(defaultFlowStyle: DumperOptions.FlowStyle.BLOCK, indent: 2, width: 200)
Yaml dumper = new Yaml(opts)
terms.findAll { t, d -> prefixOf(t) == target }.each { t, d ->
    String cls = instanceClass(t)
    List<String> kindOrder = ancestors(cls, superOf, RESOURCE) + [cls]
    Map spec = new LinkedHashMap()
    (d.spec ?: [:]).each { prefix, group ->
        Map out = new LinkedHashMap()
        (group ?: [:]).each { key, v ->
            String p = "${prefix}:${key}".toString()
            // A loaded vocabulary's group is closed: a value whose property doesn't apply to this kind (an ontology
            // header using prov:wasDerivedFrom, domain prov:Entity) can't be held. Its Statement still holds it.
            if (p != TYPE && loadedPrefixes.contains(prefix) && !(properties.contains(p) && domainsOf(p).any { kindOrder.contains(it) })) {
                System.err.println "note: ${t} keeps ${p} only as a statement: it doesn't apply to kind ${kindOf(cls)}"
                return
            }
            if (p == TYPE) {
                List extra = values(v) - [cls]
                if (extra) out[key] = extra.size() == 1 ? toRef(extra[0]) : extra.collect { toRef(it) }
            } else {
                out[key] = convert(p, v)
            }
        }
        if (out) spec[prefix] = out
    }
    Map instance = new LinkedHashMap([apiVersion: groupOf(cls), kind: kindOf(cls),
            metadata: [name: d.metadata.name, namespace: target] + (d.metadata.annotations ? [annotations: d.metadata.annotations] : [:]), spec: spec])
    String file = isSubClassOf(cls, CLASS, superOf, RESOURCE) ? 'classes' :
            isSubClassOf(cls, PROPERTY, superOf, RESOURCE) ? 'properties' : 'instances'
    files[file] << '---\n' << dumper.dump(instance)
}

outDir.mkdirs()
new File(outDir, 'CustomResourceDefinitions.yaml').text = crds.toString()
new File(outDir, 'ref-schemas.yaml').text = refs.toString()
String header = "# Generated by tools/generate-crds.groovy from ${inputs*.path.join(', ')}. Don't edit by hand.\n"
files.each { name, sb -> new File(outDir, "${name}.yaml").text = sb ? header + sb.toString() : '' }
println "Generated ${crds.count('kind: CustomResourceDefinition')} CRDs, ${rangeClasses.size() * 2} reference schemas and " +
        files.collect { n, sb -> "${sb.toString().count('---\n')} ${n}" }.join(', ') + " in ${outDir}"
skipped.each { println "Skipped ${it}" }
