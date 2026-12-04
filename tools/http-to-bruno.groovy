#!/usr/bin/env groovy
/*
 * Projects the JetBrains HTTP Client file http-client.http into a Bruno collection (.bru files).
 *
 *   groovy tools/http-to-bruno.groovy [.http/http-client.http] [.bruno]
 *
 * http-client.http stays the source. Re-run this after every change to it: the output folder is rebuilt
 * from scratch, so requests edited in Bruno are overwritten.
 *
 * Reads:
 *   http-client.http               the requests
 *   http-client.env.json           public variables     -> bruno/environments/<env>.bru (vars)
 *   http-client.private.env.json   private variables    -> bruno/.env, referenced as {{process.env.NAME}}
 *
 * Writes, in the output folder:
 *   bruno.json, collection.bru     the collection
 *   environments/<env>.bru         one per environment in the env files
 *   .env                           secret values (git-ignored). Never committed.
 *   <NN request>.bru               one per http-client entry
 *   <NN entry>/                    a folder for an entry that includes several files (see below)
 *
 * Mapping:
 *   # @name X                      meta.name. Duplicate names get a suffix (" 2").
 *   # comments, #GET alternatives  docs
 *   Header: value                  headers. A commented header (#Header: value) is a disabled one (~Header).
 *   < ./file                       body:file. Bruno sends one file per request, so an entry with several
 *                                  active includes becomes a folder with one request per file, in order.
 *                                  Commented includes (#< ./file) are disabled (~file) entries.
 *   multipart/form-data parts      body:multipart-form with @file(...) @contentType(...)
 *   inline JSON / other text       body:json / body:text
 *   {{var}}, {{$timestamp}}        unchanged: Bruno uses the same syntax
 *
 * File paths in http-client.http are relative to its folder; Bruno resolves them against the collection
 * folder, so each gets a '../' prefix (for the default output folder one level down).
 *
 * Secrets: literal credentials in http-client.http (a JWT, a Bearer or Basic value, a header named like
 * *token*, *passphrase*, *password*, *secret* or authorization, a token= query value) are not copied.
 * Each distinct value becomes a variable whose value is written only to .env.
 */
import groovy.json.JsonSlurper
import groovy.json.JsonOutput

File httpFile = new File(args.length > 0 ? args[0] : '.http/http-client.http')
File target = new File(args.length > 1 ? args[1] : '.bruno')
// Build into a sibling temporary folder; the target is only replaced once everything has been written.
File out = new File(target.absoluteFile.parentFile, ".${target.name}.tmp")
out.deleteDir()
File baseDir = httpFile.absoluteFile.parentFile
// Prefix that takes a path relative to http-client.http's folder to one relative to the collection folder.
String up = out.absoluteFile.toPath().normalize().relativize(baseDir.toPath().normalize()).toString().with { it ? it + '/' : '' }

// ---- environments and secrets ------------------------------------------------------------------

Map publicEnv = new File(baseDir, 'http-client.env.json').with { it.exists() ? new JsonSlurper().parse(it) : [:] }
Map privateEnv = new File(baseDir, 'http-client.private.env.json').with { it.exists() ? new JsonSlurper().parse(it) : [:] }
Set<String> envNames = (publicEnv.keySet() + privateEnv.keySet()) as LinkedHashSet ?: ['local'] as Set

String envKey(String v) { v.replaceAll(/[^A-Za-z0-9]+/, '_').toUpperCase() }

Map<String, String> secretVars = [:]          // literal value -> variable name
Map<String, String> secretValues = [:]        // variable name -> literal value
String secretVar(String value, String suggested, Map<String, String> secretVars, Map<String, String> secretValues) {
    if (secretVars[value]) return secretVars[value]
    String name = suggested; int n = 2
    while (secretValues.containsKey(name)) name = "${suggested}-${n++}"
    secretVars[value] = name; secretValues[name] = value
    name
}

