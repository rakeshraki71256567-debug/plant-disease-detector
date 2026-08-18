from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from kindwise import PlantApi
from dotenv import load_dotenv
import os
import tempfile
from pathlib import Path

load_dotenv()

app = FastAPI(title="Plant Disease Detector API")

# Allow frontend to call backend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_key = os.getenv("KINDWISE_API_KEY")
if not api_key:
    raise ValueError("KINDWISE_API_KEY not found in .env")

plant_api = PlantApi(api_key=api_key)

@app.get("/")
def home():
    return {"message": "Plant Disease Detector API is running"}

@app.post("/analyze")
async def analyze_leaf(file: UploadFile = File(...)):
    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="File must be an image")

    try:
        # Save temporary file
        with tempfile.NamedTemporaryFile(delete=False, suffix=".jpg") as tmp:
            content = await file.read()
            tmp.write(content)
            tmp_path = tmp.name

        # ========== STEP 1: Check if it is a plant ==========
        plant_check = plant_api.identify(tmp_path, details=[])

        is_plant = False
        if hasattr(plant_check.result, "is_plant"):
            is_plant = plant_check.result.is_plant.binary

        if not is_plant:
            Path(tmp_path).unlink(missing_ok=True)
            return JSONResponse(content={
                "is_plant": False,
                "message": "This does not look like a plant or leaf. Please upload a clear photo of a plant leaf.",
                "is_healthy": None,
                "diseases": []
            })

        # ========== STEP 2: Health / Disease Assessment ==========
        identification = plant_api.health_assessment(
            tmp_path,
            details=["description", "treatment", "local_name", "cause"]
        )

        # Clean up temporary file
        Path(tmp_path).unlink(missing_ok=True)

        result = {
            "is_plant": True,
            "is_healthy": None,
            "diseases": []
        }

        # Extract is_healthy
        if hasattr(identification.result, "is_healthy"):
            is_healthy_obj = identification.result.is_healthy
            result["is_healthy"] = {
                "binary": getattr(is_healthy_obj, "binary", None),
                "probability": getattr(is_healthy_obj, "probability", None)
            }

        # Extract diseases safely
        if hasattr(identification.result, "disease") and identification.result.disease:
            suggestions = getattr(identification.result.disease, "suggestions", [])

            for sug in suggestions:
                disease_info = {
                    "name": getattr(sug, "name", "Unknown"),
                    "confidence": round(getattr(sug, "probability", 0) * 100, 1),
                    "details": {}
                }

                if hasattr(sug, "details") and sug.details:
                    details = sug.details
                    if isinstance(details, dict):
                        disease_info["details"] = details
                    else:
                        disease_info["details"] = {
                            "description": getattr(details, "description", None),
                            "treatment": getattr(details, "treatment", None),
                            "local_name": getattr(details, "local_name", None),
                            "cause": getattr(details, "cause", None),
                        }

                result["diseases"].append(disease_info)

        return JSONResponse(content=result)

    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))