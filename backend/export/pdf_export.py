from pathlib import Path

from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.colors import HexColor, black, white


def export_pdf(
    boundary_data: dict,
    color_map: dict,
    output_path: str,
    design_name: str = "Tufting Pattern"
):
    """
    Export tufting boundaries as a printable PDF.
    """

    if not boundary_data:
        raise ValueError("Boundary data is empty.")

    width = int(boundary_data["image_width"])
    height = int(boundary_data["image_height"])

    if width <= 0 or height <= 0:
        raise ValueError("Invalid image dimensions.")

    output_file = Path(output_path)
    output_file.parent.mkdir(parents=True, exist_ok=True)

    page_width, page_height = landscape(A4)

    pdf = canvas.Canvas(
        str(output_file),
        pagesize=landscape(A4)
    )

    # Title
    pdf.setFont("Helvetica-Bold", 18)
    pdf.drawString(35, page_height - 40, design_name)

    pdf.setFont("Helvetica", 9)
    pdf.drawString(
        35,
        page_height - 58,
        f"Design size: {width} x {height} pixels"
    )

    # Available drawing area
    margin = 35
    top_space = 85

    available_width = page_width - (margin * 2)
    available_height = page_height - top_space - margin

    scale = min(
        available_width / width,
        available_height / height
    )

    draw_width = width * scale
    draw_height = height * scale

    offset_x = (page_width - draw_width) / 2
    offset_y = margin + (available_height - draw_height) / 2

    # White design background
    pdf.setFillColor(white)
    pdf.rect(
        offset_x,
        offset_y,
        draw_width,
        draw_height,
        fill=1,
        stroke=0
    )

    # Draw every region
    for region in boundary_data["boundaries"]:

        colour_id = region["colour_id"]

        fill_color = color_map.get(
            str(colour_id),
            color_map.get(colour_id, "#CCCCCC")
        )

        points = region["polygon"]

        if len(points) < 3:
            continue

        path = pdf.beginPath()

        first_x = offset_x + points[0]["x"] * scale
        first_y = offset_y + draw_height - points[0]["y"] * scale

        path.moveTo(first_x, first_y)

        for point in points[1:]:

            x = offset_x + point["x"] * scale
            y = offset_y + draw_height - point["y"] * scale

            path.lineTo(x, y)

        path.close()

        pdf.setFillColor(HexColor(fill_color))
        pdf.setStrokeColor(black)
        pdf.setLineWidth(0.5)

        pdf.drawPath(
            path,
            fill=1,
            stroke=1
        )

    # Footer
    pdf.setFont("Helvetica", 8)
    pdf.drawString(
        35,
        18,
        f"Total regions: {boundary_data['total_regions']}"
    )

    pdf.save()

    return str(output_file)