final String JWT = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/
final String SECRET_HEADER = /(?i).*(authorization|token|passphrase|password|secret|api-?key).*/

/** A header value with any literal credential replaced by a {{variable}}. */
Closure<String> scrubHeader = { String header, String value ->
    if (value.contains('{{')) return value
    def m = value =~ /^(Bearer|Basic)\s+(\S+)$/
    if (m.matches()) return "${m.group(1)} {{${secretVar(m.group(2), m.group(1).toLowerCase() + '-credentials', secretVars, secretValues)}}}"
    if (header ==~ SECRET_HEADER || value ==~ JWT) return "{{${secretVar(value, header.toLowerCase(), secretVars, secretValues)}}}"
    value
}
/** Any other text (URLs, docs) with JWTs and token= query values replaced. */
Closure<String> scrubText = { String text ->
    text.replaceAll(JWT) { "{{${secretVar(it, 'jwt', secretVars, secretValues)}}}" }
        .replaceAll(/([?&](?:token|access_token|api_key|apikey)=)([^&\s{]+)/) { all, k, v -> k + "{{${secretVar(v, 'query-token', secretVars, secretValues)}}}" }
}

// ---- parse http-client.http --------------------------------------------------------------------

// The URL may contain spaces (an unencoded w= filter), so it runs to an optional HTTP version.
final String METHOD = /^(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS|TRACE)\s+(\S.*?)(\s+HTTP\/[\d.]+)?\s*$/

List<Map> entries = []
List<List<String>> blocks = [[]]
httpFile.eachLine { l -> if (l.startsWith('###')) blocks << [] else blocks[-1] << l }
blocks.findAll { b -> b.any { it.trim() } }.each { List<String> lines ->
    Map e = [name: null, docs: [], method: null, url: null, headers: [], body: []]
    int i = 0
    // Preamble: comments up to the request line.
    for (; i < lines.size(); i++) {
        String l = lines[i]
        def mm = l =~ METHOD
        if (mm.matches()) { e.method = mm.group(1); e.url = mm.group(2); i++; break }
        def nm = l =~ /^\s*(?:#|\/\/)\s*@name\s+(.+?)\s*$/
        if (nm.matches()) { e.name = nm.group(1); continue }
        if (l.trim()) e.docs << l.replaceFirst(/^\s*(#|\/\/)\s?/, '')
    }
    if (!e.method) {
        // Every request line is commented out: project the first one, and say so.
        int j = lines.findIndexOf { (it.replaceFirst(/^\s*(#|\/\/)\s*/, '') ==~ METHOD) && it.trim() ==~ /^(#|\/\/).*/ }
        if (j < 0) { System.err.println "skipped a block without a request line: ${lines.find { it.trim() }}"; return }
        def mm = lines[j].replaceFirst(/^\s*(#|\/\/)\s*/, '') =~ METHOD
        mm.matches()
        e.method = mm.group(1); e.url = mm.group(2)
        e.docs = ['The request line is commented out in http-client.http.'] + e.docs.findAll { !(it ==~ METHOD) }
        i = j + 1
    }
    // Headers up to the first blank line. Commented request lines are alternatives (docs).
    for (; i < lines.size() && lines[i].trim(); i++) {
        String l = lines[i]
        def cm = l =~ /^\s*(#|\/\/)\s*(\S.*)$/
        String text = cm.matches() ? cm.group(2) : l
        if (cm.matches() && (text ==~ METHOD)) { e.docs << "Alternative: `${text}`"; continue }
        def hm = text =~ /^([A-Za-z0-9!#$%&'*+.^_`|~-]+):\s*(.*)$/
        if (hm.matches()) e.headers << [name: hm.group(1), value: hm.group(2), enabled: !cm.matches()]
        else e.docs << text
    }
    e.body = lines.drop(i).dropWhile { !it.trim() }
    while (e.body && !e.body[-1].trim()) e.body.removeLast()
    entries << e
}

// ---- render ------------------------------------------------------------------------------------

String indent(String s, int n = 2) { s.readLines().collect { it ? (' ' * n) + it : it }.join('\n') }
String safeFile(String s) { s.replaceAll(/\s*:\s*/, ' - ').replaceAll(/[\\\/*?"<>|]+/, '-').replaceAll(/\s+/, ' ').trim() }
String contentTypeOf(Map e) { e.headers.find { it.enabled && it.name.equalsIgnoreCase('Content-Type') }?.value?.toLowerCase() ?: '' }
String bruPath(String p, String up) { java.nio.file.Paths.get(up + p.replaceFirst(/^\.\//, '')).normalize().toString() }

/** The docs block: the entry's comments plus generator notes. */
String docsBlock(List<String> docs) {
    // Keep blank lines inside (paragraphs, indented code), drop them at the ends.
    List<String> d = docs.collect { it ?: '' }.dropWhile { !it.trim() }.reverse().dropWhile { !it.trim() }.reverse()
    d ? "docs {\n${indent(d.join('\n'))}\n}\n\n" : ''
}

String request(Map e, String name, int seq, Map body, List<String> extraDocs, Closure<String> scrubHeader, Closure<String> scrubText) {
    StringBuilder b = new StringBuilder()
    b << "meta {\n  name: ${name}\n  type: http\n  seq: ${seq}\n}\n\n"
    // Spaces and a '%' that doesn't start an escape (a LIKE wildcard) are encoded; Bruno sends the URL as written.
    String url = scrubText(e.url).replace(' ', '%20').replaceAll(/%(?![0-9A-Fa-f]{2})/, '%25')
    b << "${e.method.toLowerCase()} {\n  url: ${url}\n  body: ${body.mode}\n  auth: none\n}\n\n"
    // Query parameters, so Bruno's Params tab shows them (the URL stays the source of truth).
    int q = url.indexOf('?')
    if (q >= 0) {
        List<String> ps = url.substring(q + 1).tokenize('&').collect { kv -> def (k, v) = (kv.split('=', 2) + [''])[0..1]; "${k}: ${URLDecoder.decode(v.replace('+', '%2B').replaceAll(/%(?![0-9A-Fa-f]{2})/, '%25'), 'UTF-8')}" }
        b << "params:query {\n${indent(ps.join('\n'))}\n}\n\n"
    }
    List<Map> hs = e.headers.findAll { !(body.mode == 'multipartForm' && it.name.equalsIgnoreCase('Content-Type')) }
    if (body.mode == 'file' && !body.contentTypeHeader) hs = hs.findAll { !it.name.equalsIgnoreCase('Content-Type') }
    if (hs) b << "headers {\n${indent(hs.collect { (it.enabled ? '' : '~') + it.name + ': ' + scrubHeader(it.name, it.value) }.join('\n'))}\n}\n\n"
    switch (body.mode) {
        case 'json': b << "body:json {\n${indent(body.text)}\n}\n\n"; break
        case 'text': b << "body:text {\n${indent(body.text)}\n}\n\n"; break
        case 'file': b << "body:file {\n${indent(body.files.collect { (it.enabled ? '' : '~') + "file: @file(${it.path})" + (it.contentType ? " @contentType(${it.contentType})" : '') }.join('\n'))}\n}\n\n"; break
        case 'multipartForm': b << "body:multipart-form {\n${indent(body.parts.collect { "${it.name}: " + (it.file ? "@file(${it.file})" : it.value) + (it.contentType ? " @contentType(${it.contentType})" : '') }.join('\n'))}\n}\n\n"; break
    }
    b << docsBlock((e.docs + extraDocs).collect { scrubText(it) })
    b.toString().replaceAll(/\n+$/, '\n')
}

out.mkdirs()

Map<String, Integer> usedNames = [:]
int seq = 0, requests = 0, folders = 0
entries.each { Map e ->
    seq++
    String base = e.name ?: "${e.method} ${e.url}"
    int n = usedNames.merge(base, 1, Integer::sum)
    String name = n > 1 ? "${base} ${n}" : base
    String fileBase = safeFile(name)
    String ct = contentTypeOf(e)
    List<String> bodyLines = e.body

    // multipart/form-data
    if (ct.startsWith('multipart/form-data')) {
        String boundary = (ct =~ /boundary=([^;\s]+)/).with { it.find() ? it.group(1) : null }
        String original = e.headers.find { it.enabled && it.name.equalsIgnoreCase('Content-Type') }.value
        boundary = (original =~ /boundary=([^;\s]+)/).with { it.find() ? it.group(1) : boundary }
        List<Map> parts = []
        Map cur = null
        bodyLines.each { l ->
            if (l.startsWith("--${boundary}")) { if (cur) parts << cur; cur = l.startsWith("--${boundary}--") ? null : [headers: [:], content: []]; return }
            if (cur == null) return
            def hm = l =~ /^([A-Za-z-]+):\s*(.*)$/
            if (!cur.inBody && hm.matches()) { cur.headers[hm.group(1).toLowerCase()] = hm.group(2); return }
            if (!cur.inBody && !l.trim()) { cur.inBody = true; return }
            cur.content << l
        }
        if (cur) parts << cur
        List<Map> bparts = parts.collect { p ->
            String disp = p.headers['content-disposition'] ?: ''
            String pname = (disp =~ /name="([^"]*)"/).with { it.find() ? it.group(1) : 'field' }
            String inc = p.content.find { it.startsWith('< ') }
            [name: pname, file: inc ? bruPath(inc.substring(2).trim(), up) : null,
             value: inc ? null : p.content.join('\n').trim(), contentType: p.headers['content-type']]
        }
        new File(out, "${fileBase}.bru").text = request(e, name, seq, [mode: 'multipartForm', parts: bparts], [], scrubHeader, scrubText)
        requests++
        return
    }

    List<Map> includes = bodyLines.findResults { l ->
        def im = l =~ /^\s*(#|\/\/)?\s*<\s+(\S+)\s*$/
        im.matches() ? [path: bruPath(im.group(2), up), enabled: im.group(1) == null] : null
    }
    List<String> rest = bodyLines.findAll { !(it ==~ /^\s*(#|\/\/)?\s*<\s+\S+\s*$/) && it.trim() }
    if (includes) {
        // Lines other than includes are comments here (commented-out YAML, notes): keep them as docs.
        List<String> notes = rest.collect { it.replaceFirst(/^\s*(#|\/\/)\s?/, '') }
        List<Map> active = includes.findAll { it.enabled }
        List<Map> disabled = includes.findAll { !it.enabled }
        String ctype = e.headers.find { it.enabled && it.name.equalsIgnoreCase('Content-Type') }?.value
        if (active.size() <= 1) {
            List<Map> files = (active + disabled).collect { it + [contentType: ctype] }
            new File(out, "${fileBase}.bru").text = request(e, name, seq, [mode: 'file', files: files, contentTypeHeader: true],
                    notes ? ['', 'Body notes from http-client.http:', ''] + notes.collect { "    ${it}" } : [], scrubHeader, scrubText)
            requests++
        } else {
            File dir = new File(out, fileBase)
            dir.mkdirs()
            List<String> folderDocs = ["Generated from the http-client.http entry \"${name}\": one request per included file, in order. Run the folder to send them all."]
            if (disabled) folderDocs += ['', 'Commented-out includes:', ''] + disabled.collect { "- `${it.path}`" }
            if (notes) folderDocs += ['', 'Body notes:', ''] + notes.collect { "    ${it}" }
            new File(dir, 'folder.bru').text = "meta {\n  name: ${name}\n  seq: ${seq}\n}\n\n" + docsBlock(e.docs.collect { scrubText(it) } + (e.docs ? [''] : []) + folderDocs).replaceAll(/\n+$/, '\n')
            active.eachWithIndex { inc, k ->
                String file = inc.path.tokenize('/').takeRight(2).join('/')
                String rname = "${String.format('%02d', k + 1)} ${file}"
                new File(dir, "${safeFile(rname)}.bru").text = request(e + [docs: []], rname, k + 1,
                        [mode: 'file', files: [inc + [contentType: ctype]], contentTypeHeader: true], ["Part ${k + 1} of ${active.size()} of \"${name}\"."], scrubHeader, scrubText)
                requests++
            }
            folders++
        }
        return
    }

    // Inline body (or none).
    String text = bodyLines.join('\n')
    Map body = !text.trim() ? [mode: 'none'] : ct.contains('json') ? [mode: 'json', text: text] : [mode: 'text', text: text]
    new File(out, "${fileBase}.bru").text = request(e, name, seq, body, [], scrubHeader, scrubText)
    requests++
}

// ---- collection files and environments ----------------------------------------------------------

new File(out, 'bruno.json').text = JsonOutput.prettyPrint(JsonOutput.toJson([
        version: '1', name: 'chthonios-resources', type: 'collection',
        ignore: ['node_modules', '.git']])) + '\n'
new File(out, 'collection.bru').text = """docs {
  Generated by tools/http-to-bruno.groovy from ${httpFile.name}. Don't edit here: change ${httpFile.name} and re-run

      groovy tools/http-to-bruno.groovy

  Secret values live in .env (git-ignored), written from http-client.private.env.json and from any literal
  credentials found in ${httpFile.name}. Environments reference them as {{process.env.NAME}}.
}
"""

File envDir = new File(out, 'environments'); envDir.mkdirs()
Set<String> privateNames = privateEnv.values().collectMany { (it as Map).keySet() } as LinkedHashSet
envNames.each { env ->
    Map vars = (publicEnv[env] ?: [:]) as Map
    List<String> lines = vars.collect { k, v -> "${k}: ${v}" }
    lines += privateNames.collect { "${it}: {{process.env.${envKey(it)}}}" }
    lines += secretValues.keySet().collect { "${it}: {{process.env.${envKey(it)}}}" }
    new File(envDir, "${env}.bru").text = "vars {\n${indent(lines.join('\n'))}\n}\n"
}
// .env holds the values for the first environment that defines them (Bruno has one .env per collection).
Map<String, String> envValues = [:]
envNames.each { env -> ((privateEnv[env] ?: [:]) as Map).each { k, v -> envValues.putIfAbsent(envKey(k), v.toString()) } }
secretValues.each { k, v -> envValues.putIfAbsent(envKey(k), v) }
new File(out, '.env').text = envValues.collect { k, v -> "${k}=${v.contains(' ') ? '"' + v + '"' : v}" }.join('\n') + '\n'

// Swap in: remove the previous output's generated files and any folders left empty, then move the new files.
if (target.exists()) {
    List<File> all = []
    target.eachFileRecurse { all << it }
    all.findAll { it.isFile() && (it.name.endsWith('.bru') || it.name in ['bruno.json', '.env']) }*.delete()
    all.findAll { it.isDirectory() }.sort { -it.path.length() }.each { if (!it.list()) it.delete() }
}
target.mkdirs()
out.eachFileRecurse { f ->
    if (f.isFile()) {
        File dest = new File(target, out.toPath().relativize(f.toPath()).toString())
        dest.parentFile.mkdirs()
        java.nio.file.Files.move(f.toPath(), dest.toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING)
    }
}
out.deleteDir()
out = target

println "Wrote ${requests} requests (${folders} entries split into folders) from ${entries.size()} entries, " +
        "${envNames.size()} environment(s) and ${secretValues.size()} extracted secret variable(s) into ${out}"
if (secretValues) println "Literal credentials in ${httpFile.name} became variables: ${secretValues.keySet().join(', ')}. Their values are only in ${out}/.env."
