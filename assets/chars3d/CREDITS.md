# 3D characters: sources and rebuild

- Base body and heads (realistic male body, stylised male and female heads): Human Base Meshes v1.4.1 by Blender Studio, public domain (CC0). https://www.blender.org/download/demo-files/
- Everything else is made by the scripts in `assets/src/chars3d` and `assets/src/build_room.py`: face shapes, hair, hats, clothes, table props, paint, movement and the room. No generated pictures, no bought models.
- The page uses three.js 0.170 (MIT) from jsDelivr.
- To rebuild a person: `BASE_BLEND=<human base meshes .blend> OUT=<temp folder> bash assets/src/chars3d/tools/make.sh <id>`. Everybody is a recipe in `assets/src/chars3d/cast.py`. More in `assets/src/chars3d/HANDOFF.md`.
