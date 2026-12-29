/// Compiles LaTeX and Typst to PDF with the LaTeXic engine, which is part of this package. Node.js 22 or later runs it.
///
/// ```dart
/// final tex = await Latexic.start();
/// final result = await tex.compileText(r'\documentclass{article}\begin{document}Hello\end{document}');
/// await result.save('hello.pdf');
/// await tex.close();
/// ```
library;

import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'dart:typed_data';

import 'src/engine.dart';

/// Paths such as "chapters/one.tex" with their content: a [String] or bytes.
typedef Files = Map<String, Object>;

/// The engine could not do what it was asked. [status] is the HTTP status, 0 when there was no answer.
class LatexicException implements Exception {
  LatexicException(this.message, {this.status = 0, this.code});
  final String message;
  final int status;

  /// Such as UNKNOWN_ENGINE.
  final String? code;

  @override
  String toString() => 'LatexicException: $message';
}

/// Something wrong in the document. [file] and [line] are null when TeX does not say where.
class Problem {
  Problem._(Map<String, dynamic> p)
      : severity = p['severity'] as String,
        file = p['file'] as String?,
        line = p['line'] as int?,
        message = p['message'] as String;
  final String severity;
  final String? file;
  final int? line;
  final String message;

  @override
  String toString() =>
      '${file == null ? '' : '$file:$line: '}$severity: $message';
}

Uint8List? _bytes(Object? s) => s == null ? null : base64.decode(s as String);

/// What a compile gives. [ok] means that there is a PDF and there are no errors. A PDF can exist in spite of errors.
class CompileResult {
  CompileResult._(Map<String, dynamic> r)
      : ok = r['ok'] as bool,
        pdf = _bytes(r['pdf']),
        problems = [
          for (final p in r['problems'] as List)
            Problem._(p as Map<String, dynamic>)
        ],
        main = r['main'] as String,
        engine = r['engine'] as String,
        seconds = (r['seconds'] as num).toDouble(),
        passes = r['passes'] as int,
        log = r['log'] as String?,
        synctex = _bytes(r['synctex']);
  final bool ok;
  final Uint8List? pdf;
  final List<Problem> problems;
  final String main;
  final String engine;
  final double seconds;
  final int passes;
  final String? log;
  final Uint8List? synctex;

  /// Writes the PDF. Throws with the first error when there is none.
  Future<File> save(String path) {
    final bytes = pdf;
    if (bytes == null) {
      throw LatexicException(
          'There is no PDF. ${problems.where((p) => p.severity == 'error').firstOrNull ?? ''}');
    }
    return File(path).writeAsBytes(bytes);
  }
}

/// Talks to an engine. Made by [Latexic.start] or [Latexic.connect].
class Latexic {
  Latexic._(String url, this._key, this._timeout)
      : _url = url.replaceFirst(RegExp(r'/+$'), '') {
    final host = Uri.parse(_url).host;
    // A proxy cannot reach this computer.
    if (const ['127.0.0.1', 'localhost', '::1'].contains(host)) {
      _http.findProxy = (_) => 'DIRECT';
    }
  }

  static final _skip =
      RegExp(r'^(node_modules|__pycache__|\..*)$', caseSensitive: false);
  static const _maxFolder = 300000000;

  final String _url;
  final String? _key;
  final Duration _timeout;
  final HttpClient _http = HttpClient();
  Process? _process;

  /// The version of an engine that [start] started.
  String? version;

  /// Uses an engine that is already running, on this computer or another. Documents are sent to that address.
  static Latexic connect(String url,
          {String? key, Duration timeout = const Duration(minutes: 20)}) =>
      Latexic._(url, key, timeout);

