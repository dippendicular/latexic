import 'dart:convert';
import 'dart:io';

import 'package:latexic/latexic.dart';

Future<Object?> code(Future<Object?> Function() fn) async {
  try {
    await fn();
    return null;
  } on LatexicException catch (e) {
    return e.code ?? e.status;
  } on StateError {
    return 0; // the client is closed
  }
}

Future<void> main(List<String> args) async {
  final d = args[0];
  final tex = await Latexic.start(dataDir: Platform.environment['LATEXIC_CLI_DATA']);
  final good = await tex.compile({'main.tex': File('$d/good.tex').readAsStringSync(), 'img/dot.png': File('$d/dot.png').readAsBytesSync()}, log: true, synctex: true);
  final bad = await tex.compileText(File('$d/bad.tex').readAsStringSync());
  final cite = await tex.citations({'a.tex': r'\cite{x,nobody}', 'r.bib': '@misc{x, title={T}}\n@misc{z, title={U}}'});
  final outline = await tex.outline({'main.tex': r'\documentclass{article}\begin{document}\section{One}\subsection{Two}\end{document}'});
  final out = <String, Object?>{
    'health': await tex.health(), 'version': RegExp(r'^\d').hasMatch(tex.version!),
    'pdf': good.ok && String.fromCharCodes(good.pdf!.take(5)) == '%PDF-', 'unicode': good.ok, 'picture': good.ok, 'log': good.log!.length > 100, 'synctex': good.synctex!.length > 20,
    'badOk': bad.ok, 'badFile': bad.problems[0].file, 'badLine': bad.problems[0].line, 'badPdf': bad.pdf != null,
    'folder': (await tex.compilePath('$d/folder')).main, 'file': (await tex.compilePath('$d/two/other.tex')).main, 'zip': (await tex.compilePath('$d/project.zip')).main,
    'missing': [for (final c in cite['citations'] as List) if (c['missing'] as bool) c['key']], 'unused': cite['unused'],
    'headings': [for (final h in outline['main.tex']!) h['title']],
    'tectonic': (await tex.engines()).any((e) => e['id'] == 'tectonic' && e['available'] == true), 'templates': (await tex.templates()).length > 5,
    'letter': ((await tex.template('letter'))['files'] as Map).containsKey('main.tex'),
    'noTemplate': await code(() => tex.template('no such')), 'noEngine': await code(() => tex.compileText('x', engine: 'word')),
  };
  await tex.close();
  out['closed'] = await code(tex.health) == 0;
  print(jsonEncode(out));
}
