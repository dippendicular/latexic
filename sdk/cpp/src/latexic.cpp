#include "latexic.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <cstdlib>
#include <curl/curl.h>
#include <fstream>
#include <mutex>
#include <random>

#ifdef _WIN32
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#else
#include <cerrno>
#include <csignal>
#include <cstring>
#include <fcntl.h>
#include <spawn.h>
#include <sys/wait.h>
#include <unistd.h>
extern char **environ;
#endif

namespace fs = std::filesystem;
using nlohmann::json;

namespace latexic {
namespace {

constexpr char LETTERS[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

std::string to_base64(std::string_view s) {
    std::string out;
    out.reserve((s.size() + 2) / 3 * 4);
    for (size_t i = 0; i < s.size(); i += 3) {
        const size_t left = s.size() - i;
        const unsigned n = (unsigned char)s[i] << 16 | (left > 1 ? (unsigned char)s[i + 1] << 8 : 0) | (left > 2 ? (unsigned char)s[i + 2] : 0);
        out += LETTERS[n >> 18];
        out += LETTERS[n >> 12 & 63];
        out += left > 1 ? LETTERS[n >> 6 & 63] : '=';
        out += left > 2 ? LETTERS[n & 63] : '=';
    }
    return out;
}
std::string from_base64(std::string_view s) {
    std::array<int, 256> value;
    value.fill(-1);
    for (int i = 0; i < 64; i++) value[(unsigned char)LETTERS[i]] = i;
    std::string out;
    out.reserve(s.size() / 4 * 3);
    unsigned n = 0;
    int bits = 0;
    for (unsigned char c : s) {
        if (value[c] < 0) continue;
        n = n << 6 | (unsigned)value[c];
        if ((bits += 6) >= 8) out += (char)(n >> (bits -= 8) & 255);
    }
    return out;
}
std::string encode(std::string_view s) {
    std::string out;
    for (unsigned char c : s) {
        if ((c < 128 && std::isalnum(c)) || c == '-' || c == '.' || c == '_' || c == '~') out += (char)c;
        else { out += '%'; out += "0123456789ABCDEF"[c >> 4]; out += "0123456789ABCDEF"[c & 15]; }
    }
    return out;
}
std::string env(const char *name) {
#ifdef _MSC_VER
    char *v = nullptr;
    size_t n = 0;
    _dupenv_s(&v, &n, name);
    std::string s = v ? v : "";
    std::free(v);
    return s;
#else
    const char *v = std::getenv(name);
    return v ? v : "";
#endif
}
std::string utf8(const fs::path &p) {
    const auto s = p.generic_u8string();
    return {s.begin(), s.end()};
}
std::string read_file(const fs::path &p) {
    std::ifstream in(p, std::ios::binary);
    std::string s((std::istreambuf_iterator<char>(in)), {});
    if (!in) throw Error(utf8(p) + " could not be read.");
    return s;
}
bool skipped(std::string name) {
    std::transform(name.begin(), name.end(), name.begin(), [](unsigned char c) { return (char)std::tolower(c); });
    return name.starts_with(".") || name == "node_modules" || name == "__pycache__";
}
Files read_folder(const fs::path &dir) {
    Files files;
    std::uintmax_t total = 0;
    for (auto it = fs::recursive_directory_iterator(dir); it != fs::recursive_directory_iterator(); ++it) {
        if (skipped(utf8(it->path().filename())) || it->is_symlink()) { it.disable_recursion_pending(); continue; }
        if (!it->is_regular_file()) continue;
        if ((total += it->file_size()) > 300'000'000) throw Error(utf8(dir) + " holds more than 300 MB. Put the document in a folder of its own.");
        files[utf8(it->path().lexically_relative(dir))] = read_file(it->path());
    }
    return files;
}
std::string project(const Files &files, const std::string &main = {}) {
    json all = json::object();
    for (const auto &[name, content] : files) all[name] = {{"base64", to_base64(content)}};
    json body = {{"files", std::move(all)}};
    if (!main.empty()) body["main"] = main;
    return body.dump();
}
std::string random_key() {
    std::random_device device;
    std::string s;
    for (int i = 0; i < 48; i++) s += "0123456789abcdef"[device() & 15];
    return s;
}

/// The engine as a process that lives as long as its input is open.
class Process {
public:
    Process(const std::string &node, const fs::path &file, const std::string &key, const fs::path &data);
    ~Process() { stop(); }
    Process(const Process &) = delete;
    std::string read_line();
    void stop();

private:
#ifdef _WIN32
    HANDLE process_ = nullptr, in_ = nullptr, out_ = nullptr;
#else
    pid_t process_ = 0;
    int in_ = -1, out_ = -1;
#endif
};

#ifdef _WIN32
std::wstring wide(const std::string &s) {
    std::wstring w(MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), nullptr, 0), 0);
    MultiByteToWideChar(CP_UTF8, 0, s.data(), (int)s.size(), w.data(), (int)w.size());
    return w;
}
Process::Process(const std::string &node, const fs::path &file, const std::string &key, const fs::path &data) {
    SECURITY_ATTRIBUTES share{sizeof share, nullptr, TRUE};
    HANDLE child_in, child_out;
    if (!CreatePipe(&child_in, &in_, &share, 0) || !CreatePipe(&out_, &child_out, &share, 0)) throw Error("The engine could not be started.");
    SetHandleInformation(in_, HANDLE_FLAG_INHERIT, 0);
    SetHandleInformation(out_, HANDLE_FLAG_INHERIT, 0);
    std::wstring block;
    wchar_t *all = GetEnvironmentStringsW();
    for (wchar_t *p = all; *p; p += wcslen(p) + 1) if (_wcsnicmp(p, L"LATEXIC_API_KEY=", 16) && (data.empty() || _wcsnicmp(p, L"LATEXIC_CLI_DATA=", 17))) block.append(p).push_back(0);
    FreeEnvironmentStringsW(all);
    block.append(L"LATEXIC_API_KEY=" + wide(key)).push_back(0);
    if (!data.empty()) block.append(L"LATEXIC_CLI_DATA=" + data.wstring()).push_back(0);
    block.push_back(0);
    std::wstring line = L"\"" + wide(node) + L"\" \"" + file.wstring() + L"\" serve --attached";
    STARTUPINFOW start{};
    start.cb = sizeof start;
    start.dwFlags = STARTF_USESTDHANDLES;
    start.hStdInput = child_in;
    start.hStdOutput = child_out;
    start.hStdError = GetStdHandle(STD_ERROR_HANDLE);
    PROCESS_INFORMATION info{};
    const BOOL ok = CreateProcessW(nullptr, line.data(), nullptr, nullptr, TRUE, CREATE_NO_WINDOW | CREATE_UNICODE_ENVIRONMENT, block.data(), nullptr, &start, &info);
    CloseHandle(child_in);
    CloseHandle(child_out);
    if (!ok) { CloseHandle(in_); CloseHandle(out_); in_ = nullptr; throw Error("Node.js 22 or later is needed to run the engine."); }
    CloseHandle(info.hThread);
    process_ = info.hProcess;
}
std::string Process::read_line() {
    std::string s;
    char c;
    DWORD n;
    while (ReadFile(out_, &c, 1, &n, nullptr) && n && c != '\n') s += c;
    return s;
}
void Process::stop() {
    if (!process_) return;
    CloseHandle(in_);
    WaitForSingleObject(process_, INFINITE);
    CloseHandle(out_);
    CloseHandle(process_);
    process_ = nullptr;
}
#else
Process::Process(const std::string &node, const fs::path &file, const std::string &key, const fs::path &data) {
    int to[2], from[2];
    if (pipe(to)) throw Error("The engine could not be started.");
    if (pipe(from)) { ::close(to[0]); ::close(to[1]); throw Error("The engine could not be started."); }
    // Other programs that are started later must not hold these open.
    for (int f : {to[0], to[1], from[0], from[1]}) fcntl(f, F_SETFD, FD_CLOEXEC);
    posix_spawn_file_actions_t actions;
    posix_spawn_file_actions_init(&actions);
    posix_spawn_file_actions_adddup2(&actions, to[0], 0);
    posix_spawn_file_actions_adddup2(&actions, from[1], 1);
    std::vector<std::string> vars{"LATEXIC_API_KEY=" + key};
    if (!data.empty()) vars.push_back("LATEXIC_CLI_DATA=" + data.string());
    for (char **e = environ; *e; e++) if (std::strncmp(*e, "LATEXIC_API_KEY=", 16) && (data.empty() || std::strncmp(*e, "LATEXIC_CLI_DATA=", 17))) vars.emplace_back(*e);
    std::vector<std::string> words{node, file.string(), "serve", "--attached"};
    std::vector<char *> envp, argv;
    for (auto &s : vars) envp.push_back(s.data());
    for (auto &s : words) argv.push_back(s.data());
    envp.push_back(nullptr);
    argv.push_back(nullptr);
    const int failed = posix_spawnp(&process_, node.c_str(), &actions, nullptr, argv.data(), envp.data());
    posix_spawn_file_actions_destroy(&actions);
    ::close(to[0]);
    ::close(from[1]);
    in_ = to[1];
    out_ = from[0];
    if (failed) { ::close(in_); ::close(out_); process_ = 0; throw Error(std::string("Node.js 22 or later is needed to run the engine: ") + std::strerror(failed)); }
}
std::string Process::read_line() {
    std::string s;
    char c;
    for (ssize_t n; (n = ::read(out_, &c, 1)) != 0;) {
        if (n < 0) { if (errno == EINTR) continue; break; }
        if (c == '\n') break;
        s += c;
    }
    return s;
}
void Process::stop() {
    if (!process_) return;
    ::close(in_);
    int status;
    while (waitpid(process_, &status, 0) < 0 && errno == EINTR) {}
    ::close(out_);
    process_ = 0;
}
#endif

size_t collect(char *data, size_t size, size_t n, void *into) {
    static_cast<std::string *>(into)->append(data, size * n);
    return size * n;
}

} // namespace

