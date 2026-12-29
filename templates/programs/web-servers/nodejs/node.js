export default { id: 'node', category: 'Code', name: 'Node.js server', about: 'JavaScript without any packages', code: "import { createServer }\n  from 'node:http';\n\ncreateServer(\n  (req, res) =>\n    res.end('Hello')\n).listen(3000);", files: {
    'package.json': '{\n  "name": "my-server",\n  "private": true,\n  "type": "module",\n  "scripts": { "dev": "node --watch server.js" }\n}\n',
    'server.js': "import { createServer } from 'node:http';\n\ncreateServer((request, response) => {\n  response.setHeader('content-type', 'application/json');\n  response.end(JSON.stringify({ hello: 'world', path: request.url }));\n}).listen(3000, () => console.log('http://localhost:3000'));\n",
  } };
