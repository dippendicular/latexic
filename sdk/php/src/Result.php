<?php
declare(strict_types=1);

namespace Latexic;

/** What a compile gives. `ok` means that there is a PDF and there are no errors. */
final class Result
{
    /** @param list<array{severity: string, file: ?string, line: ?int, message: string}> $problems */
    public function __construct(
        public readonly bool $ok,
        /** Can exist in spite of errors. */
        public readonly ?string $pdf,
        public readonly array $problems,
        public readonly string $main,
        public readonly string $engine,
        public readonly float $seconds,
        public readonly int $passes,
        public readonly ?string $log = null,
        public readonly ?string $synctex = null,
    ) {
    }

    /** Writes the PDF. Throws with the first error when there is none. */
    public function save(string $path): void
    {
        if ($this->pdf === null) {
            $errors = array_values(array_filter($this->problems, fn ($p) => $p['severity'] === 'error'));
            throw new LatexicException('There is no PDF. ' . ($errors[0]['message'] ?? ''));
        }
        if (file_put_contents($path, $this->pdf) === false) {
            throw new LatexicException("$path could not be written.");
        }
    }
}
