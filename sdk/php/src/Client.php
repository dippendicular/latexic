<?php
declare(strict_types=1);

namespace Latexic;

/** Compiles LaTeX and Typst to PDF. PHP 8.1 or later. The engine is in engine.mjs beside this file. */
final class Client
{
    private const SKIP = '/^(node_modules|__pycache__|\..*)$/i';
    private const MAX_FOLDER = 300_000_000;

    /** The version of an engine that `start` started. */
    public ?string $version = null;
    private string $url;
    /** @var resource|null */
    private $process = null;
    /** @var array<int, resource> */
    private array $pipes = [];

    private function __construct(string $url, private ?string $key, private float $timeout)
    {
        $this->url = rtrim($url, '/');
    }

    /** Uses an engine that is already running, on this computer or another. Documents are sent to that address. */
    public static function connect(string $url, ?string $key = null, float $timeout = 1200): self
    {
        return new self($url, $key, $timeout);
    }

    /** Starts the engine on this computer. It stops with `close()`, or when the script ends. */
    public static function start(?string $node = null, ?string $dataDir = null, float $timeout = 1200): self
    {
        $file = $node ?? (getenv('LATEXIC_NODE') ?: self::findNode());
        $key = bin2hex(random_bytes(24));
        $env = ['LATEXIC_API_KEY' => $key] + ($dataDir !== null ? ['LATEXIC_CLI_DATA' => $dataDir] : []) + getenv();
        $process = @proc_open([$file, __DIR__ . '/engine.mjs', 'serve', '--attached'], [['pipe', 'r'], ['pipe', 'w']], $pipes, null, $env, ['suppress_errors' => true]);
        if ($process === false) {
            throw new LatexicException("$file could not be started.");
        }
        $about = json_decode((string) fgets($pipes[1]), true);
        if (!is_array($about)) {
            fclose($pipes[0]);
            proc_close($process);
            throw new LatexicException('The engine stopped at once. Node.js 22 or later is needed.');
        }
        $client = new self($about['url'], $key, $timeout);
        $client->version = $about['version'];
        $client->process = $process;
        $client->pipes = $pipes;
        return $client;
    }

    private static function findNode(): string
    {
        $name = PHP_OS_FAMILY === 'Windows' ? 'node.exe' : 'node';
        foreach (explode(PATH_SEPARATOR, (string) getenv('PATH')) as $dir) {
            if ($dir !== '' && @is_file("$dir/$name")) {
                return $dir . DIRECTORY_SEPARATOR . $name;
            }
        }
        throw new LatexicException('Node.js 22 or later is needed to run the engine. Install it, or give its place as $node or in LATEXIC_NODE.');
    }

    /**
     * Makes a PDF from ['main.tex' => 'text', 'logo.png' => $bytes]. Mistakes in the document are in `problems`; they do not throw.
     * `project` is a name for the project: compiling it again is then faster, and replaces a compile that is still running.
     *
     * @param array<string, string> $files
     */
    public function compile(array $files, ?string $main = null, ?string $engine = null, ?string $project = null, bool $log = false, bool $synctex = false): Result
    {
        return $this->make(self::project($files, $main), 'application/json', compact('engine', 'project', 'log', 'synctex'));
    }

    /** Makes a PDF from one document. */
    public function compileText(string $source, string $main = 'main.tex', ?string $engine = null, ?string $project = null, bool $log = false, bool $synctex = false): Result
    {
        return $this->compile([$main => $source], $main, $engine, $project, $log, $synctex);
    }

    /** Makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder. */
    public function compilePath(string $path, ?string $main = null, ?string $engine = null, ?string $project = null, bool $log = false, bool $synctex = false): Result
    {
        if (is_dir($path)) {
            return $this->compile(self::readFolder($path), $main, $engine, $project, $log, $synctex);
        }
        if (!is_file($path)) {
            throw new LatexicException("$path does not exist.");
        }
        if (strtolower(pathinfo($path, PATHINFO_EXTENSION)) === 'zip') {
            return $this->make((string) file_get_contents($path), 'application/zip', compact('main', 'engine', 'project', 'log', 'synctex'));
        }
        return $this->compile(self::readFolder(dirname($path)), $main ?? basename($path), $engine, $project, $log, $synctex);
    }

