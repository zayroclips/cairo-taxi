# Cairo Taxi 4.0 model sources

- `walker.b116.glb`: Casual Walker by tevy, CC0 1.0. Source: https://tevy.dev/models/casual-walker . Original: https://tevy.dev/models/casual-walker/v1/lod2.glb . Local conversion: unpacked meshoptimizer and Basis textures, resized textures to 512 pixels and stored as JPEG; mesh and rig unchanged. Credit retained for provenance.

License deed: https://creativecommons.org/publicdomain/zero/1.0/

## Traffic models

The following models were released by Mint under CC0 1.0 Universal. They are independent library assets, not extracted game geometry. b756: the traffic GLBs were replaced with the FULL-quality versions of the same CC0 models (about 19k triangles each, three PBR maps: base colour, ORM, normal). They are simplified locally to ~45% of the triangles and the maps are re-encoded at 512px JPEG, so each car is 430-840KB instead of 1.6-2.2MB. The Thai tuk tuk is a visual stand-in, not a claim that it is an exact Cairo vehicle.

- `1980s-boxy-sedan-lod.glb`: [model and license](https://mint.gg/free-3d-models/1980s-boxy-sedan); [original GLB](https://cdn.mint.gg/owned-artifacts/6dded84be505dbbd23abc4903f2f29f208f91e6af8d09ddb533382c1d571e8fb); original SHA-256 `b5964d0333eceb1c3388382fce8bc650c0cc7add3df2a7767340946fe75a04cb`.
- `teal-compact-hatchback-lod.glb`: [model and license](https://mint.gg/free-3d-models/teal-compact-hatchback); [original GLB](https://cdn.mint.gg/owned-artifacts/dad48eff30179579d60783af77430167b8331effeb817a29acf9330d67e6f2c1); original SHA-256 `2c76a7b21e214308b4b941ce457a7cd5acee422e5bf0030657a0c7c5e064c62f`.
- `white-taxi-sedan-lod.glb`: [model and license](https://mint.gg/free-3d-models/white-taxi-sedan); [original GLB](https://cdn.mint.gg/owned-artifacts/9dcd51cfe5e885605faf5c3903454359aa2ab33c771b12c433a623e10eec1862); original SHA-256 `8c7e0b97e3e23dfaea5767481f8bbcacbe512c8119f4ce17e169e105e4c7bfaa`.
- `egyptian-microbus-lod.glb`: [model and license](https://mint.gg/free-3d-models/egyptian-microbus); [original GLB](https://cdn.mint.gg/owned-artifacts/005b144b54335d5537cbc172e7ad7b53228335a6a8c55571dfbffc1c9a2d6f96); original SHA-256 `b7c91b8f576cb8ce8f88eb62e5382a442a515aacf51d35bee196a59dab9fd8bd`.
- `thai-tuk-tuk-lod.glb`: [model and license](https://mint.gg/free-3d-models/thai-tuk-tuk); [original GLB](https://cdn.mint.gg/owned-artifacts/daa5c08153d1e6b570f7ed98817df3df5e7558d385badd008fdd63da63425c56); original SHA-256 `70389c937db7ea817aff0047679b52e5141eff00ccac46b260724b2d00b63d43`.
- `city-transit-bus-lod.glb`: [model and license](https://mint.gg/free-3d-models/city-transit-bus); [original GLB](https://cdn.mint.gg/owned-artifacts/61cc50d5a53f04b70873b4048280e19dcd3c07806ef19a7b7fe96adb1ad4b49a); original SHA-256 `2498c2f138bc887eabe8faaaef969f859dd99b82ba788be438095f773dac713f`.
- `japanese-kei-truck-lod.glb`: [model and license](https://mint.gg/free-3d-models/japanese-kei-truck); [original GLB](https://cdn.mint.gg/owned-artifacts/b3298171459dd239a32bbba530f8a27eaf8742d85cd0e9f4ab5ed268190694fe); original SHA-256 `752f6770d46a3815647af2bef141d05206af5d75a7cddeaf7bb3c15b0b0abd6d`.
- `naked-street-motorcycle-lod.glb`: [model and license](https://mint.gg/free-3d-models/naked-street-motorcycle); [original GLB](https://cdn.mint.gg/owned-artifacts/1a489ccf8bd4dc23a1dadc56c7fd313bb452816738e3024137ea7582ff85206e); original SHA-256 `071adf4b02419fdd9b36a5e851f6b7a22d17ac549c3cbf89cf6f94be1152ffee`.
- `cairo-style-rickshaw.b117-lod.glb`: [model and license](https://mint.gg/free-3d-models/auto-rickshaw); [original GLB](https://cdn.mint.gg/owned-artifacts/ac31c37e78c0bcc5af1b7a5f1066529ac9cc0fe09e390e2da34b03773446df6f); original SHA-256 `05b14288bd131c524a3383235c74b6b2820af9f111710b0b24b364ea0075bc11`. Closer to the Cairo silhouette, with a black soft canopy and single front wheel; not a scan of an Egyptian vehicle.
- `walker-colors-*.b117.jpg`: recolored base-color textures derived from the tevy Casual Walker CC0 atlas. Clothing and skin are processed separately; geometry, UVs and rig are unchanged.

## Player taxi (b960–b966)

- `yellow-taxi-cab.glb` (QA-only, `?taximodel=cab` original): [model and license](https://mint.gg/free-3d-models/yellow-taxi-cab); [original GLB](https://cdn.mint.gg/owned-artifacts/6b6203883c279bfad13d080cf069b777eb0ae4cc70e04533f9e52360c744ad91); original SHA-256 `66a228670e428c806218959c4f68c6b12568c4148f8faa79299d60f4ba2302cf`.
- `yellow-taxi-cab-lod.glb` (default player taxi since b960): the same CC0 model, textures re-encoded at 512px JPEG. b965 removes the model's own roof sign from the mesh (231 triangles, all geometry above y=0.2855 inside the sign footprint) and rewrites the buffer with only the geometry and image views still referenced; no geometry is added. Local SHA-256 `558bf551ccacd614ebf44b36345a18daae15464b4a780e27cee37145c23af5df` (914,756 bytes, 18,627 triangles). CC0 1.0 — attribution kept for provenance, not required by the licence.
