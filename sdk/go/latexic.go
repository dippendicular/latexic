// Package latexic compiles LaTeX and Typst to PDF with the LaTeXic engine. It needs only the standard library.
package latexic

import (
	"bufio"
	"bytes"
	"context"
	"crypto/rand"
	"crypto/sha256"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"
)

// Files holds the project: paths such as "chapters/one.tex" with their content.
type Files map[string][]byte

// Error says that the engine could not do what it was asked. Status is the HTTP status.
type Error struct {
	Status  int
	Code    string
	Message string
}

func (e *Error) Error() string { return "latexic: " + e.Message }

// Problem is something wrong in the document. File is empty and Line 0 when TeX does not say where.
type Problem struct {
	Severity string `json:"severity"` // "error" or "warning"
	File     string `json:"file"`
	Line     int    `json:"line"`
	Message  string `json:"message"`
}

func (p Problem) String() string {
	if p.File == "" {
		return p.Severity + ": " + p.Message
	}
	return fmt.Sprintf("%s:%d: %s: %s", p.File, p.Line, p.Severity, p.Message)
}

// Result is what a compile gives. OK means that there is a PDF and there are no errors.
type Result struct {
	OK       bool      `json:"ok"`
	PDF      []byte    `json:"pdf"` // can exist in spite of errors
	Problems []Problem `json:"problems"`
	Main     string    `json:"main"`
	Engine   string    `json:"engine"`
	Seconds  float64   `json:"seconds"`
	Passes   int       `json:"passes"`
	Log      string    `json:"log"`
	SyncTeX  []byte    `json:"synctex"`
}

// Options for a compile. The zero value, or nil, is fine.
type Options struct {
	Engine  string // "tectonic" (default), "pdflatex", "xelatex", "lualatex" or "typst", when the engine offers it
	Main    string // the main document; found by itself when empty
	Project string // a name: compiling it again is then faster, and replaces a compile that is still running
	Log     bool
	SyncTeX bool
}

type Citation struct {
	Key    string `json:"key"`
	Places []struct {
		File string `json:"file"`
		Line int    `json:"line"`
	} `json:"places"`
	Missing bool `json:"missing"`
	Notes   []struct {
		Level string `json:"level"`
		Text  string `json:"text"`
	} `json:"notes"`
	SuggestedDOI string `json:"suggestedDoi"`
}
type CitationReport struct {
	OK        bool       `json:"ok"`
	Citations []Citation `json:"citations"`
	BibErrors []struct {
		File    string `json:"file"`
		Line    int    `json:"line"`
		Message string `json:"message"`
	} `json:"bibErrors"`
	Unused []string `json:"unused"`
}
type Heading struct {
	Level int    `json:"level"`
	Title string `json:"title"`
	Line  int    `json:"line"`
	Kind  string `json:"kind"`
}
type EngineInfo struct {
	ID           string `json:"id"`
	Name         string `json:"name"`
	Language     string `json:"language"`
	Available    bool   `json:"available"`
	Version      string `json:"version"`
	Distribution string `json:"distribution"`
	Default      bool   `json:"default"`
}
type Template struct {
	ID       string            `json:"id"`
	Name     string            `json:"name"`
	About    string            `json:"about"`
	Category string            `json:"category"`
	Files    map[string]string `json:"files"` // only from Client.Template
}

// Client talks to an engine. It may be used from several goroutines.
type Client struct {
	HTTP    *http.Client
	Version string // of an engine that Start started
	url     string
	key     string
	once    sync.Once
	stop    func() error
}

// Connect uses an engine that is already running, on this computer or another. Documents are sent to that address.
func Connect(address, key string) *Client {
	return &Client{url: strings.TrimRight(address, "/"), key: key, HTTP: &http.Client{
		Timeout: 20 * time.Minute,
		// The document stays with the address that was given.
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}}
}

//go:embed engine.mjs
var engine []byte

