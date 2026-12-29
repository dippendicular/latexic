# Matplotlib backend used when Latexic runs a script: plt.show() saves the open figures as images.
import os
from matplotlib.backends.backend_agg import FigureCanvasAgg as FigureCanvas, FigureManagerBase as FigureManager  # noqa: F401

_count = 0


def show(*args, **kwargs):
    global _count
    import matplotlib.pyplot as plt
    folder = os.environ.get("LATEXIC_FIGURES", "images")
    os.makedirs(folder, exist_ok=True)
    for num in plt.get_fignums():
        _count += 1
        name = f"{folder}/{os.environ.get('LATEXIC_SCRIPT', 'figure')}-{_count}.png"
        plt.figure(num).savefig(name, dpi=200, bbox_inches="tight")
        print(f"Saved {name}")
    plt.close("all")