    /**
     * Checks citations against the .bib files. With `online`, also in Crossref and DataCite.
     *
     * @param array<string, string> $files
     * @return array{ok: bool, citations: list<array<string, mixed>>, bibErrors: list<array<string, mixed>>, unused: list<string>}
     */
    public function citations(array $files, bool $online = false): array
    {
        return $this->ask('POST', 'citations' . ($online ? '?online' : ''), self::project($files), 'application/json');
    }

    /**
     * The headings of each .tex file.
     *
     * @param array<string, string> $files
     * @return array<string, list<array{level: int, title: string, line: int, kind: string}>>
     */
    public function outline(array $files): array
    {
        return $this->ask('POST', 'outline', self::project($files), 'application/json')['files'];
    }

    /** @return list<array<string, mixed>> */
    public function engines(): array
    {
        return $this->ask('GET', 'engines')['engines'];
    }

    /** @return list<array<string, string>> */
    public function templates(): array
    {
        return $this->ask('GET', 'templates')['templates'];
    }

    /** One template, with its `files`. @return array<string, mixed> */
    public function template(string $id): array
    {
        return $this->ask('GET', 'templates/' . rawurlencode($id));
    }

    public function health(): bool
    {
        return $this->ask('GET', 'health')['ok'] === true;
    }

    /** Stops the engine, if `start` started it. */
    public function close(): void
    {
        if ($this->process === null) {
            return;
        }
        array_map('fclose', $this->pipes);
        proc_close($this->process);
        $this->process = null;
    }

    public function __destruct()
    {
        $this->close();
    }

    /** @param array<string, string|bool|null> $query */
    private function make(string $body, string $type, array $query): Result
    {
        $r = $this->ask('POST', 'compile?' . http_build_query(array_filter($query)), $body, $type);
        $bytes = fn (?string $s) => $s === null ? null : base64_decode($s);
        return new Result($r['ok'], $bytes($r['pdf']), $r['problems'], $r['main'], $r['engine'], (float) $r['seconds'], $r['passes'], $r['log'] ?? null, $bytes($r['synctex'] ?? null));
    }

    /** @param array<string, string> $files */
    private static function project(array $files, ?string $main = null): string
    {
        $all = array_map(fn (string $s) => ['base64' => base64_encode($s)], $files);
        return json_encode(($main !== null ? ['main' => $main] : []) + ['files' => (object) $all], JSON_THROW_ON_ERROR);
    }

    /** @return array<string, mixed> */
    private function ask(string $method, string $path, ?string $body = null, ?string $type = null): array
    {
        $headers = ['Connection: close'];
        if ($type !== null) {
            $headers[] = "Content-Type: $type";
        }
        if ($this->key !== null) {
            $headers[] = "Authorization: Bearer $this->key";
        }
        $http = ['method' => $method, 'header' => $headers, 'content' => $body ?? '', 'timeout' => $this->timeout, 'ignore_errors' => true, 'follow_location' => 0, 'protocol_version' => 1.1];
        $stream = @fopen("$this->url/v1/$path", 'rb', false, stream_context_create(['http' => $http]));
        if ($stream === false) {
            throw new LatexicException("The engine at $this->url does not answer.");
        }
        $status = 0;
        foreach (stream_get_meta_data($stream)['wrapper_data'] as $line) {
            if (preg_match('/^HTTP\/\S+ (\d+)/', $line, $m)) {
                $status = (int) $m[1];
            }
        }
        $text = stream_get_contents($stream);
        fclose($stream);
        $data = json_decode((string) $text, true);
        if (!is_array($data)) {
            throw new LatexicException("The engine gave an unexpected answer (status $status).", $status);
        }
        if ($status !== 200) {
            throw new LatexicException($data['error'] ?? "Status $status", $status, $data['code'] ?? null);
        }
        return $data;
    }

    /** @return array<string, string> */
    private static function readFolder(string $dir): array
    {
        $files = [];
        $total = 0;
        $visit = function (string $folder, string $before) use (&$visit, &$files, &$total, $dir): void {
            foreach (scandir($folder) ?: [] as $name) {
                $full = "$folder/$name";
                if (preg_match(self::SKIP, $name) || is_link($full)) {
                    continue;
                }
                if (is_dir($full)) {
                    $visit($full, "$before$name/");
                    continue;
                }
                $total += filesize($full);
                if ($total > self::MAX_FOLDER) {
                    throw new LatexicException("$dir holds more than 300 MB. Put the document in a folder of its own.");
                }
                $files[$before . $name] = (string) file_get_contents($full);
            }
        };
        $visit($dir, '');
        return $files;
    }
}
