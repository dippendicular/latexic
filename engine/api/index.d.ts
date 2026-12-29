/** Paths inside a project, such as "chapters/one.tex", with their content. */
export type Files = Record<string, string | Uint8Array>;

export interface Problem {
  severity: 'error' | 'warning';
  /** Null when TeX does not say where the problem is. */
  file: string | null;
  line: number | null;
  message: string;
}

export interface CompileOptions {
  /** The project itself. Give this or `path`. */
  files?: Files;
  /** A .tex file, a folder or a .zip. */
  path?: string;
  /** The main document. Found by itself when left out. */
  main?: string;
  /** The same id for each compile of one project makes later compiles faster, and a new one replaces one in progress. */
  id?: string;
  /** `percent` is how much of the compile is done, from the pages written so far. */
  onProgress?: (message: string, percent?: number) => void;
  /** Hears of each thing that is finished: rounds, sections, pictures and pages. */
  onStep?: (step: CompileStep) => void;
  /** Called with an early PDF when references still need another pass. */
  onPreview?: (pdf: Buffer) => void;
  /** Which compiler. Default 'tectonic', and 'typst' for a .typ file. One that is not installed throws an EngineError; another is never used in its place. */
  engine?: EngineId;
  /** Where the work may be done. Default 'local'. Every engine that comes with this package is local. */
  policy?: 'local' | 'prefer-local' | 'remote';
  signal?: AbortSignal;
  /** Can shorten the engine's own time limit for this compile, in milliseconds. */
  timeLimit?: number;
}

export type CompileStep =
  | { type: 'round'; round: number; of: number; pieces: { kind: 'section' | 'image' | 'table' | 'drawing'; name: string; file: string; level: number }[] }
  /** Places in the `pieces` of the round. */
  | { type: 'done'; pieces: number[] }
  | { type: 'page'; page: number }
  | { type: 'bibliography' }
  | { type: 'write'; page: number; of: number }
  | { type: 'package'; name: string };

export interface CompileResult {
  /** True when there is a PDF and there are no errors. */
  ok: boolean;
  /** A PDF can exist in spite of errors. */
  pdf: Buffer | null;
  /** Gzipped SyncTeX data. */
  sync: Buffer | null;
  problems: Problem[];
  log: string;
  seconds: number;
  passes: number;
  main: string;
  engine: EngineId;
  /** Set when a newer compile with the same id, or `cancel`, stopped this one. The other fields are then missing. */
  cancelled?: true;
  /** The source line behind a place on a page (from 1), in points from the top left. */
  sourceAt(page: number, x: number, y: number): { file: string; line: number } | null;
}

export type EngineId = 'tectonic' | 'pdflatex' | 'xelatex' | 'lualatex' | 'typst';
export interface EngineInfo {
  id: EngineId; name: string; language: 'latex' | 'typst'; about: string;
  /** Documents for it can hold programs that it runs. */
  runsCode: boolean;
  isDefault: boolean; available: boolean;
  runtime?: 'native' | 'wasm' | 'remote'; execution?: 'local' | 'remote';
  version?: string; distribution?: string;
  /** Why it cannot be used. */
  reason?: string;
}
export const ENGINES: Record<EngineId, { name: string; language: string; about: string; runsCode?: boolean }>;
export const DEFAULT_ENGINE: EngineId;
/** `code`: UNKNOWN_ENGINE, NOT_AVAILABLE, NOT_OFFERED, WRONG_LANGUAGE, NOT_AUTHORIZED or UNKNOWN_POLICY. */
export class EngineError extends Error { code: string }

export interface EngineOptions {
  /** The engines that may be chosen. Default: all that are found. */
  engines?: EngineId[] | null;
  /** Where caches are kept. Default: a folder for this user. */
  dataDir?: string;
  /** Where the TeX programs are. They are downloaded there on first use when missing. */
  vendorDir?: string;
  /** Allow several processes to use the same dataDir. Default true. */
  shared?: boolean;
  /** Longest time for one TeX pass, in milliseconds. Default 15 minutes. */
  timeLimit?: number;
  /** Offer `engine.programs`, which runs code with this user's full rights. Default false. */
  runPrograms?: boolean;
}

export interface Engine {
  /** Mistakes in the document are in `problems`. Mistakes in the options throw an InputError. */
  compile(options: CompileOptions): Promise<CompileResult>;
  /** The engines and whether each can be used here. */
  engines(options?: { refresh?: boolean }): Promise<EngineInfo[]>;
  /** Downloads the TeX programs if they are missing. Compiling does this by itself. */
  setup(onProgress?: (message: string) => void): Promise<void>;
  /** Prepares the engine ahead of the first compile. */
  warmUp(): Promise<void>;
  cancel(id: string): void;
  /** Drops what is kept of a project between compiles. */
  forget(id: string): Promise<void>;
  /** Stops everything and removes temporary files. */
  close(): Promise<void>;
  /** Null unless the engine was made with `runPrograms`. */
  programs: any | null;
}

export function createEngine(options?: EngineOptions): Engine;

/** A mistake in what the engine was asked to do, as opposed to a mistake in the document. */
export class InputError extends Error {}

export interface Note { level: string; text: string }
export interface Citation {
  key: string;
  places: { file: string; line: number }[];
  /** True when no .bib entry or \bibitem has this key. */
  missing: boolean;
  notes: Note[];
  suggestedDoi?: string;
}
export interface CitationReport {
  ok: boolean;
  citations: Citation[];
  bibErrors: { file: string; line: number; message: string }[];
  unused: string[];
}
/** With `online`, each entry is also looked up in Crossref and DataCite. */
export function checkCitations(files: Record<string, Uint8Array>, options?: { online?: boolean; fetch?: typeof fetch }): Promise<CitationReport>;

/** The headings of LaTeX source. `level` starts at 0 and `line` at 1. */
export interface Heading { level: number; title: string; line: number; kind: 'part' | 'chapter' | 'section' | 'subsection' | 'subsubsection' }
export function outline(source: string): Heading[];
/** The headings of a whole document, following \input. `read(path)` gives a file's text or null. */
export function documentOutline(read: (path: string) => string | null, main: string): (Heading & { file: string })[];

export interface Template { id: string; name: string; about: string; category: string; files: Record<string, string> }
export const TEMPLATES: Template[];
export const CATEGORIES: any;

export function readZip(bytes: Uint8Array): { files: Record<string, Uint8Array>; skipped: string[] };
export function writeZip(files: Record<string, Uint8Array>, level?: number): Uint8Array;
/** A clean path inside a project, or null when the name cannot be used. */
export function safePath(name: string): string | null;
export function detectMain(files: Record<string, Uint8Array>): string | null;
export function readFolder(dir: string, options?: { except?: string | null }): Promise<Record<string, Uint8Array>>;
export function prepareProject(files: Files, main?: string): { files: Record<string, Uint8Array>; main: string };
/** With `parts`, files without a main document are fine: a chapter, or a .bib file. */
export function prepareProject(files: Files, main: string | undefined, options: { parts: boolean }): { files: Record<string, Uint8Array>; main: string | null };
export function loadProject(path: string, options?: { main?: string; except?: string | null }): Promise<{ dir: string | null; files: Record<string, Uint8Array>; main: string; skipped: string[] }>;
export function defaultDataDir(): string;

/** LaTeX source as blocks for a visual editor, and back. */
export function parseDocument(source: string, context?: object): any;
export function serializeDocument(nodes: any[], origin: any, options?: object): any;
