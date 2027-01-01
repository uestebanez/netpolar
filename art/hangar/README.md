# Picture of the hangar

`img/hangar-off.webp` and `img/hangar-on.webp` are the same 3D scene calculated with Blender (`bpy`), with nothing taken from other
pictures: the automatic freighter in the hangar of the spaceport, asleep and with its lights on. The camera does not move, so that the game can
fade from one to the other.

```
uv venv --python 3.13 env
uv pip install --python env/Scripts/python.exe bpy==5.3.1 pillow scipy
env/Scripts/python.exe hangar.py on <folder>/on.png 1600 90
env/Scripts/python.exe ../story-domes/grade.py <folder>/on.png <folder>/hangar-on.jpg
```

The same with `off`. Paths must be absolute. Use 960 and 24 instead of 1600 and 90 for a quick preview.