struct Client::Impl {
    std::string url, key, version;
    std::unique_ptr<Process> process;

    json ask(const std::string &path, const std::string *body = nullptr, const char *type = nullptr) const {
        static std::once_flag once;
        std::call_once(once, [] { curl_global_init(CURL_GLOBAL_DEFAULT); });
        const std::unique_ptr<CURL, decltype(&curl_easy_cleanup)> c(curl_easy_init(), curl_easy_cleanup);
        if (!c) throw Error("libcurl could not be started.");
        curl_slist *headers = nullptr;
        if (type) headers = curl_slist_append(headers, (std::string("Content-Type: ") + type).c_str());
        if (!key.empty()) headers = curl_slist_append(headers, ("Authorization: Bearer " + key).c_str());
        headers = curl_slist_append(headers, "Expect:");
        const std::unique_ptr<curl_slist, decltype(&curl_slist_free_all)> free_headers(headers, curl_slist_free_all);
        std::string answer;
        curl_easy_setopt(c.get(), CURLOPT_URL, (url + "/v1/" + path).c_str());
        curl_easy_setopt(c.get(), CURLOPT_HTTPHEADER, headers);
        curl_easy_setopt(c.get(), CURLOPT_NOPROXY, "localhost,127.0.0.1,::1");
        curl_easy_setopt(c.get(), CURLOPT_NOSIGNAL, 1L);
        curl_easy_setopt(c.get(), CURLOPT_CONNECTTIMEOUT, 30L);
        curl_easy_setopt(c.get(), CURLOPT_TIMEOUT, 1200L);
        curl_easy_setopt(c.get(), CURLOPT_WRITEFUNCTION, collect);
        curl_easy_setopt(c.get(), CURLOPT_WRITEDATA, &answer);
        if (body) {
            curl_easy_setopt(c.get(), CURLOPT_POST, 1L);
            curl_easy_setopt(c.get(), CURLOPT_POSTFIELDS, body->data());
            curl_easy_setopt(c.get(), CURLOPT_POSTFIELDSIZE_LARGE, (curl_off_t)body->size());
        }
        const CURLcode failed = curl_easy_perform(c.get());
        if (failed) throw Error("The engine at " + url + " does not answer: " + curl_easy_strerror(failed));
        long status = 0;
        curl_easy_getinfo(c.get(), CURLINFO_RESPONSE_CODE, &status);
        json data = json::parse(answer, nullptr, false);
        if (!data.is_object()) throw Error("The engine gave an unexpected answer (status " + std::to_string(status) + ").", status);
        if (status != 200) throw Error(data.value("error", "Status " + std::to_string(status)), status, data.contains("code") && data["code"].is_string() ? data["code"].get<std::string>() : "");
        return data;
    }
    Result make(const std::string &body, const char *type, const Options &o) const {
        std::string q = "compile?";
        if (!o.engine.empty()) q += "engine=" + encode(o.engine) + "&";
        if (!o.main.empty()) q += "main=" + encode(o.main) + "&";
        if (!o.project.empty()) q += "project=" + encode(o.project) + "&";
        if (o.log) q += "log=1&";
        if (o.synctex) q += "synctex=1";
        const json r = ask(q, &body, type);
        const auto text = [&](const char *k) { return r.contains(k) && r[k].is_string() ? std::optional(r[k].get<std::string>()) : std::nullopt; };
        const auto bytes = [&](const char *k) { auto s = text(k); if (s) s = from_base64(*s); return s; };
        Result out{r.at("ok"), bytes("pdf"), {}, r.at("main"), r.at("engine"), r.at("seconds"), r.at("passes"), text("log"), bytes("synctex")};
        for (const auto &p : r.at("problems")) {
            Problem x{p.at("severity"), {}, {}, p.at("message")};
            if (p.contains("file") && p["file"].is_string()) x.file = p["file"].get<std::string>();
            if (p.contains("line") && p["line"].is_number()) x.line = p["line"].get<int>();
            out.problems.push_back(std::move(x));
        }
        return out;
    }
};

