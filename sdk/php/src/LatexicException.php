<?php
declare(strict_types=1);

namespace Latexic;

/** The engine could not do what it was asked. `status` is the HTTP status, 0 when there was no answer. */
final class LatexicException extends \RuntimeException
{
    public function __construct(string $message, public readonly int $status = 0, public readonly ?string $reason = null)
    {
        parent::__construct($message, $status);
    }
}
