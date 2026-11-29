import svgwrite
from pathlib import Path


def export_svg(
    boundary_data: dict,
    color_map: dict,
    output_path: str,
    stroke_color: str = "#222222",
    stroke_width: float = 0.8
):
    """
    Export tufting regions as an SVG vector file.

    Args:
        boundary_data: Output from generate_boundaries().
        color_map: Dictionary mapping colour IDs to HEX colours.
        output_path: Destination SVG file.
        stroke_color: Boundary line colour.
        stroke_width: Boundary line thickness.

    Returns:
        Path of the generated SVG file.
    """

    if not boundary_data:
        raise ValueError("Boundary data is empty.")

    width = int(boundary_data["image_width"])
    height = int(boundary_data["image_height"])

    if width <= 0 or height <= 0:
        raise ValueError("Invalid image dimensions.")

    output_file = Path(output_path)

    output_file.parent.mkdir(
        parents=True,
        exist_ok=True
    )

    drawing = svgwrite.Drawing(
        filename=str(output_file),
        size=(f"{width}px", f"{height}px"),
        viewBox=f"0 0 {width} {height}"
    )

    # White background.
    drawing.add(
        drawing.rect(
            insert=(0, 0),
            size=(width, height),
            fill="#FFFFFF"
        )
    )

    # Create a separate SVG group for each region.
    for region in boundary_data["boundaries"]:

        colour_id = str(region["colour_id"])

        fill_color = color_map.get(
            colour_id,
            color_map.get(
                int(region["colour_id"]),
                "#CCCCCC"
            )
        )

        points = [
            (point["x"], point["y"])
            for point in region["polygon"]
        ]

        if len(points) < 3:
            continue

        polygon = drawing.polygon(
            points=points,
            fill=fill_color,
            stroke=stroke_color,
            stroke_width=stroke_width,
            stroke_linejoin="round"
        )

        polygon.update({
            "data-region-id": str(region["region_id"]),
            "data-colour-id": colour_id
        })

        drawing.add(polygon)

    drawing.save()

    return str(output_file)