// engineFile writes the engine to the user's cache, because Node reads it from a file.
func engineFile() (string, error) {
	cache, err := os.UserCacheDir()
	if err != nil {
		return "", err
	}
	sum := sha256.Sum256(engine)
	dir := filepath.Join(cache, "latexic-engine", "sdk")
	file := filepath.Join(dir, "engine-"+hex.EncodeToString(sum[:8])+".mjs")
	if old, err := os.ReadFile(file); err == nil && bytes.Equal(old, engine) {
		return file, nil
	}
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", err
	}
	temp, err := os.CreateTemp(dir, "engine-*.new")
	if err != nil {
		return "", err
	}
	defer os.Remove(temp.Name())
	_, err = temp.Write(engine)
	if err := errors.Join(err, temp.Close()); err != nil {
		return "", err
	}
	return file, os.Rename(temp.Name(), file)
}

// StartOptions for Start. The zero value, or nil, is fine.
type StartOptions struct {
	Node    string // the Node.js program; found by itself, or named by LATEXIC_NODE, when empty
	DataDir string // where packages and results are kept
}

// Start starts the engine on this computer. It stops with Close, or when this program ends.
func Start(o *StartOptions) (*Client, error) {
	if o == nil {
		o = &StartOptions{}
	}
	node := o.Node
	if node == "" {
		node = os.Getenv("LATEXIC_NODE")
	}
	if node == "" {
		node = "node"
	}
	file, err := engineFile()
	if err != nil {
		return nil, err
	}
	random := make([]byte, 24)
	if _, err := rand.Read(random); err != nil {
		return nil, err
	}
	key := hex.EncodeToString(random)
	cmd := exec.Command(node, file, "serve", "--attached")
	cmd.Env = append(os.Environ(), "LATEXIC_API_KEY="+key)
	if o.DataDir != "" {
		cmd.Env = append(cmd.Env, "LATEXIC_CLI_DATA="+o.DataDir)
	}
	cmd.Stderr = os.Stderr
	in, err := cmd.StdinPipe()
	if err != nil {
		return nil, err
	}
	out, err := cmd.StdoutPipe()
	if err != nil {
		return nil, err
	}
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("latexic: Node.js 22 or later is needed to run the engine: %w", err)
	}
	var about struct{ URL, Version string }
	line, _ := bufio.NewReader(out).ReadBytes('\n')
	if err := json.Unmarshal(line, &about); err != nil {
		in.Close()
		cmd.Wait()
		return nil, errors.New("latexic: the engine stopped at once; Node.js 22 or later is needed")
	}
	c := Connect(about.URL, key)
	c.HTTP.Transport = &http.Transport{} // a proxy cannot reach this computer
	c.Version = about.Version
	c.stop = func() error { c.HTTP.CloseIdleConnections(); in.Close(); return cmd.Wait() }
	return c, nil
}

// Close stops the engine, if Start started it.
func (c *Client) Close() (err error) {
	c.once.Do(func() {
		if c.stop != nil {
			err = c.stop()
		}
	})
	return err
}

func (c *Client) ask(ctx context.Context, method, path, kind string, body []byte, into any) error {
	req, err := http.NewRequestWithContext(ctx, method, c.url+"/v1/"+path, bytes.NewReader(body))
	if err != nil {
		return err
	}
	if kind != "" {
		req.Header.Set("Content-Type", kind)
	}
	if c.key != "" {
		req.Header.Set("Authorization", "Bearer "+c.key)
	}
	res, err := c.HTTP.Do(req)
	if err != nil {
		return fmt.Errorf("latexic: the engine does not answer: %w", err)
	}
	defer res.Body.Close()
	data, err := io.ReadAll(res.Body)
	if err != nil {
		return err
	}
	if res.StatusCode != http.StatusOK {
		var e struct{ Error, Code string }
		if json.Unmarshal(data, &e) != nil || e.Error == "" {
			e.Error = res.Status
		}
		return &Error{res.StatusCode, e.Code, e.Error}
	}
	return json.Unmarshal(data, into)
}

func project(files Files, main string) []byte {
	type binary struct {
		Base64 []byte `json:"base64"`
	}
	all := make(map[string]binary, len(files))
	for n, b := range files {
		all[n] = binary{append([]byte{}, b...)}
	}
	body, _ := json.Marshal(struct {
		Main  string            `json:"main,omitempty"`
		Files map[string]binary `json:"files"`
	}{main, all})
	return body
}

