Gem::Specification.new do |s|
  s.name = "latexic"
  s.version = "0.1.0"
  s.summary = "Compile LaTeX and Typst to PDF from Ruby with the LaTeXic engine."
  s.license = "AGPL-3.0-only"
  s.homepage = "https://github.com/dippendicular/latexic"
  s.authors = ["LaTeXic contributors"]
  s.files = Dir["lib/**/*"] + %w[README.md LICENSE]
  s.required_ruby_version = ">= 3.0"
end
