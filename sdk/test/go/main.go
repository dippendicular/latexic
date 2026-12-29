package main

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"

	latexic "github.com/dippendicular/latexic/sdk/go"
)

func must[T any](v T, err error) T {
	if err != nil {
		panic(err)
	}
	return v
}
func code(err error) any {
	var e *latexic.Error
	if !errors.As(err, &e) {
		return nil
	}
	if e.Code != "" {
		return e.Code
	}
	return e.Status
}

func main() {
	d := os.Args[1]
	read := func(n string) []byte { return must(os.ReadFile(d + "/" + n)) }
	ctx := context.Background()
	tex := must(latexic.Start(&latexic.StartOptions{DataDir: os.Getenv("LATEXIC_CLI_DATA")}))
	good := must(tex.Compile(ctx, latexic.Files{"main.tex": read("good.tex"), "img/dot.png": read("dot.png")}, &latexic.Options{Log: true, SyncTeX: true}))
	bad := must(tex.CompileText(ctx, string(read("bad.tex")), nil))
	out := map[string]any{"health": tex.Health(ctx) == nil, "version": tex.Version[0] >= '0' && tex.Version[0] <= '9',
		"pdf": good.OK && bytes.HasPrefix(good.PDF, []byte("%PDF-")), "unicode": good.OK, "picture": good.OK, "log": len(good.Log) > 100, "synctex": len(good.SyncTeX) > 20,
		"badOk": bad.OK, "badFile": bad.Problems[0].File, "badLine": bad.Problems[0].Line, "badPdf": bad.PDF != nil,
		"folder": must(tex.CompilePath(ctx, d+"/folder", nil)).Main, "file": must(tex.CompilePath(ctx, d+"/two/other.tex", nil)).Main, "zip": must(tex.CompilePath(ctx, d+"/project.zip", nil)).Main}
	cite := must(tex.Citations(ctx, latexic.Files{"a.tex": []byte(`\cite{x,nobody}`), "r.bib": []byte("@misc{x, title={T}}\n@misc{z, title={U}}")}, false))
	missing := []string{}
	for _, c := range cite.Citations {
		if c.Missing {
			missing = append(missing, c.Key)
		}
	}
	out["missing"], out["unused"] = missing, cite.Unused
	headings := []string{}
	for _, h := range must(tex.Outline(ctx, latexic.Files{"main.tex": []byte(`\documentclass{article}\begin{document}\section{One}\subsection{Two}\end{document}`)}))["main.tex"] {
		headings = append(headings, h.Title)
	}
	out["headings"] = headings
	for _, e := range must(tex.Engines(ctx)) {
		if e.ID == "tectonic" {
			out["tectonic"] = e.Available
		}
	}
	out["templates"] = len(must(tex.Templates(ctx))) > 5
	_, out["letter"] = must(tex.Template(ctx, "letter")).Files["main.tex"]
	_, err := tex.Template(ctx, "no such")
	out["noTemplate"] = code(err)
	_, err = tex.CompileText(ctx, "x", &latexic.Options{Engine: "word"})
	out["noEngine"] = code(err)
	if err := tex.Close(); err != nil {
		panic(err)
	}
	out["closed"] = tex.Health(ctx) != nil
	fmt.Println(string(must(json.Marshal(out))))
}
