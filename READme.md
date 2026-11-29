
# Photo to Tufting Studio

Convert photographs into clean, solid-colour tufting patterns using a standard yarn colour palette.

Photo to Tufting Studio is a web application designed to help tufting artists transform photographs into simplified patterns suitable for carpet and rug production.

The project uses a Python image-processing backend and a Next.js frontend.

## Project Status

**Version:** 1.0.0  
**Status:** Development

The image-processing backend and connected frontend are working locally. Editing tools and production deployment are planned for future releases.

## Features

### Currently implemented

- Upload JPG, JPEG, PNG and WEBP images.
- Choose 8, 10 or 12 yarn colours.
- Adjust the minimum region size.
- Convert photographs into solid-colour designs.
- Reduce colours using K-Means clustering in LAB colour space.
- Clean up small colour regions.
- Identify separate connected regions.
- Match image colours with a standard yarn palette.
- View original and processed images.
- Zoom in and out of the preview.
- View yarn colour information.
- Generate and access project JSON data.

### Planned features

- Interactive region editing.
- Change the yarn colour of individual regions.
- Merge and split regions.
- Erase and restore areas.
- Undo and redo.
- PNG, SVG and PDF export through the website.
- Numbered colour maps.
- Carving and cutting guides.
- Mirrored pattern support.
- Multi-page tiled printing.
- Yarn quantity estimation after calibration.
- Public web deployment.

## Technology Stack

### Frontend
- Next.js
- React
- TypeScript
- Tailwind CSS

### Backend
- Python
- FastAPI
- OpenCV
- NumPy
- SciPy
- scikit-image
- scikit-learn

### Image Processing
- Image preprocessing
- LAB colour-space conversion
- K-Means colour quantization
- Connected-component analysis
- Small-region cleanup
- Boundary detection
- Yarn colour matching

## Project Architecture

The application has two main parts.

**Frontend:** Provides the user interface for uploading images, selecting settings and viewing processed tufting patterns.

**Backend:** Processes uploaded photographs, reduces colours, identifies regions, matches yarn colours and generates project data.

### Image Processing Workflow

1. Upload photograph.
2. Validate and preprocess the image.
3. Resize large images when necessary.
4. Convert image colours into LAB colour space.
5. Apply K-Means colour quantization.
6. Clean up small colour regions.
7. Segment connected regions.
8. Match colours with the standard yarn palette.
9. Generate region boundaries.
10. Create the processed preview and project JSON.

## Project Structure

```text
PhotoToTufting/
│
├── backend/
│   ├── image_processing/
│   │   ├── preprocess.py
│   │   ├── quantization.py
│   │   ├── cleanup.py
│   │   ├── segmentation.py
│   │   ├── yarn_matching.py
│   │   ├── boundaries.py
│   │   └── pipeline.py
│   │
│   ├── export/
│   │   ├── pdf_export.py
│   │   ├── project_export.py
│   │   └── svg_export.py
│   │
│   ├── palettes/
│   │   └── standard_yarn.json
│   │
│   ├── outputs/
│   ├── uploads/
│   ├── main.py
│   └── requirements.txt
│
├── frontend/
│   ├── app/
│   │   ├── page.tsx
│   │   ├── layout.tsx
│   │   └── globals.css
│   │
│   ├── public/
│   ├── package.json
│   └── README.md
│
├── .gitignore
└── README.md
```

## Standard Yarn Palette

The project currently includes 18 standard yarn colours.

| Yarn ID | Colour | HEX |
|---|---|---|
| Y001 | White | #FFFFFF |
| Y002 | Black | #202020 |
| Y003 | Light Grey | #BFBFBF |
| Y004 | Dark Grey | #606060 |
| Y005 | Red | #D62828 |
| Y006 | Orange | #F77F00 |
| Y007 | Yellow | #FFD60A |
| Y008 | Light Green | #90BE6D |
| Y009 | Green | #27864A |
| Y010 | Dark Green | #14532D |
| Y011 | Light Blue | #90D5FF |
| Y012 | Blue | #2878B5 |
| Y013 | Dark Blue | #173B70 |
| Y014 | Purple | #8054A2 |
| Y015 | Pink | #F4A7BB |
| Y016 | Brown | #87512D |
| Y017 | Beige | #D8C3A5 |
| Y018 | Cream | #F5E6C8 |

The palette is maintained in `backend/palettes/standard_yarn.json`.

## Local Installation

### Requirements

- Python 3.12
- Node.js and npm
- Git
- Visual Studio Code (recommended)

### 1. Backend Setup

Open PowerShell:

```powershell
cd C:\Projects\PhotoToTufting\backend

.\venv\Scripts\Activate.ps1

python -m uvicorn main:app --reload
```

Backend address:

http://127.0.0.1:8000

API documentation:

http://127.0.0.1:8000/docs

Health check:

http://127.0.0.1:8000/health

### 2. Frontend Setup

Open a second PowerShell terminal:

```powershell
fnm env --use-on-cd --shell powershell | Out-String | Invoke-Expression

cd C:\Projects\PhotoToTufting\frontend

npm run dev
```

Open the website:

http://localhost:3000

Keep both backend and frontend terminals running while using the application locally.

## API Endpoints

| Method | Endpoint | Description |
|---|---|---|
| GET | `/` | Backend information |
| GET | `/health` | Health check |
| POST | `/process` | Process an uploaded image |

### Image Processing Parameters

The processing endpoint accepts:

- `file`: Image file.
- `n_colors`: Number of yarn colours (8, 10 or 12).
- `min_region_size`: Minimum region size in pixels.

Supported image formats: JPEG, PNG and WEBP.

Maximum upload size: 10 MB.

The processing response includes image dimensions, region count, yarn mapping, preview URL and project JSON URL.

## Export Modules

The backend contains initial export modules:

- `svg_export.py`
- `pdf_export.py`
- `project_export.py`

The SVG and PDF modules are currently backend components and are not yet connected to the website's user interface.

## Important Notes and Limitations

- Colour quantization depends on the colours present in the source photograph.
- Processing can fail if the image does not contain enough unique colours for the selected colour count.
- Very small regions may be removed during segmentation.
- Yarn colour matching is based on digital colour distance. Actual yarn appearance can differ because of material, lighting and dye variations.
- Yarn quantity estimation requires real-world calibration.
- During local development, generated files are stored on the local backend.

## Deployment Plan

The planned hosting architecture is:

- GitHub: Source code management.
- Vercel: Next.js frontend hosting.
- Render: FastAPI backend hosting.

Before public deployment, the application needs environment-based API configuration, production CORS settings and suitable persistent storage for generated files.

## Future Vision

The goal is to develop a complete Photo-to-Tufting design platform that helps users convert photographs into production-ready tufting patterns.

The long-term objective is to make the process easier, more accurate and more accessible for both beginners and professional tufting artists.

---

**Photo to Tufting Studio**  
*From Photograph to Tufting Pattern.*
