# Picture of the story

`img/story-domes.webp` is a 3D scene calculated with Blender (`bpy`), with nothing taken from other pictures.

```
uv venv --python 3.13 env
uv pip install --python env/Scripts/python.exe bpy==5.3.1 pillow scipy
env/Scripts/python.exe domes.py <folder>/scene.png 1920 48
env/Scripts/python.exe sky.py <folder>/scene.png <folder>/sky.png
env/Scripts/python.exe grade.py <folder>/sky.png <folder>/story-domes.png
```

`domes.py` builds the valley and the base, `sky.py` paints the planet behind them and `grade.py` gives the look of a photograph. Paths must
be absolute. Use 960 and 16 instead of 1920 and 48 for a quick preview.
