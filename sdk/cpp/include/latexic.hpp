// LaTeXic for C++20: compiles LaTeX and Typst to PDF. Needs libcurl and nlohmann/json; Node.js 22 or later runs the engine.
#pragma once

#include <filesystem>
#include <map>
#include <memory>
#include <nlohmann/json.hpp>
#include <optional>
#include <stdexcept>
#include <string>
#include <string_view>
#include <vector>

namespace latexic {

/// Paths such as "chapters/one.tex" with their content. A std::string holds bytes as well as text.
using Files = std::map<std::string, std::string>;

/// The engine could not do what it was asked. `status` is the HTTP status, 0 when there was no answer.
struct Error : std::runtime_error {
    explicit Error(const std::string &message, long status = 0, std::string code = {}) : std::runtime_error(message), status(status), code(std::move(code)) {}
    long status;
    std::string code; ///< such as UNKNOWN_ENGINE, or empty
};

struct Problem {
    std::string severity; ///< "error" or "warning"
    std::optional<std::string> file;
    std::optional<int> line;
    std::string message;
    std::string text() const { return (file ? *file + ":" + std::to_string(line.value_or(0)) + ": " : "") + severity + ": " + message; }
};

/// What a compile gives. `ok` means that there is a PDF and there are no errors. A PDF can exist in spite of errors.
struct Result {
    bool ok = false;
    std::optional<std::string> pdf;
    std::vector<Problem> problems;
    std::string main, engine;
    double seconds = 0;
    int passes = 0;
    std::optional<std::string> log, synctex;
    /// Writes the PDF. Throws with the first error when there is none.
    void save(const std::filesystem::path &path) const;
};

struct Options {
    std::string engine;  ///< "tectonic" (default), "pdflatex", "xelatex", "lualatex" or "typst", when the engine offers it
    std::string main;    ///< the main document; found by itself when empty
    std::string project; ///< a name: compiling it again is then faster, and replaces a compile that is still running
    bool log = false;
    bool synctex = false;
};

struct StartOptions {
    std::string node;                  ///< the Node.js program; "node" or LATEXIC_NODE when empty
    std::filesystem::path engine_file; ///< engine.mjs; the one beside this SDK, or LATEXIC_ENGINE, when empty
    std::filesystem::path data_dir;    ///< where packages and results are kept
};

/// Talks to an engine. May be used from several threads. An engine that was started stops with this object.
class Client {
public:
    /// Starts the engine on this computer.
    static Client start(const StartOptions &options = {});
    /// Uses an engine that is already running, on this computer or another. Documents are sent to that address.
    static Client connect(std::string url, std::string key = {});

    Client(Client &&) noexcept;
    Client &operator=(Client &&) noexcept;
    ~Client();

    /// Mistakes in the document are in `problems`; they do not throw.
    Result compile(const Files &files, const Options &options = {}) const;
    Result compile_text(std::string_view source, const Options &options = {}) const;
    /// A folder, a .zip, or a .tex or .typ file with everything in its folder.
    Result compile_path(const std::filesystem::path &path, const Options &options = {}) const;

    /// { ok, citations, bibErrors, unused }. With `online`, entries are also looked up in Crossref and DataCite.
    nlohmann::json citations(const Files &files, bool online = false) const;
    /// { file: [{ level, title, line, kind }] }
    nlohmann::json outline(const Files &files) const;
    nlohmann::json engines() const;
    nlohmann::json templates() const;
    /// One template, with its "files".
    nlohmann::json template_files(const std::string &id) const;
    bool health() const;
    /// The version of an engine that `start` started.
    const std::string &version() const;
    /// Stops the engine now, if `start` started it.
    void close();

private:
    struct Impl;
    explicit Client(std::unique_ptr<Impl>);
    std::unique_ptr<Impl> impl_;
};

} // namespace latexic
