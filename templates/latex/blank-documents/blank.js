import { only } from '../../shared.js';

export default { id: 'blank', category: 'Slides and more', name: 'Blank', about: 'Only the essentials', files: only(String.raw`\documentclass{article}

\begin{document}

\end{document}
`) };
