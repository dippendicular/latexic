// Starts the Codex command line tool in the project's folder.
document.body.innerHTML = '<p>Codex reads and changes the files of this project when you ask it to. What you ask, and the files it reads, go to OpenAI.</p><p>What it changes shows in LaTeXic by itself, and History keeps the versions from before.</p><button class="primary" id="start">Start Codex</button> <button id="get">Install Codex</button><p class="muted">Installing uses npm, which comes with Node.js.</p>';
const start = () => latexic.terminal('codex', 'Codex');
document.getElementById('start').onclick = start;
document.getElementById('get').onclick = () => latexic.terminal('npm install -g @openai/codex', 'Install Codex');
latexic.command('start', 'Start Codex in this project', start);
latexic.command('about', 'Install Codex', () => latexic.panel.open());
