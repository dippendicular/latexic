// Checks the texts in this folder, and brings the discussions on GitHub up to date with them.
//   node .github/info_update/publish.mjs check
//   node .github/info_update/publish.mjs discussions   (in the workflow; needs GITHUB_TOKEN and GITHUB_REPOSITORY)
import { readFileSync, readdirSync } from 'node:fs';

const pages = (folder) => readdirSync(new URL(`${folder}/`, import.meta.url)).filter((f) => f.endsWith('.md'))
  .map((name) => ({ name: `${folder}/${name}`, text: readFileSync(new URL(`${folder}/${name}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n') }));

const wiki = pages('wiki');
const problems = [];

const discussions = pages('discussions').map(({ name, text }) => {
  const [, head, body] = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text) ?? [];
  const title = /^title: *(.+?) *$/m.exec(head ?? '')?.[1];
  const number = Number(/^number: *(\d+) *$/m.exec(head ?? '')?.[1]);
  if (!title || !number || !body?.trim()) problems.push(`${name}: needs a title, a number and a text`);
  return { name, title, number, body: body?.trim() };
});
if (new Set(discussions.map((d) => d.number)).size !== discussions.length) problems.push('discussions: two files have the same number');

const names = new Set(wiki.map((p) => p.name.slice('wiki/'.length, -'.md'.length)));
for (const { name, text } of wiki) {
  if (!text.trim()) problems.push(`${name}: is empty`);
  for (const [, link] of text.matchAll(/\[\[(?:[^\]|]*\|)?([^\]|]+)\]\]/g)) {
    if (!names.has(link.trim().replaceAll(' ', '-'))) problems.push(`${name}: no page for the link [[${link}]]`);
  }
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`${wiki.length} wiki files and ${discussions.length} discussions are fine.`);

async function github(query, variables) {
  const answer = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json', 'user-agent': 'info-update' },
    body: JSON.stringify({ query, variables }),
  });
  const { data, errors, message } = await answer.json();
  if (!answer.ok || errors) throw new Error(errors?.map((e) => e.message).join('; ') ?? message ?? `GitHub answered ${answer.status}`);
  return data;
}

if (process.argv[2] === 'discussions') {
  const [owner, repo] = process.env.GITHUB_REPOSITORY.split('/');
  for (const { name, title, number, body } of discussions) {
    const { repository } = await github('query($owner: String!, $repo: String!, $number: Int!) { repository(owner: $owner, name: $repo) { discussion(number: $number) { id title body } } }', { owner, repo, number });
    const now = repository.discussion;
    if (now.title === title && now.body.replaceAll('\r\n', '\n').trim() === body) {
      console.log(`${name}: no change`);
      continue;
    }
    await github('mutation($id: ID!, $title: String!, $body: String!) { updateDiscussion(input: { discussionId: $id, title: $title, body: $body }) { discussion { id } } }', { id: now.id, title, body });
    console.log(`${name}: updated`);
  }
}
