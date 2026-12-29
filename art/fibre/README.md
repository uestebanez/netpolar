# Picture of the fibre link

`img/fibre-off.webp` and `img/fibre-on.webp` show the south pole of the planet from orbit, without and with the light of the fibre that joins its
installations. They are a 3D scene calculated with Blender (`bpy`), with nothing taken from other pictures.

```
uv venv --python 3.13 env
uv pip install --python env/Scripts/python.exe bpy==5.3.1 pillow scipy
env/Scripts/python.exe planet.py ground <folder>/ground.exr 1600 90
env/Scripts/python.exe planet.py sites <folder>/sites.exr 1600 90
env/Scripts/python.exe planet.py fibre <folder>/fibre.exr 1600 90
env/Scripts/python.exe space.py <folder> <folder>
env/Scripts/python.exe ../story-domes/grade.py <folder>/on.png <folder>/fibre-on.jpg
```

The last one again with `off`. `planet.py` renders the ground, the lights of the installations and the fibre apart; `space.py` puts them together
over the sky and adds the air. Paths must be absolute. Use 960 and 16 instead of 1600 and 90 for a quick preview. A fifth number for `planet.py`
sets how many processor threads it uses.
