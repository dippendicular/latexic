// Claude as a chat, and Claude Code in a terminal.
const code = () => latexic.terminal('claude', 'Claude Code');
chat({
  provider: 'claude',
  about: {
    name: 'Claude',
    what: 'Ask Claude about your document: to improve a paragraph, find out why it does not compile, or draft a section.',
    cost: 'The chat uses an API key from the Claude Console, and Anthropic bills your account for what you ask. The key is kept encrypted on this computer.',
    privacy: 'What you send, and the text you choose to send with it, goes to Anthropic.',
  },
  start({ box, el }) {
    if (box.querySelector('.code') || (!box.classList.contains('setup') && box.querySelector('.mine'))) return;
    box.append(el('div.code', { style: 'margin-top: 22px; padding-top: 14px; border-top: 1px solid var(--line)' },
      el('p', { textContent: 'Claude Code works in the folder of this project: it reads and changes files when you ask it to. You can sign in with a Claude plan.' }),
      el('div.row', {}, el('button', { textContent: 'Start Claude Code', onclick: code }), el('button.quiet', { textContent: 'Install it', onclick: () => latexic.terminal('npm install -g @anthropic-ai/claude-code', 'Install Claude Code') }))));
  },
});
latexic.command('code', 'Start Claude Code in this project', code);
