import uuid
from pathlib import Path

import cv2
import numpy as np

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware

from image_processing.pipeline import process_image
from export.project_export import save_project_json


BASE_DIR = Path(__file__).resolve().parent
OUTPUT_DIR = BASE_DIR / "outputs"

OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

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


@app.post("/process")
async def process_photo(
    file: UploadFile = File(...),
    n_colors: int = 10,
    min_region_size: int = 50
):

    if n_colors not in (8, 10, 12):
        raise HTTPException(
            status_code=400,
            detail="Choose 8, 10, or 12 colours."
        )

    if min_region_size < 1 or min_region_size > 10000:
        raise HTTPException(
            status_code=400,
            detail="Invalid minimum region size."
        )

    allowed_types = {
        "image/jpeg",
        "image/png",
        "image/webp"
    }

    if file.content_type not in allowed_types:
        raise HTTPException(
            status_code=400,
            detail="Upload a JPG, PNG, or WEBP image."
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

        image = cv2.imdecode(
            image_array,
            cv2.IMREAD_COLOR
        )

        if image is None:
            raise HTTPException(
                status_code=400,
                detail="Unable to read this image."
            )

        # Process photograph.
        result = process_image(
            image,
            n_colors=n_colors,
            min_region_size=min_region_size
        )

        image_id = str(uuid.uuid4())

        # Save preview.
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

        # Prepare project information.
        image_dimensions = {
            "width": int(result["preview"].shape[1]),
            "height": int(result["preview"].shape[0])
        }

        settings = {
            "number_of_colours": n_colors,
            "minimum_region_size": min_region_size
        }

        # Save complete project as JSON.
        project_path = save_project_json(
            image_id=image_id,
            image_dimensions=image_dimensions,
            settings=settings,
            yarn_mapping=result["yarn_mapping"],
            regions=result["regions"],
            boundaries=result["boundaries"],
            output_dir=OUTPUT_DIR
        )

        return {
            "status": "success",
            "image_id": image_id,
            "message": "Tufting pattern and project data saved successfully.",
            "settings": settings,
            "image_dimensions": image_dimensions,
            "total_regions": result["boundaries"]["total_regions"],
            "total_yarn_colours": len(result["matched_palette"]),
            "yarn_mapping": result["yarn_mapping"],
            "preview_url": f"/outputs/{preview_filename}",
            "project_json_url": f"/outputs/{project_path.name}"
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