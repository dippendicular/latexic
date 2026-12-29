// Downloads the fonts that Typst needs in a browser, once, and checks each. scripts/build/copy-vendor.mjs puts them into the page's files.
import { createHash } from 'node:crypto';
import { access, mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FROM = 'https://raw.githubusercontent.com/typst/typst-assets/v0.14.2/'; // the version that the browser build of Typst was made with
const FILES = {
  'DejaVuSansMono-Bold.ttf': 'bce60f1b4421acd9ea51ba6623d7024ecbe6817a953e3654df62a5e6bdf8f769',
  'DejaVuSansMono.ttf': 'b4a6c3e4faab8773f4ff761d56451646409f29abedd68f05d38c2df667d3c582',
  'LICENSE': '62c7a1e35f56406896d7aa7ca52d0cc0d272ac022b5d2796e7d6905db8a3636a',
  'LibertinusSerif-Bold.otf': '0264914210ed51b3231ebc92ce529e9f2e166ba9eebf0cd4a579558690a27b64',
  'LibertinusSerif-BoldItalic.otf': '47a665259f09f554f5d133d7718cdad43ff462c6a6b2328f38023465e62d57ce',
  'LibertinusSerif-Italic.otf': '9a393d63d6e05f620d3dc0190dfd35a8ede58c0808cf0fc9de7fcb9c723e4c24',
  'LibertinusSerif-Regular.otf': 'fcf06307a77367394fcb0ccb241e59eea70dba3d732be309647611224679c733',
  'LibertinusSerif-Semibold.otf': 'a4b3f28e85881db34695c1f005e4c79233a6caf3a2bd286c9b418c025fb99308',
  'NOTICE': '2fe0ab87916eb54b6f31e17523c3d661e65b21dc558392cd3cd1c28e46255b28',
  'NewCM10-Bold.otf': 'd86a61b9956e038b51d172f0030660caf404e1adf5a3d93266ef1790c37c1a99',
  'NewCM10-BoldItalic.otf': 'ad0b8aa45ef116f5016d51aeb90aca2a7fa3640a14d3ef9c15b9e74d1a51a041',
  'NewCM10-Italic.otf': 'ecc561ea03eb21f9623a7c99a6a17e371cf8eddc53039bc347380f40ce6c4d77',
  'NewCM10-Regular.otf': '79feac95755b8df2f0be45f55bdaf6c2b3b08f58b1f67518401cf235423e0b84',
  'NewCMMath-Bold.otf': '9cf39c5665ca73d4d5921628798126daa7eec4db3b83e0ca617c224d0c0ddd56',
  'NewCMMath-Regular.otf': 'ad746f5307fed53d8e5d7d201f5054abe73f1f47c51040767d898e3481c6e648',
};
const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'typst-fonts');
await mkdir(dir, { recursive: true });
await Promise.all(Object.entries(FILES).map(async ([name, sum]) => {
  const file = path.join(dir, name);
  if (await access(file).then(() => true, () => false)) return;
  const res = await fetch(`${FROM}${/\.[ot]tf$/.test(name) ? 'files/fonts/' : ''}${name}`);
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const data = new Uint8Array(await res.arrayBuffer());
  if (createHash('sha256').update(data).digest('hex') !== sum) throw new Error(`${name} is not the file that was expected.`);
  await writeFile(`${file}.new`, data);
  await rename(`${file}.new`, file);
}));
