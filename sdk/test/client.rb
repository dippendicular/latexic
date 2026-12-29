require_relative "../ruby/lib/latexic"

d = ARGV[0]
code = lambda do |&fn|
  fn.call
  nil
rescue Latexic::Error => e
  e.code || e.status
end
out = {}
tex = Latexic.start(data_dir: ENV["LATEXIC_CLI_DATA"])
out.merge!(health: tex.health, version: tex.version.match?(/\A\d/))
good = tex.compile({ "main.tex" => File.read("#{d}/good.tex"), "img/dot.png" => File.binread("#{d}/dot.png") }, log: true, synctex: true)
out.merge!(pdf: good.ok? && good.pdf.start_with?("%PDF-"), unicode: good.ok, picture: good.ok, log: good.log.size > 100, synctex: good.synctex.bytesize > 20)
bad = tex.compile_text(File.read("#{d}/bad.tex"))
out.merge!(badOk: bad.ok, badFile: bad.problems[0].file, badLine: bad.problems[0].line, badPdf: !bad.pdf.nil?)
out[:folder] = tex.compile_path("#{d}/folder").main
out[:file] = tex.compile_path("#{d}/two/other.tex").main
out[:zip] = tex.compile_path("#{d}/project.zip").main
cite = tex.citations({ "a.tex" => '\cite{x,nobody}', "r.bib" => "@misc{x, title={T}}\n@misc{z, title={U}}" })
out.merge!(missing: cite["citations"].select { |c| c["missing"] }.map { |c| c["key"] }, unused: cite["unused"])
out[:headings] = tex.outline({ "main.tex" => '\documentclass{article}\begin{document}\section{One}\subsection{Two}\end{document}' })["main.tex"].map { |h| h["title"] }
out[:tectonic] = tex.engines.any? { |e| e["id"] == "tectonic" && e["available"] }
out[:templates] = tex.templates.size > 5
out[:letter] = tex.template("letter")["files"].key?("main.tex")
out[:noTemplate] = code.call { tex.template("no such") }
out[:noEngine] = code.call { tex.compile_text("x", engine: "word") }
tex.close
out[:closed] = code.call { tex.health }&.zero?
puts JSON.generate(out)
