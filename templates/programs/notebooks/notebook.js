export default { id: 'notebook', category: 'Code', name: 'Jupyter notebook', about: 'Python cells, text and plots', code: "In [1]:\nimport numpy as np\nimport matplotlib\n  .pyplot as plt\n\nx = np.linspace(0, 6)\nplt.plot(x, np.sin(x))", files: {
    'notebook.ipynb': `${JSON.stringify({ cells: [
      { cell_type: 'markdown', id: 'intro', metadata: {}, source: ['# My notebook\n', '\n', 'Double-click to change this text. Formulas work too: $e^{i\\pi} + 1 = 0$.'] },
      { cell_type: 'code', execution_count: null, id: 'plot', metadata: {}, outputs: [], source: ['import numpy as np\n', 'import matplotlib.pyplot as plt\n', '\n', 'x = np.linspace(0, 6, 200)\n', 'plt.plot(x, np.sin(x))\n', 'plt.savefig("figure.pdf")'] },
    ], metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } }, nbformat: 4, nbformat_minor: 5 }, null, 1)}\n`,
    'requirements.txt': 'numpy\nmatplotlib\npandas\n',
  } };
