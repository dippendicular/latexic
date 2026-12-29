export type Files = Record<string, string | Uint8Array>;
export interface Problem { severity: 'error' | 'warning'; file: string | null; line: number | null; message: string }
export interface CompileOptions {
  /** 'tectonic' (default), 'pdflatex', 'xelatex', 'lualatex' or 'typst', when the engine offers it. */
  engine?: string;
  /** The main document. Found by itself when left out. */
  main?: string;
  /** A name for the project: compiling it again is then faster, and replaces a compile that is still running. */
  project?: string;
  log?: boolean;
  synctex?: boolean;
  signal?: AbortSignal;
}
export interface CompileResult {
  /** True when there is a PDF and there are no errors. */
  ok: boolean;
  /** A PDF can exist in spite of errors. */
  pdf: Uint8Array | null;
  problems: Problem[];
  main: string; engine: string; seconds: number; passes: number;
  log?: string; synctex?: Uint8Array | null;
}
export interface Citation { key: string; places: { file: string; line: number }[]; missing: boolean; notes: { level: string; text: string }[]; suggestedDoi?: string }
export interface CitationReport { ok: boolean; citations: Citation[]; bibErrors: { file: string; line: number; message: string }[]; unused: string[] }
export interface Heading { level: number; title: string; line: number; kind: string }
export interface EngineInfo { id: string; name: string; language: string; available: boolean; version: string | null; distribution: string | null; default: boolean }
export interface TemplateInfo { id: string; name: string; about: string; category: string }
export class LatexicError extends Error { status: number; code: string | null }
export class Client {
  constructor(url: string, options?: { key?: string | null; timeout?: number });
  /** The version of an engine that `start` started. */
  version?: string;
  compile(files: Files, options?: CompileOptions): Promise<CompileResult>;
  compileText(source: string, options?: CompileOptions): Promise<CompileResult>;
  compilePath(path: string, options?: CompileOptions): Promise<CompileResult>;
  citations(files: Files, options?: { online?: boolean; signal?: AbortSignal }): Promise<CitationReport>;
  outline(files: Files, options?: { main?: string }): Promise<Record<string, Heading[]>>;
  engines(): Promise<EngineInfo[]>;
  templates(): Promise<TemplateInfo[]>;
  template(id: string): Promise<TemplateInfo & { files: Record<string, string> }>;
  health(): Promise<boolean>;
  close(): Promise<void>;
  [Symbol.asyncDispose](): Promise<void>;
}
export function start(options?: { node?: string; dataDir?: string; timeout?: number }): Promise<Client>;
export function connect(url: string, options?: { key?: string | null; timeout?: number }): Client;