  /// Starts the engine on this computer. It stops with [close], or when this program ends.
  static Future<Latexic> start(
      {String? node,
      String? dataDir,
      Duration timeout = const Duration(minutes: 20)}) async {
    final given = Platform.environment['LATEXIC_NODE'] ?? '';
    final random = Random.secure();
    final key = [
      for (var i = 0; i < 24; i++)
        random.nextInt(256).toRadixString(16).padLeft(2, '0')
    ].join();
    final Process process;
    try {
      process = await Process.start(node ?? (given.isEmpty ? 'node' : given),
          [await _engineFile(), 'serve', '--attached'],
          environment: {
            'LATEXIC_API_KEY': key,
            if (dataDir != null) 'LATEXIC_CLI_DATA': dataDir
          });
    } on ProcessException catch (e) {
      throw LatexicException(
          'Node.js 22 or later is needed to run the engine: ${e.message}');
    }
    process.stdin.done.ignore();
    process.stderr.listen(stderr.add);
    final first = Completer<String?>();
    process.stdout.transform(utf8.decoder).transform(const LineSplitter()).listen(
        (l) => first.isCompleted ? null : first.complete(l),
        onDone: () => first.isCompleted ? null : first.complete(null));
    final line = await first.future;
    if (line == null) {
      throw LatexicException(
          'The engine stopped at once. Node.js 22 or later is needed.');
    }
    final about = jsonDecode(line) as Map<String, dynamic>;
    return Latexic._(about['url'] as String, key, timeout)
      ..version = about['version'] as String
      .._process = process;
  }

  /// The engine as a file in the user's cache, because Node reads it from a file.
  static Future<String> _engineFile() async {
    final code = gzip.decode(base64.decode(packedEngine));
    final e = Platform.environment;
    final cache = e['LOCALAPPDATA'] ??
        e['XDG_CACHE_HOME'] ??
        (e['HOME'] == null ? Directory.systemTemp.path : '${e['HOME']}/.cache');
    final dir = Directory('$cache/latexic-engine/sdk');
    // A name for this content. Whether the file really is the engine is compared below.
    final sum = code.fold(7, (int h, b) => (h * 31 + b) & 0xffffffff);
    final file = File('${dir.path}/engine-dart-${sum.toRadixString(16)}.mjs');
    if (await file.exists()) {
      final old = await file.readAsBytes();
      if (old.length == code.length &&
          Iterable<int>.generate(old.length).every((i) => old[i] == code[i])) {
        return file.path;
      }
    }
    await dir.create(recursive: true);
    final temp =
        File('${file.path}.$pid-${Random.secure().nextInt(1 << 32)}.new');
    await temp.writeAsBytes(code, flush: true);
    await temp.rename(file.path);
    return file.path;
  }

  /// Makes a PDF from `{'main.tex': 'text', 'logo.png': bytes}`. Mistakes in the document are in `problems`; they do not throw.
  ///
  /// [engine] is "tectonic" (default), "pdflatex", "xelatex", "lualatex" or "typst", when the engine offers it.
  /// [project] is a name for the project: compiling it again is then faster, and replaces a compile that is still running.
  Future<CompileResult> compile(Files files,
          {String? main,
          String? engine,
          String? project,
          bool log = false,
          bool synctex = false}) =>
      _make(_project(files, main), 'application/json', null, engine, project,
          log, synctex);

  /// Makes a PDF from one document.
  Future<CompileResult> compileText(String source,
          {String main = 'main.tex',
          String? engine,
          String? project,
          bool log = false,
          bool synctex = false}) =>
      compile({main: source},
          main: main,
          engine: engine,
          project: project,
          log: log,
          synctex: synctex);

  /// Makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder.
  Future<CompileResult> compilePath(String path,
      {String? main,
      String? engine,
      String? project,
      bool log = false,
      bool synctex = false}) async {
    if (await FileSystemEntity.isDirectory(path)) {
      return compile(await _readFolder(Directory(path)),
          main: main,
          engine: engine,
          project: project,
          log: log,
          synctex: synctex);
    }
    final file = File(path).absolute;
    if (path.toLowerCase().endsWith('.zip')) {
      return _make(await file.readAsBytes(), 'application/zip', main, engine,
          project, log, synctex);
    }
    if (!await file.exists()) {
      throw PathNotFoundException(path, const OSError('There is no such file'));
    }
    return compile(await _readFolder(file.parent),
        main: main ?? file.uri.pathSegments.last,
        engine: engine,
        project: project,
        log: log,
        synctex: synctex);
  }

