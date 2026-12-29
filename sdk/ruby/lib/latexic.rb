# frozen_string_literal: true

require "json"
require "net/http"
require "securerandom"
require "uri"

# Compiles LaTeX and Typst to PDF. Ruby 3.0 or later. The engine is in latexic/engine.mjs.
#
#   Latexic.start do |tex|
#     tex.compile_text('\documentclass{article}\begin{document}Hello\end{document}').save("hello.pdf")
#   end
module Latexic
  # The engine could not do what it was asked. +status+ is the HTTP status, 0 when there was no answer.
  class Error < StandardError
    attr_reader :status, :code

    def initialize(message, status: 0, code: nil)
      super(message)
      @status = status
      @code = code
    end
  end

  Problem = Struct.new(:severity, :file, :line, :message, keyword_init: true) do
    def to_s = file ? "#{file}:#{line}: #{severity}: #{message}" : "#{severity}: #{message}"
  end

  # What a compile gives. +ok+ means that there is a PDF and there are no errors. A PDF can exist in spite of errors.
  Result = Struct.new(:ok, :pdf, :problems, :main, :engine, :seconds, :passes, :log, :synctex, keyword_init: true) do
    alias_method :ok?, :ok

    # Writes the PDF. Raises with the first error when there is none.
    def save(path)
      raise Error, "There is no PDF. #{problems.find { |p| p.severity == 'error' }}" unless pdf

      File.binwrite(path, pdf)
      path
    end

    def inspect = "#<Latexic::Result ok=#{ok} main=#{main} problems=#{problems.map(&:to_s)}>"
  end

  # Uses an engine that is already running, on this computer or another. Documents are sent to that address.
  def self.connect(url, key: nil, timeout: 1200) = Client.new(url, key: key, timeout: timeout)

  # Starts the engine on this computer. It stops with +close+, at the end of the block, or when this program ends.
  def self.start(node: nil, data_dir: nil, timeout: 1200)
    program = node || (ENV["LATEXIC_NODE"].to_s.empty? ? "node" : ENV["LATEXIC_NODE"])
    key = SecureRandom.hex(24)
    env = { "LATEXIC_API_KEY" => key }
    env["LATEXIC_CLI_DATA"] = data_dir.to_s if data_dir
    begin
      pipe = IO.popen(env, [program, File.join(__dir__, "latexic", "engine.mjs"), "serve", "--attached"], "r+")
    rescue SystemCallError => e
      raise Error, "Node.js 22 or later is needed to run the engine: #{e.message}"
    end
    line = pipe.gets
    raise Error, "The engine stopped at once. Node.js 22 or later is needed." unless line

    about = JSON.parse(line)
    client = Client.new(about["url"], key: key, timeout: timeout, pipe: pipe, version: about["version"])
    return client unless block_given?

    begin
      yield client
    ensure
      client.close
    end
  end

  # Talks to an engine. Made by Latexic.start or Latexic.connect. May be used from several threads.
  class Client
    SKIP = /\A(node_modules|__pycache__|\..*)\z/i.freeze
    MAX_FOLDER = 300_000_000
    private_constant :SKIP, :MAX_FOLDER

    # The version of an engine that Latexic.start started.
    attr_reader :version

    def initialize(url, key: nil, timeout: 1200, pipe: nil, version: nil)
      @url = url.to_s.sub(%r{/+\z}, "")
      @key = key
      @timeout = timeout
      @pipe = pipe
      @version = version
    end

    # Makes a PDF from { "main.tex" => "text", "logo.png" => bytes }. Mistakes in the document are in +problems+; they do not raise.
    # +project+ is a name for the project: compiling it again is then faster, and replaces a compile that is still running.
    def compile(files, main: nil, **options) = make(project_of(files, main), "application/json", **options)

    # Makes a PDF from one document.
    def compile_text(source, main: "main.tex", **options) = compile({ main => source }, main: main, **options)

    # Makes a PDF from a folder, a .zip, or a .tex or .typ file with everything in its folder.
    def compile_path(path, main: nil, **options)
      path = path.to_s
      return compile(read_folder(path), main: main, **options) if File.directory?(path)
      raise Errno::ENOENT, path unless File.file?(path)
      return make(File.binread(path), "application/zip", main: main, **options) if File.extname(path).downcase == ".zip"

      compile(read_folder(File.dirname(path)), main: main || File.basename(path), **options)
    end

    # Checks citations against the .bib files. With +online+, also in Crossref and DataCite.
    def citations(files, online: false) = ask("POST", "citations#{'?online' if online}", project_of(files), "application/json")

    # The headings of each .tex file.
    def outline(files) = ask("POST", "outline", project_of(files), "application/json")["files"]
    def engines = ask("GET", "engines")["engines"]
    def templates = ask("GET", "templates")["templates"]

    # One template, with its "files".
    def template(id) = ask("GET", "templates/#{URI.encode_www_form_component(id).gsub('+', '%20')}")
    def health = ask("GET", "health")["ok"] == true

    # Stops the engine, if Latexic.start started it.
    def close
      pipe, @pipe = @pipe, nil
      return unless pipe

      pipe.close_write
      pipe.read
      pipe.close
    end

    private

    def make(body, type, main: nil, engine: nil, project: nil, log: false, synctex: false)
      query = URI.encode_www_form({ main: main, engine: engine, project: project, log: log ? 1 : nil, synctex: synctex ? 1 : nil }.compact)
      r = ask("POST", "compile?#{query}", body, type)
      Result.new(ok: r["ok"], pdf: bytes(r["pdf"]), main: r["main"], engine: r["engine"], seconds: r["seconds"], passes: r["passes"], log: r["log"], synctex: bytes(r["synctex"]),
                 problems: r["problems"].map { |p| Problem.new(severity: p["severity"], file: p["file"], line: p["line"], message: p["message"]) })
    end

    def bytes(base64) = base64&.unpack1("m0")

    def project_of(files, main = nil)
      all = files.to_h { |name, content| [name, { base64: [content.to_s].pack("m0") }] }
      JSON.generate({ main: main, files: all }.compact)
    end

    def ask(method, path, body = nil, type = nil)
      uri = URI("#{@url}/v1/#{path}")
      request = Net::HTTP.const_get(method.capitalize).new(uri)
      request["Content-Type"] = type if type
      request["Authorization"] = "Bearer #{@key}" if @key
      request.body = body if body
      # A proxy cannot reach this computer.
      proxy = %w[localhost 127.0.0.1 ::1].include?(uri.hostname) ? nil : :ENV
      begin
        answer = Net::HTTP.start(uri.hostname, uri.port, proxy, use_ssl: uri.scheme == "https", open_timeout: 30, read_timeout: @timeout, write_timeout: @timeout, max_retries: 0) { |http| http.request(request) }
      rescue Timeout::Error
        raise Error, "The engine took too long to answer."
      rescue SystemCallError, SocketError, IOError, OpenSSL::SSL::SSLError => e
        raise Error, "The engine at #{@url} does not answer: #{e.message}"
      end
      data = begin
        JSON.parse(answer.body.to_s)
      rescue JSON::ParserError
        {}
      end
      status = answer.code.to_i
      raise Error.new(data["error"] || "Status #{status}", status: status, code: data["code"]) unless status == 200

      data
    end

    def read_folder(dir)
      files = {}
      total = 0
      visit = lambda do |folder, before|
        Dir.children(folder).each do |name|
          full = File.join(folder, name)
          next if SKIP.match?(name) || File.symlink?(full)

          if File.directory?(full)
            visit.call(full, "#{before}#{name}/")
          elsif File.file?(full)
            total += File.size(full)
            raise Error, "#{dir} holds more than 300 MB. Put the document in a folder of its own." if total > MAX_FOLDER

            files[before + name] = File.binread(full)
          end
        end
      end
      visit.call(dir, "")
      files
    end
  end
end
