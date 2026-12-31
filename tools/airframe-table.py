"""Pack FAA airframe and physical data for the local nearest-model search.

Run at the project root with pymupdf and openpyxl. Inputs in .local/type-data
are JO 7360.1K Appendix A and the FAA October 2024 ACD spreadsheet.
Neither the lookup nor the build submits flight details to a remote service.
"""
import json
import re
from collections import defaultdict
from pathlib import Path
import openpyxl
import pymupdf

folder = Path(".local/type-data")
groups = defaultdict(list)
models = defaultdict(list)
seen = set()
current = None
with pymupdf.open(folder / "designators.pdf") as document:
    for page in document[9:121]:
        words = page.get_text("words")
        # Reading order follows the rows, even when the designator is
        # vertically centered between many alternate manufacturer names.
        for x, y, _, _, word, *_ in words:
            if not 114 < y < 720:
                continue
            if 65 <= x < 114 and not word.startswith("@") and word != "Designator":
                current = word.rstrip("*")
            elif x >= 322 and current:
                if x < 325 or not models[current]:
                    models[current].append("")
                models[current][-1] = (models[current][-1] + " " + word).strip()
        for x, y, _, _, code, *_ in words:
            if not (65 <= x < 114 and 114 < y < 720) or code.startswith("@") or code == "Designator":
                continue
            code = code.rstrip("*")
            assert re.fullmatch(r"[A-Z0-9]{1,4}", code) and code not in seen, code
            seen.add(code)
            cells = sorted((u, t) for u, v, _, _, t, *_ in words if 106 < u < 287 and abs(y-v) < 3)
            if not cells:
                assert code in {"BALL", "GLID", "GYRO", "PARA", "SHIP", "UHEL", "ULAC", "ZZZZ"}
                continue
            airframe, engine, wake = [cell[1] for cell in cells[:3]]
            kind = {"Fixed-wing": "F", "Helicopter": "H", "Powered-lift": "V", "Gyroplane": "G"}[airframe.lstrip("@$")]
            # Group small+, large, heavy and super separately. Retain the
            # consolidated wake class when available to split large jets.
            motor, weight = engine.split("/")
            assert re.fullmatch(r"(\d+|C)[JEPTR]", motor), code
            if not weight:
                weight = {"Light": "S", "Medium": "L", "Heavy": "H"}.get(wake, "S")
            band = next((v for x, v in cells if 240 < x < 263), "-")
            groups[kind+motor+weight.replace("S+", "M")+band].append(code)
assert len(seen) == 2707, len(seen)
assert models.keys() == seen
dimensions = {}
names = {}
for code, alternatives in models.items():
    # Keep one-to-one names. A designator can cover dozens of distinct
    # products, so never select the first manufacturer arbitrarily.
    if len(alternatives) != 1 or "," not in alternatives[0]:
        continue
    manufacturer, model = alternatives[0].split(",", 1)
    if manufacturer == "(any manufacturer)":
        continue
    maker = manufacturer if len(manufacturer) < 4 else manufacturer.title().replace("'S", "'s")
    names[code] = maker + " " + model.strip()
sheet = openpyxl.load_workbook(folder / "acd.xlsx", read_only=True, data_only=True)["ACD_Data"]
rows = sheet.values
head = next(rows)
assert head[0] == "ICAO_Code" and head[17] == "Length_ft"
for row in rows:
    code = str(row[0]).strip()
    span, length = row[16] or row[15], row[17]
    if code in seen and row[3]:
        names[code] = " ".join(row[3].split())
    if not (code in seen and all(isinstance(n, (int, float)) and 0 < n < 360 for n in [span, length])):
        continue
    dimensions[code] = [round(x * .3048, 2) for x in (span, length)]

# Short family labels for recurring multi-model codes in regional traffic.
names.update({
    "DH3T":"DHC-3 Turbo Otter", "T206":"Cessna T206", "A139":"Leonardo AW139",
    "B407":"Bell 407", "E300":"Extra 300 series", "EC20":"Airbus H120",
    "H500":"Hughes 500 series", "AS50":"Airbus AS350 / H125", "EC45":"EC145 / H145",
    "F260":"SF.260 series", "R66":"Robinson R66", "SLG2":"Sling 2",
    "ACAM":"Air Cam", "B58T":"Beechcraft Baron 58P / 58TC", "BK17":"BK117",
    "CC11":"CubCrafters CC-11", "CH60":"CH 601 Zodiac", "CH75":"CH 750",
    "DA62":"Diamond DA62", "EC30":"Airbus EC130 / H130", "EFOX":"Eurofox",
    "GLST":"GlaStar / Sportsman", "GX":"Remos GX", "H46":"CH-46 Sea Knight",
    "H60":"Sikorsky H-60 series", "M7":"Maule M-7", "GLID":"Glider",
    "GYRO":"Ultralight gyroplane", "UHEL":"Ultralight helicopter", "ULAC":"Ultralight aircraft"
})
packed = {"groups": {k: " ".join(v) for k, v in sorted(groups.items())}, "dimensions": dimensions, "names": names}
Path("src/type-data.json").write_text(json.dumps(packed, separators=(",", ":"))+"\n")
print(sum(map(len,groups.values())), "classified codes,", len(dimensions), "with dimensions,", len(names), "labels")