void Result::save(const fs::path &path) const {
    if (!pdf) {
        const auto first = std::find_if(problems.begin(), problems.end(), [](const Problem &p) { return p.severity == "error"; });
        throw Error("There is no PDF. " + (first == problems.end() ? "" : first->text()));
    }
    std::ofstream out(path, std::ios::binary);
    out.write(pdf->data(), (std::streamsize)pdf->size());
    if (!out.flush()) throw Error(utf8(path) + " could not be written.");
}

Client::Client(std::unique_ptr<Impl> impl) : impl_(std::move(impl)) {}
Client::Client(Client &&) noexcept = default;
Client &Client::operator=(Client &&) noexcept = default;
Client::~Client() = default;

Client Client::connect(std::string url, std::string key) {
    while (url.ends_with('/')) url.pop_back();
    auto impl = std::make_unique<Impl>();
    impl->url = std::move(url);
    impl->key = std::move(key);
    return Client(std::move(impl));
}
Client Client::start(const StartOptions &o) {
    std::string node = !o.node.empty() ? o.node : env("LATEXIC_NODE");
    if (node.empty()) node = "node";
    const std::string given = env("LATEXIC_ENGINE");
    const fs::path file = !o.engine_file.empty() ? o.engine_file : given.empty() ? fs::path(LATEXIC_ENGINE_FILE) : fs::path(given);
    if (!fs::exists(file)) throw Error("engine.mjs was not found. Give its place in StartOptions::engine_file or LATEXIC_ENGINE.");
    const std::string key = random_key();
    auto process = std::make_unique<Process>(node, file, key, o.data_dir);
    const json about = json::parse(process->read_line(), nullptr, false);
    if (!about.is_object()) throw Error("The engine stopped at once. Node.js 22 or later is needed.");
    Client client = connect(about.at("url"), key);
    client.impl_->version = about.at("version");
    client.impl_->process = std::move(process);
    return client;
}
Result Client::compile(const Files &files, const Options &o) const { return impl_->make(project(files, o.main), "application/json", o); }
Result Client::compile_text(std::string_view source, const Options &o) const {
    Options use = o;
    if (use.main.empty()) use.main = "main.tex";
    return compile({{use.main, std::string(source)}}, use);
}
Result Client::compile_path(const fs::path &path, const Options &o) const {
    if (fs::is_directory(path)) return compile(read_folder(path), o);
    if (!fs::is_regular_file(path)) throw Error(utf8(path) + " does not exist.");
    std::string ending = utf8(path.extension());
    std::transform(ending.begin(), ending.end(), ending.begin(), [](unsigned char c) { return (char)std::tolower(c); });
    if (ending == ".zip") return impl_->make(read_file(path), "application/zip", o);
    Options use = o;
    if (use.main.empty()) use.main = utf8(path.filename());
    return compile(read_folder(fs::absolute(path).parent_path()), use);
}
json Client::citations(const Files &files, bool online) const { const auto b = project(files); return impl_->ask(online ? "citations?online" : "citations", &b, "application/json"); }
json Client::outline(const Files &files) const { const auto b = project(files); return impl_->ask("outline", &b, "application/json").at("files"); }
json Client::engines() const { return impl_->ask("engines").at("engines"); }
json Client::templates() const { return impl_->ask("templates").at("templates"); }
json Client::template_files(const std::string &id) const { return impl_->ask("templates/" + encode(id)); }
bool Client::health() const { return impl_->ask("health").value("ok", false); }
const std::string &Client::version() const { return impl_->version; }
void Client::close() { impl_->process.reset(); }

} // namespace latexic