  /// Checks citations against the .bib files: ok, citations, bibErrors and unused. With [online], also in Crossref and DataCite.
  Future<Map<String, dynamic>> citations(Files files, {bool online = false}) =>
      _ask('POST', 'citations${online ? '?online' : ''}', _project(files, null),
          'application/json');

  /// The headings of each .tex file: level, title, line and kind.
  Future<Map<String, List<dynamic>>> outline(Files files) async {
    final r = await _ask(
        'POST', 'outline', _project(files, null), 'application/json');
    return (r['files'] as Map<String, dynamic>).cast<String, List<dynamic>>();
  }

  Future<List<Map<String, dynamic>>> engines() async =>
      ((await _ask('GET', 'engines'))['engines'] as List)
          .cast<Map<String, dynamic>>();

  Future<List<Map<String, dynamic>>> templates() async =>
      ((await _ask('GET', 'templates'))['templates'] as List)
          .cast<Map<String, dynamic>>();

  /// One template, with its `files`.
  Future<Map<String, dynamic>> template(String id) =>
      _ask('GET', 'templates/${Uri.encodeComponent(id)}');

  Future<bool> health() async => (await _ask('GET', 'health'))['ok'] == true;

  /// Closes the connections, and stops the engine if [start] started it.
  Future<void> close() async {
    _http.close(force: true);
    final p = _process;
    _process = null;
    if (p == null) return;
    await p.stdin.close();
    await p.exitCode;
  }

  static List<int> _project(Files files, String? main) =>
      utf8.encode(jsonEncode({
        if (main != null) 'main': main,
        'files': {
          for (final f in files.entries)
            f.key: f.value is String
                ? f.value
                : {'base64': base64.encode(f.value as List<int>)}
        }
      }));

  Future<CompileResult> _make(List<int> body, String type, String? main,
      String? engine, String? project, bool log, bool synctex) async {
    final q = Uri(queryParameters: {
      if (main != null) 'main': main,
      if (engine != null) 'engine': engine,
      if (project != null) 'project': project,
      if (log) 'log': '1',
      if (synctex) 'synctex': '1'
    }).query;
    return CompileResult._(await _ask('POST', 'compile?$q', body, type));
  }

  Future<Map<String, dynamic>> _ask(String method, String path,
      [List<int>? body, String? type]) async {
    final int status;
    final String text;
    try {
      (status, text) = await () async {
        final request =
            await _http.openUrl(method, Uri.parse('$_url/v1/$path'));
        request.followRedirects = false;
        if (_key != null) {
          request.headers.set('Authorization', 'Bearer $_key');
        }
        if (body != null) {
          request.headers.set('Content-Type', type!);
          request.contentLength = body.length;
          request.add(body);
        }
        final answer = await request.close();
        return (answer.statusCode, await utf8.decodeStream(answer));
      }()
          .timeout(_timeout);
    } on TimeoutException {
      throw LatexicException('The engine took too long to answer.');
    } on IOException catch (e) {
      throw LatexicException('The engine at $_url does not answer: $e');
    }
    final Map<String, dynamic> data;
    try {
      data = jsonDecode(text) as Map<String, dynamic>;
    } on FormatException {
      throw LatexicException(
          'The engine gave an unexpected answer (status $status).',
          status: status);
    }
    if (status != 200) {
      throw LatexicException(data['error'] as String? ?? 'Status $status',
          status: status, code: data['code'] as String?);
    }
    return data;
  }

  static Future<Files> _readFolder(Directory dir) async {
    final files = <String, Object>{};
    var total = 0;
    Future<void> visit(Directory folder, String before) async {
      await for (final e in folder.list(followLinks: false)) {
        final name = e.path.split(RegExp(r'[\\/]')).last;
        if (_skip.hasMatch(name)) continue;
        if (e is Directory) {
          await visit(e, '$before$name/');
        } else if (e is File) {
          total += await e.length();
          if (total > _maxFolder) {
            throw LatexicException(
                '${dir.path} holds more than 300 MB. Put the document in a folder of its own.');
          }
          files['$before$name'] = await e.readAsBytes();
        }
      }
    }

    await visit(dir, '');
    return files;
  }
}
