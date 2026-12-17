# Adding real, licence-free ultrasound images

Status: the app is ready (questions support `imageCredit`, shown under the image as "Image: …").
Network: `commons.wikimedia.org` and `upload.wikimedia.org` are allowed in the **Sonopass** cloud environment.

## Rules
- Use only images whose licence allows commercial use: public domain / CC0, CC BY, CC BY-SA.
  Never Radiopaedia (CC BY-NC-SA = non-commercial), never "all rights reserved", never NC or ND licences.
- Check the licence on the file's own Commons page (`extmetadata.LicenseShortName`, `Artist`, `Credit`)
  via the API: `https://commons.wikimedia.org/w/api.php?action=query&titles=File:<name>&prop=imageinfo&iiprop=url|extmetadata&format=json`.
- Every real image gets `imageCredit`: "<Author>, <licence> (e.g. CC BY-SA 4.0), via Wikimedia Commons".
  CC BY-SA images must stay under CC BY-SA; if cropped or annotated, add "modified" to the credit.
- Remove burned-in patient names/IDs/dates if any are visible; skip images that show identifying data.
- Keep `imageCaption` neutral (no answer giveaway) and do not use the Commons file title if it names the diagnosis
  in a way that answers the question.
- Medical accuracy: the image must show exactly what the question needs; if unsure, keep the simulated image.

## Where to use real images
- Prefer questions that already have a simulated image (see `scripts/sim-images/batch1-specs.json`,
  `batch2-specs.json`) and swap in a real one when a clearly matching, correctly licensed image exists:
  gallstones with shadowing, hydronephrosis, AAA, carotid plaque, DVT, ectopic pregnancy, dermoid, etc.
- Also good for the Study Guide later.
- Store files under `public/images/<registry>/real/<question-id>.jpg` (max ~1024 px wide, JPEG q≈80).
- Keep a log in `scripts/sim-images/real-images.json`: question id, Commons file URL, author, licence, date checked.

## Prompt to start the new session
"Add real licence-free ultrasound images from Wikimedia Commons following scripts/sim-images/REAL-IMAGES-PLAN.md.
Start with SPI and RVT, show me a preview page before adding them to the app."
