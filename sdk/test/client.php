<?php
foreach (['LatexicException', 'Result', 'Client'] as $c) {
    require __DIR__ . "/../php/src/$c.php";
}
$d = $argv[1];
$code = function (callable $fn) {
    try {
        $fn();
        return null;
    } catch (Latexic\LatexicException $e) {
        return $e->reason ?? $e->status;
    }
};
$tex = Latexic\Client::start(dataDir: getenv('LATEXIC_CLI_DATA') ?: null);
$out = ['health' => $tex->health(), 'version' => ctype_digit($tex->version[0])];
$good = $tex->compile(['main.tex' => file_get_contents("$d/good.tex"), 'img/dot.png' => file_get_contents("$d/dot.png")], log: true, synctex: true);
$out += ['pdf' => $good->ok && str_starts_with($good->pdf, '%PDF-'), 'unicode' => $good->ok, 'picture' => $good->ok, 'log' => strlen($good->log) > 100, 'synctex' => strlen($good->synctex) > 20];
$bad = $tex->compileText(file_get_contents("$d/bad.tex"));
$out += ['badOk' => $bad->ok, 'badFile' => $bad->problems[0]['file'], 'badLine' => $bad->problems[0]['line'], 'badPdf' => $bad->pdf !== null];
$out['folder'] = $tex->compilePath("$d/folder")->main;
$out['file'] = $tex->compilePath("$d/two/other.tex")->main;
$out['zip'] = $tex->compilePath("$d/project.zip")->main;
$cite = $tex->citations(['a.tex' => '\cite{x,nobody}', 'r.bib' => "@misc{x, title={T}}\n@misc{z, title={U}}"]);
$out['missing'] = array_values(array_column(array_filter($cite['citations'], fn ($c) => $c['missing']), 'key'));
$out['unused'] = $cite['unused'];
$out['headings'] = array_column($tex->outline(['main.tex' => '\documentclass{article}\begin{document}\section{One}\subsection{Two}\end{document}'])['main.tex'], 'title');
$out['tectonic'] = in_array(true, array_map(fn ($e) => $e['id'] === 'tectonic' && $e['available'], $tex->engines()), true);
$out['templates'] = count($tex->templates()) > 5;
$out['letter'] = isset($tex->template('letter')['files']['main.tex']);
$out['noTemplate'] = $code(fn () => $tex->template('no such'));
$out['noEngine'] = $code(fn () => $tex->compileText('x', engine: 'word'));
$tex->close();
$out['closed'] = $code(fn () => $tex->health()) === 0;
echo json_encode($out);
