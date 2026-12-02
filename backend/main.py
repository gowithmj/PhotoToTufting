from fastapi.responses import FileResponse
from export.print_ready import create_print_image, PAPER_SIZES_MM


import io
import json
import uuid
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from pillow_heif import register_heif_opener

from pydantic import BaseModel
from fastapi import FastAPI, UploadFile, File, HTTPException, Query
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from image_processing.pipeline import process_image
from image_processing.yarn_matching import load_yarn_palette
from export.project_export import save_project_json
from export.numbered_outline import generate_numbered_outline


BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "outputs"

register_heif_opener()

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)


# --------------------------------------------------
# REQUEST MODELS
# --------------------------------------------------

class ReplaceColourRequest(BaseModel):
    image_id: str
    old_yarn_id: str
    new_yarn_id: str


# --------------------------------------------------
# FASTAPI APPLICATION
# --------------------------------------------------

app = FastAPI(
    title="Photo to Tufting Studio",
    description="Convert photographs into editable tufting patterns.",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://photo-to-tufting.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.mount(
    "/outputs",
    StaticFiles(directory=str(OUTPUT_DIR)),
    name="outputs"
)


# --------------------------------------------------
# HOME
# --------------------------------------------------

@app.get("/")
def home():
    return {
        "message": "Welcome to Photo to Tufting Studio!",
        "status": "Backend is running"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "application": "Photo to Tufting Studio"
    }


# --------------------------------------------------
# PROCESS IMAGE
# --------------------------------------------------

@app.post("/process")
async def process_photo(
    file: UploadFile = File(...),
    n_colors: int = 10,
    min_region_size: int = 50,
    selected_yarn_ids: list[str] | None = Query(default=None)
):

    if n_colors < 2 or n_colors > 18:
        raise HTTPException(
            status_code=400,
            detail="Choose between 2 and 18 yarn colours."
        )

    if selected_yarn_ids is not None:

        if len(selected_yarn_ids) != n_colors:
            raise HTTPException(
                status_code=400,
                detail="The number of selected yarn colours must match the colour count."
            )

        if len(set(selected_yarn_ids)) != len(selected_yarn_ids):
            raise HTTPException(
                status_code=400,
                detail="Duplicate yarn colours are not allowed."
            )

    if min_region_size < 1 or min_region_size > 10000:
        raise HTTPException(
            status_code=400,
            detail="Invalid minimum region size."
        )

    allowed_types = {
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/heic",
        "image/heif",
    }

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Upload a JPG, PNG, WEBP, HEIC, or HEIF image."
        )

    contents = await file.read()

    if len(contents) > 10 * 1024 * 1024:
        raise HTTPException(
            status_code=413,
            detail="Image must be smaller than 10 MB."
        )

    if not contents:
        raise HTTPException(
            status_code=400,
            detail="Uploaded image is empty."
        )

    try:

        image_array = np.frombuffer(
            contents,
            dtype=np.uint8
        )

        if file.content_type in {"image/heic", "image/heif"}:
            image = cv2.cvtColor(
                np.array(Image.open(io.BytesIO(contents)).convert("RGB")),
                cv2.COLOR_RGB2BGR,
            )
        else:
            image = cv2.imdecode(
                image_array,
                cv2.IMREAD_COLOR
            )

        if image is None:
            raise HTTPException(
                status_code=400,
                detail="Unable to read this image."
            )

        # STEP 1: Process photograph.
        result = process_image(
            image,
            n_colors=n_colors,
            min_region_size=min_region_size,
            selected_yarn_ids=selected_yarn_ids
        )

        image_id = str(uuid.uuid4())

        # STEP 2: Save pixel-level data for colour replacement.
        pattern_data_path = OUTPUT_DIR / f"{image_id}_pattern_data.npz"

        np.savez_compressed(
            str(pattern_data_path),
            cleaned_map=result["cleaned_map"],
            region_map=result["region_map"],
            source_palette=result["source_palette"]
        )

        # STEP 3: Save colour preview.
        preview_filename = f"{image_id}_preview.png"
        preview_path = OUTPUT_DIR / preview_filename

        success = cv2.imwrite(
            str(preview_path),
            result["preview"]
        )

        if not success:
            raise HTTPException(
                status_code=500,
                detail="Could not save preview."
            )

        # STEP 4: Prepare project information.
        image_dimensions = {
            "width": int(result["preview"].shape[1]),
            "height": int(result["preview"].shape[0])
        }

        settings = {
            "number_of_colours": n_colors,
            "minimum_region_size": min_region_size,
            "selected_yarn_ids": selected_yarn_ids
        }

        # STEP 5: Save project JSON.
        project_path = save_project_json(
            image_id=image_id,
            image_dimensions=image_dimensions,
            settings=settings,
            yarn_mapping=result["yarn_mapping"],
            regions=result["regions"],
            boundaries=result["boundaries"],
            output_dir=OUTPUT_DIR
        )

        # STEP 6: Generate numbered outline.
        numbered_outline_path = (
            OUTPUT_DIR / f"{image_id}_numbered_outline.png"
        )

        generate_numbered_outline(
            region_map=result["region_map"],
            regions=result["regions"],
            yarn_mapping=result["yarn_mapping"],
            output_path=numbered_outline_path
        )

        # STEP 7: Return all project URLs.
        return {
            "status": "success",
            "image_id": image_id,
            "message": "Tufting pattern, project data and numbered outline saved successfully.",
            "settings": settings,
            "image_dimensions": image_dimensions,
            "total_regions": result["boundaries"]["total_regions"],
            "total_yarn_colours": len(result["matched_palette"]),
            "yarn_mapping": result["yarn_mapping"],
            "preview_url": f"/outputs/{preview_filename}",
            "project_json_url": f"/outputs/{project_path.name}",
            "numbered_outline_url": f"/outputs/{image_id}_numbered_outline.png"
        }

    except HTTPException:
        raise

    except ValueError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Image processing failed: {str(error)}"
        )

    finally:
        await file.close()