func (c *Client) compile(ctx context.Context, kind string, body []byte, o *Options) (*Result, error) {
	q := url.Values{}
	if o != nil {
		for k, v := range map[string]string{"engine": o.Engine, "main": o.Main, "project": o.Project} {
			if v != "" {
				q.Set(k, v)
			}
		}
		if o.Log {
			q.Set("log", "1")
		}
		if o.SyncTeX {
			q.Set("synctex", "1")
		}
	}
	r := &Result{}
	if err := c.ask(ctx, "POST", "compile?"+q.Encode(), kind, body, r); err != nil {
		return nil, err
	}
	return r, nil
}

// Compile makes a PDF from files. Mistakes in the document are in Problems; they are not an error.
func (c *Client) Compile(ctx context.Context, files Files, o *Options) (*Result, error) {
	main := ""
	if o != nil {
		main = o.Main
	}
	return c.compile(ctx, "application/json", project(files, main), o)
}

// CompileText makes a PDF from one document.
func (c *Client) CompileText(ctx context.Context, source string, o *Options) (*Result, error) {
	use := Options{}
	if o != nil {
		use = *o
	}
	if use.Main == "" {
		use.Main = "main.tex"
	}
	return c.Compile(ctx, Files{use.Main: []byte(source)}, &use)
}

// CompilePath makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder.
func (c *Client) CompilePath(ctx context.Context, path string, o *Options) (*Result, error) {
	info, err := os.Stat(path)
	if err != nil {
		return nil, err
	}
	if !info.IsDir() && strings.EqualFold(filepath.Ext(path), ".zip") {
		body, err := os.ReadFile(path)
		if err != nil {
			return nil, err
		}
		return c.compile(ctx, "application/zip", body, o)
	}
	var use Options
	if o != nil {
		use = *o
	}
	dir := path
	if !info.IsDir() {
		dir = filepath.Dir(path)
		if use.Main == "" {
			use.Main = filepath.Base(path)
		}
	}
	files, err := readFolder(dir)
	if err != nil {
		return nil, err
	}
	return c.Compile(ctx, files, &use)
}

var skip = regexp.MustCompile(`(?i)^(node_modules|__pycache__|\..+)$`)

func readFolder(dir string) (Files, error) {
	files := Files{}
	total := 0
	err := filepath.WalkDir(dir, func(p string, e fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if p != dir && skip.MatchString(e.Name()) {
			if e.IsDir() {
				return filepath.SkipDir
			}
			return nil
		}
		if !e.Type().IsRegular() {
			return nil
		}
		info, err := e.Info()
		if err != nil {
			return err
		}
		if total += int(info.Size()); total > 300_000_000 {
			return fmt.Errorf("latexic: %s holds more than 300 MB; put the document in a folder of its own", dir)
		}
		b, err := os.ReadFile(p)
		if err != nil {
			return err
		}
		name, err := filepath.Rel(dir, p)
		files[filepath.ToSlash(name)] = b
		return err
	})
	return files, err
}

// Citations checks citations against the .bib files. With online, also in Crossref and DataCite.
func (c *Client) Citations(ctx context.Context, files Files, online bool) (*CitationReport, error) {
	path := "citations"
	if online {
		path += "?online"
	}
	r := &CitationReport{}
	return r, c.ask(ctx, "POST", path, "application/json", project(files, ""), r)
}

// Outline gives the headings of each .tex file.
func (c *Client) Outline(ctx context.Context, files Files) (map[string][]Heading, error) {
	var r struct{ Files map[string][]Heading }
	err := c.ask(ctx, "POST", "outline", "application/json", project(files, ""), &r)
	return r.Files, err
}

func (c *Client) Engines(ctx context.Context) ([]EngineInfo, error) {
	var r struct{ Engines []EngineInfo }
	err := c.ask(ctx, "GET", "engines", "", nil, &r)
	return r.Engines, err
}

func (c *Client) Templates(ctx context.Context) ([]Template, error) {
	var r struct{ Templates []Template }
	err := c.ask(ctx, "GET", "templates", "", nil, &r)
	return r.Templates, err
}

// Template gives one template with its files.
func (c *Client) Template(ctx context.Context, id string) (*Template, error) {
	t := &Template{}
	return t, c.ask(ctx, "GET", "templates/"+url.PathEscape(id), "", nil, t)
}

func (c *Client) Health(ctx context.Context) error {
	var r struct{ OK bool }
	return c.ask(ctx, "GET", "health", "", nil, &r)
}
