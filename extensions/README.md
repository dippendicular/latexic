# Extensions

LaTeXic extensions provide commands and panels for specific workflows. Bundled extensions are stored in individual folders under `extensions/`; extensions installed by a user are stored separately so application updates do not remove them.

Each extension declares its identity, version, API version, permissions, and interface placement in `extension.json`. Its `main.js` contains the implementation. An extension may also declare an icon, shared libraries, allowed network hosts, and a category. The in-app guide under **Extensions > Make your own** describes the available APIs and the project setup.

## Permissions and network access

Extensions run in a sandbox and use the LaTeXic API for document, project, and application access. Permissions are shown before an extension is installed or enabled. Network access requires the `network` permission and is restricted to hosts declared by the extension.

The `secrets` permission provides extension-specific storage for credentials. Credentials are encrypted by the application and are not exposed to other extensions. Do not include credentials in extension files.

The Claude, OpenAI, and Llama integrations are extensions. They use their own service implementations; the shared chat library is documented in [lib/chat.js](lib/chat.js). Remote services receive data when their extension is used, subject to the extension's declared permissions.

## Extension management

Use the Extensions panel to enable, disable, install, or remove extensions. User-installed extensions are disabled until explicitly enabled. The panel also provides access to the extension folder and development guide.