# --------------------------------------------------
# REPLACE YARN COLOUR
# --------------------------------------------------

@app.post("/replace-colour")
def replace_yarn_colour(request: ReplaceColourRequest):

    image_id = request.image_id

    # STEP 1: Validate image ID.
    try:
        uuid.UUID(image_id)

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid image ID."
        )

    old_yarn_id = request.old_yarn_id
    new_yarn_id = request.new_yarn_id

    if old_yarn_id == new_yarn_id:
        raise HTTPException(
            status_code=400,
            detail="Choose a different replacement colour."
        )

    # STEP 2: Load standard yarn palette.
    palette = load_yarn_palette()

    yarn_lookup = {
        yarn["id"]: yarn
        for yarn in palette
    }

    if old_yarn_id not in yarn_lookup:
        raise HTTPException(
            status_code=400,
            detail="Original yarn colour is invalid."
        )

    if new_yarn_id not in yarn_lookup:
        raise HTTPException(
            status_code=400,
            detail="Replacement yarn colour is invalid."
        )

    # STEP 3: Locate project files.
    pattern_data_path = OUTPUT_DIR / f"{image_id}_pattern_data.npz"
    project_path = OUTPUT_DIR / f"{image_id}_project.json"
    preview_path = OUTPUT_DIR / f"{image_id}_preview.png"
    numbered_outline_path = OUTPUT_DIR / f"{image_id}_numbered_outline.png"

    if not pattern_data_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Saved pattern data not found. Please process the image again."
        )

    if not project_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Project JSON not found."
        )

    try:

        # STEP 4: Load saved pixel maps.
        with np.load(pattern_data_path) as saved_data:

            cleaned_map = saved_data["cleaned_map"].copy()
            region_map = saved_data["region_map"].copy()

        # STEP 5: Load project JSON.
        with open(project_path, "r", encoding="utf-8") as file:
            project_data = json.load(file)

        mapping = project_data["yarn_mapping"]

        # Find source colours assigned to the old yarn.
        source_colour_ids = [
            item["source_color_id"]
            for item in mapping
            if item["yarn_id"] == old_yarn_id
        ]

        if not source_colour_ids:
            raise HTTPException(
                status_code=400,
                detail="Original yarn colour is not used in this pattern."
            )

        # STEP 6: Replace yarn information.
        replacement = yarn_lookup[new_yarn_id]

        for item in mapping:

            if item["yarn_id"] == old_yarn_id:

                item["yarn_id"] = new_yarn_id
                item["yarn_name"] = replacement["name"]
                item["yarn_hex"] = replacement["hex"]

        # STEP 7: Build source-colour lookup.
        mapping_lookup = {
            item["source_color_id"]: item
            for item in mapping
        }

        # STEP 8: Rebuild colour preview.
        colour_lookup = np.zeros(
            (max(mapping_lookup.keys()) + 1, 3),
            dtype=np.uint8
        )

        for source_id, item in mapping_lookup.items():

            hex_value = item["yarn_hex"].lstrip("#")

            red = int(hex_value[0:2], 16)
            green = int(hex_value[2:4], 16)
            blue = int(hex_value[4:6], 16)

            colour_lookup[source_id] = [
                blue,
                green,
                red
            ]

        preview = colour_lookup[cleaned_map]

        if not cv2.imwrite(str(preview_path), preview):
            raise HTTPException(
                status_code=500,
                detail="Could not update the preview image."
            )

        # STEP 9: Update boundary yarn information.
        region_lookup = {
            region["region_id"]: region
            for region in project_data["regions"]
        }

        for boundary in project_data["boundaries"]["boundaries"]:

            region = region_lookup.get(boundary["region_id"])

            if region is None:
                continue

            colour_id = region["colour_id"]
            yarn = mapping_lookup.get(colour_id)

            if yarn:

                boundary["yarn_id"] = yarn["yarn_id"]
                boundary["yarn_name"] = yarn["yarn_name"]
                boundary["yarn_hex"] = yarn["yarn_hex"]

        # STEP 10: Update selected yarn IDs.
        selected_ids = project_data["settings"].get(
            "selected_yarn_ids"
        )

        if selected_ids is not None:

            updated_ids = [
                new_yarn_id if yarn_id == old_yarn_id else yarn_id
                for yarn_id in selected_ids
            ]

            project_data["settings"]["selected_yarn_ids"] = list(
                dict.fromkeys(updated_ids)
            )

        # STEP 11: Update total yarn colour count.
        project_data["total_yarn_colours"] = len({
            item["yarn_id"]
            for item in mapping
        })

        project_data["yarn_mapping"] = mapping

        # STEP 12: Regenerate numbered outline.
        generate_numbered_outline(
            region_map=region_map,
            regions=project_data["regions"],
            yarn_mapping=mapping,
            output_path=numbered_outline_path
        )

        # STEP 13: Save updated project JSON.
        with open(project_path, "w", encoding="utf-8") as file:
            json.dump(
                project_data,
                file,
                indent=4
            )

        # STEP 14: Return updated project information.
        return {
            "status": "success",
            "message": "Yarn colour and numbered outline updated successfully.",
            "image_id": image_id,
            "old_yarn_id": old_yarn_id,
            "new_yarn_id": new_yarn_id,
            "yarn_mapping": mapping,
            "total_yarn_colours": project_data["total_yarn_colours"],
            "preview_url": f"/outputs/{image_id}_preview.png",
            "project_json_url": f"/outputs/{image_id}_project.json",
            "numbered_outline_url": f"/outputs/{image_id}_numbered_outline.png"
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail=f"Colour replacement failed: {str(error)}"
        )


