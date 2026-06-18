from pathlib import Path
import re
import sys
import xml.etree.ElementTree as ET

from PIL import Image, ImageDraw


def numbers(value: str) -> list[float]:
    return [float(item) for item in re.findall(r"[-+]?(?:\d*\.\d+|\d+\.?)(?:e[-+]?\d+)?", value)]


def render(source: Path, target: Path, size: int = 1400) -> None:
    root = ET.parse(source).getroot()
    view_box = numbers(root.attrib["viewBox"])
    x, y, width, height = view_box
    scale = size / max(width, height)
    margin = 20
    image = Image.new("RGB", (round(width * scale) + margin * 2, round(height * scale) + margin * 2), "white")
    draw = ImageDraw.Draw(image)

    for element in root.iter():
        if element.tag.rsplit("}", 1)[-1] != "polyline":
            continue
        values = numbers(element.attrib.get("points", ""))
        points = [
            (margin + (values[index] - x) * scale, margin + (values[index + 1] - y) * scale)
            for index in range(0, len(values) - 1, 2)
        ]
        if len(points) > 1:
            draw.line(points, fill=(0, 95, 39), width=max(1, round(0.3 * scale)), joint="curve")

    target.parent.mkdir(parents=True, exist_ok=True)
    image.save(target)


if __name__ == "__main__":
    render(Path(sys.argv[1]), Path(sys.argv[2]))
