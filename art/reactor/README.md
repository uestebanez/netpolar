# Picture of the reactor

`img/reactor-off.webp` and `img/reactor-on.webp` are the same 3D scene calculated with Blender (`bpy`), with nothing taken from other
pictures: a pool reactor, stopped under the emergency lights and running, with the blue glow that these reactors have under the water.
The camera does not move, so that the game can fade from one to the other.

```
uv venv --python 3.13 env
uv pip install --python env/Scripts/python.exe bpy==5.3.1 pillow scipy
env/Scripts/python.exe reactor.py on <folder>/on.png 1600 110
env/Scripts/python.exe ../story-domes/grade.py <folder>/on.png <folder>/reactor-on.jpg
```

The same with `off`. Paths must be absolute. Use 960 and 24 instead of 1600 and 110 for a quick preview.