@app.get("/download-numbered-outline/{image_id}")
def download_numbered_outline(image_id: str):
    try:
        uuid.UUID(image_id)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid image ID"
        )

    file_path = OUTPUT_DIR / f"{image_id}_numbered_outline.png"

    if not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Numbered outline not found"
        )

    return FileResponse(
        path=str(file_path),
        media_type="image/png",
        filename=f"{image_id}_numbered_outline.png"
    )


@app.get("/download-colour-pattern/{image_id}")
def download_colour_pattern(image_id: str):
    try:
        uuid.UUID(image_id)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid image ID"
        )

    file_path = OUTPUT_DIR / f"{image_id}_preview.png"

    if not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Colour pattern image not found"
        )

    return FileResponse(
        path=str(file_path),
        media_type="image/png",
        filename=f"{image_id}_colour_pattern.png"
    )
def get_print_dimensions(
    paper_size: str,
    orientation: str,
    width_cm: float | None,
    height_cm: float | None,
):
    paper_size = paper_size.upper()
    orientation = orientation.lower()

    if orientation not in ("portrait", "landscape"):
        raise HTTPException(
            status_code=400,
            detail="Orientation must be portrait or landscape.",
        )

    if paper_size == "CUSTOM":
        if width_cm is None or height_cm is None:
            raise HTTPException(
                status_code=400,
                detail="Custom width and height are required.",
            )

        width = width_cm
        height = height_cm

    else:
        if paper_size not in PAPER_SIZES_MM:
            raise HTTPException(
                status_code=400,
                detail="Choose A4, A3, A2, A1, A0, or CUSTOM.",
            )

        width_mm, height_mm = PAPER_SIZES_MM[paper_size]

        if orientation == "landscape":
            width_mm, height_mm = height_mm, width_mm

        width = width_mm / 10
        height = height_mm / 10

    if width <= 0 or height <= 0 or width > 200 or height > 200:
        raise HTTPException(
            status_code=400,
            detail="Print dimensions must be between 0 and 200 cm.",
        )

    return width, height


