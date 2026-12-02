# Loek-expressies

Gezichtsuitdrukkingen van de Loek-mascotte, gemaakt op basis van `images/logo.svg`.

- `svg/<kleur>/loek-<uitdrukking>.svg`: vectorbestanden (512×512)
- `png/<kleur>/loek-<uitdrukking>.png`: transparante PNG's (512×512)
- `manifest.json`: lijst van kleuren en uitdrukkingen
- `preview.html`: overzicht per kleur (gewoon dubbelklikken)

**Kleuren (10):** geel, oranje, rood, roze, paars, blauw, turquoise, groen, limoen, grijs

**Uitdrukkingen (34):** blij, lachen, knipoog, verliefd, wauw, verrast, geschrokken, verdrietig,
huilen, boos, woedend, denken, idee, verward, slapen, moe, cool, trots, tong-uit, duizelig,
verlegen, bang, vastberaden, oeps, sceptisch, kusje, ziek, feest, geslaagd, neutraal, ontroerd,
ondeugend, x-ogen (K.O.), gefocust

## Opnieuw genereren

```sh
node images/loek-expressies/generate.js      # SVG's + manifest
sh images/loek-expressies/render-png.sh      # PNG's (headless Chrome)
```

Een nieuwe kleur toevoegen kan in `COLORS` en een nieuwe uitdrukking in `E` in `generate.js`.
