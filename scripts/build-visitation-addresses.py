"""Build local address indexes from NJOGIS NG911 shapefiles, without family records."""

import argparse
import gzip
import json
import re
import struct
from collections import defaultdict
from pathlib import Path
from zipfile import ZipFile


def addresses(dbf):
    header = dbf.read(32)
    rows, header_size, row_size = struct.unpack_from("<IHH", header, 4)
    fields = dbf.read(header_size - 32)
    columns = {}
    start = 1
    for position in range(0, len(fields) - 1, 32):
        name = fields[position:position + 11].split(b"\0")[0].decode("ascii")
        size = fields[position + 16]
        columns[name] = slice(start, start + size)
        start += size
    if start != row_size:
        raise ValueError("Unexpected address table layout")
    status, primary, street, city, zipcode, lat, lng = (
        columns[name] for name in ("STATUS", "PRIMARYPT", "FULLADDR", "POST_COMM", "POST_CODE", "LAT", "LONG_")
    )
    for _ in range(rows):
        row = dbf.read(row_size)
        if row[:1] != b" " or row[status] != b"A" or row[primary] != b"Y":
            continue
        town = re.sub("[^a-z0-9]", "", row[city].decode("latin1").lower())
        address = row[street].strip().decode("latin1")
        postal = row[zipcode].strip().decode("ascii")
        if not town or not address or not row[lat].strip() or not row[lng].strip():
            continue
        latitude, longitude = float(row[lat]), float(row[lng])
        if 38 < latitude < 42 and -76 < longitude < -73:
            yield town, f"{address}\t{postal}\t{latitude:.6f}\t{longitude:.6f}"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    towns = defaultdict(set)
    with ZipFile(args.archive) as archive:
        for name in archive.namelist():
            if name.lower().endswith(".dbf"):
                with archive.open(name) as table:
                    for town, line in addresses(table):
                        towns[town].add(line)
    if not towns:
        raise ValueError("No address points found")
    args.output.mkdir(parents=True, exist_ok=True)
    # Each town is independently compressed so the API can read just the requested towns.
    index = {}
    with (args.output / "nj.bin").open("wb") as bundle:
        for town, lines in sorted(towns.items()):
            data = "\n".join(sorted(lines)).encode()
            compressed = gzip.compress(data, compresslevel=6, mtime=0)
            index[town] = [bundle.tell(), len(compressed)]
            bundle.write(compressed)
    (args.output / "nj.json").write_text(json.dumps(index, indent=2) + "\n")
    print(f"Indexed {sum(map(len, towns.values())):,} addresses in {len(towns)} postal communities.")


if __name__ == "__main__":
    main()