def create_print_download(
    image_id: str,
    image_type: str,
    paper_size: str,
    orientation: str,
    width_cm: float | None,
    height_cm: float | None,
):
    try:
        uuid.UUID(image_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid image ID.")

    width, height = get_print_dimensions(
        paper_size,
        orientation,
        width_cm,
        height_cm,
    )

    if image_type == "colour":
        source_path = OUTPUT_DIR / f"{image_id}_preview.png"
    else:
        source_path = OUTPUT_DIR / f"{image_id}_numbered_outline.png"

    if not source_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Pattern image not found. Please process the image again.",
        )

    image = cv2.imread(str(source_path))

    if image is None:
        raise HTTPException(
            status_code=500,
            detail="Could not read the pattern image.",
        )

    output_path = OUTPUT_DIR / (
        f"{image_id}_print_{image_type}.png"
    )

    try:
        create_print_image(
            image=image,
            width_cm=width,
            height_cm=height,
            output_path=output_path,
        )
    except ValueError as error:
        raise HTTPException(status_code=400, detail=str(error))

    return FileResponse(
        path=str(output_path),
        media_type="image/png",
        filename=f"tufting_{image_type}_{paper_size}_{orientation}.png",
    )


@app.get("/download-print-colour/{image_id}")
def download_print_colour(
    image_id: str,
    paper_size: str = "A4",
    orientation: str = "portrait",
    width_cm: float | None = None,
    height_cm: float | None = None,
):
    return create_print_download(
        image_id,
        "colour",
        paper_size,
        orientation,
        width_cm,
        height_cm,
    )


@app.get("/download-print-outline/{image_id}")
def download_print_outline(
    image_id: str,
    paper_size: str = "A4",
    orientation: str = "portrait",
    width_cm: float | None = None,
    height_cm: float | None = None,
):
    return create_print_download(
        image_id,
        "outline",
        paper_size,
        orientation,
        width_cm,
        height_cm,
    )
