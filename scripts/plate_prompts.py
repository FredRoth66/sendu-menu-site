"""Build Higgsfield batch requests from supabase/seed/plate_art.txt.  python3 plate_prompts.py plate_art.txt outdir"""
import json, sys, os
SHOT = ("Overhead photo from directly above, 90 degrees: {what}. Restaurant portion, centered, isolated on pure white "
        "seamless background, soft diffused top light, faint contact shadow. No plate, utensils, garnish, props or text. "
        "Photorealistic food photography, fills 80% of frame.")
CUP = ("Overhead photo from directly above, 90 degrees: a small plain white ceramic ramekin filled with {what}. Centered, "
       "isolated on pure white seamless background, soft diffused top light, faint contact shadow. No plate, spoon, props "
       "or text. Photorealistic, fills 80% of frame.")
BASE = ("Overhead photo from directly above, 90 degrees: {what}. Centered, isolated on pure white seamless background, soft "
        "diffused light, faint shadow. Empty, no food, no props, no text. Photorealistic, fills 92% of frame.")
rows = []
for line in open(sys.argv[1], encoding="utf-8"):
    line = line.strip()
    if not line or line.startswith("#"): continue
    name, what, size, layer, style = [x.strip() for x in line.split("|")][:5]
    rows.append(dict(name=name, what=what, size=float(size), layer=int(layer), style=style))
os.makedirs(sys.argv[2], exist_ok=True)
for b in range(0, len(rows), 12):
    reqs = []
    for i, r in enumerate(rows[b:b + 12], start=b):
        tpl = CUP if r["style"] == "cup" else BASE if r["style"] == "base" else SHOT
        reqs.append({"index": i, "params": {"model": "flux_2", "variant": "pro", "use_unlim": False,
                     "use_case": "product", "aspect_ratio": "1:1", "prompt": tpl.format(what=r["what"])}})
    json.dump({"requests": reqs}, open(f"{sys.argv[2]}/batch{b // 12}.json", "w"))
json.dump(rows, open(f"{sys.argv[2]}/rows.json", "w"))
print(len(rows), "rows,", -(-len(rows) // 12), "batches")
