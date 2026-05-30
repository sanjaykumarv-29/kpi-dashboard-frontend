import os
import io
import json
import httpx
import numpy as np
import pandas as pd
from fastapi import FastAPI, File, UploadFile, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import Response
from dotenv import load_dotenv

load_dotenv()

# ── Custom CORS Middleware (fixes multipart upload CORS issues) ──────────────
class CORSMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        if request.method == "OPTIONS":
            response = Response()
            response.headers["Access-Control-Allow-Origin"] = "*"
            response.headers["Access-Control-Allow-Methods"] = "GET, POST, PUT, DELETE, OPTIONS"
            response.headers["Access-Control-Allow-Headers"] = "*"
            return response
        response = await call_next(request)
        response.headers["Access-Control-Allow-Origin"] = "*"
        return response

app = FastAPI()
app.add_middleware(CORSMiddleware)

GROK_API_KEY = os.getenv("GROK_API_KEY")
GROK_API_URL = "https://api.groq.com/openai/v1/chat/completions"
MODEL = "llama-3.3-70b-versatile"

# ── Request models ────────────────────────────────────────────────────────────
class CompanyRequest(BaseModel):
    company_name: str

class ChatRequest(BaseModel):
    question: str
    context: str

# ── KPI Calculation ───────────────────────────────────────────────────────────
EXCLUDE_PATTERNS = ["id", "code", "postal", "zip", "phone", "row", "index", "key"]

def should_exclude(col_name: str) -> bool:
    lower = col_name.lower()
    return any(p in lower for p in EXCLUDE_PATTERNS)

def downsample(values: list, target: int = 50) -> list:
    """Bucket a list of values into `target` averaged points."""
    if len(values) <= target:
        return values
    arr = np.array(values, dtype=float)
    indices = np.array_split(np.arange(len(arr)), target)
    return [float(np.nanmean(arr[idx])) for idx in indices]

def calculate_kpis(df: pd.DataFrame) -> dict:
    kpis = {}

    for col in df.columns:
        # Numeric columns
        if pd.api.types.is_numeric_dtype(df[col]):
            if should_exclude(col):
                continue
            vals = df[col].dropna()
            if len(vals) == 0:
                continue
            kpis[col] = {
                "type": "numeric",
                "mean": round(float(vals.mean()), 2),
                "max": round(float(vals.max()), 2),
                "min": round(float(vals.min()), 2),
                "std": round(float(vals.std()), 2),
                "sum": round(float(vals.sum()), 2),
                "count": int(len(vals)),
                "trend": downsample(vals.tolist(), 50),
            }
        # Categorical / object columns
        else:
            vals = df[col].dropna().astype(str)
            if len(vals) == 0:
                continue
            value_counts = vals.value_counts().head(10)
            kpis[col] = {
                "type": "categorical",
                "most_common": str(value_counts.index[0]) if len(value_counts) > 0 else "N/A",
                "unique_count": int(vals.nunique()),
                "top_values": {k: int(v) for k, v in value_counts.items()},
            }

    return kpis

# ── Anomaly Detection ─────────────────────────────────────────────────────────
def detect_anomalies(df: pd.DataFrame) -> list:
    anomalies = []
    for col in df.select_dtypes(include=[np.number]).columns:
        if should_exclude(col):
            continue
        vals = df[col].dropna()
        if len(vals) < 4:
            continue
        mean = float(vals.mean())
        std = float(vals.std())
        if std == 0:
            continue
        outliers = vals[np.abs(vals - mean) > 2 * std]
        if len(outliers) > 0:
            anomalies.append({
                "column": col,
                "outlier_count": int(len(outliers)),
                "mean": round(mean, 2),
                "std": round(std, 2),
                "sample_outliers": [round(float(v), 2) for v in outliers.head(5).tolist()],
            })
    return anomalies

# ── Grouped Context ───────────────────────────────────────────────────────────
def build_grouped_context(df: pd.DataFrame) -> dict:
    """
    For each categorical column, compute sum/count of numeric columns grouped by it.
    Returns a dict like: { "Region": { "West": {"Sales": 123456, ...}, ... }, ... }
    """
    grouped = {}
    cat_cols = df.select_dtypes(include=["object", "category"]).columns.tolist()
    num_cols = [
        c for c in df.select_dtypes(include=[np.number]).columns
        if not should_exclude(c)
    ]

    for cat in cat_cols:
        if df[cat].nunique() > 30:   # skip high-cardinality columns
            continue
        try:
            g = df.groupby(cat)[num_cols].sum().round(2)
            grouped[cat] = g.to_dict(orient="index")
        except Exception:
            pass

    return grouped

# ── Groq API helpers ──────────────────────────────────────────────────────────
async def call_groq(prompt: str) -> str:
    headers = {
        "Authorization": f"Bearer {GROK_API_KEY}",
        "Content-Type": "application/json",
    }
    body = {
        "model": MODEL,
        "messages": [{"role": "user", "content": prompt}],
        "max_tokens": 1024,
        "temperature": 0.7,
    }
    async with httpx.AsyncClient(timeout=30) as client:
        resp = await client.post(GROK_API_URL, headers=headers, json=body)
        resp.raise_for_status()
        data = resp.json()
        return data["choices"][0]["message"]["content"]

def build_prompt(kpis: dict, anomalies: list, grouped: dict, meta: dict) -> str:
    lines = [
        f"You are a business analyst. Analyze the following KPI data from a CSV with "
        f"{meta.get('rows', '?')} rows and {meta.get('columns', '?')} columns.\n"
    ]

    lines.append("=== NUMERIC KPIs ===")
    for col, stats in kpis.items():
        if stats["type"] == "numeric":
            lines.append(
                f"- {col}: mean={stats['mean']}, max={stats['max']}, "
                f"min={stats['min']}, std={stats['std']}, sum={stats['sum']}"
            )

    lines.append("\n=== CATEGORICAL COLUMNS ===")
    for col, stats in kpis.items():
        if stats["type"] == "categorical":
            top = list(stats["top_values"].items())[:3]
            top_str = ", ".join(f"{k}:{v}" for k, v in top)
            lines.append(
                f"- {col}: most common='{stats['most_common']}', "
                f"unique={stats['unique_count']}, top: {top_str}"
            )

    if grouped:
        lines.append("\n=== GROUPED BREAKDOWNS ===")
        for cat, breakdown in list(grouped.items())[:3]:  # limit to 3 groups
            lines.append(f"By {cat}:")
            for group, vals in list(breakdown.items())[:5]:
                summary = ", ".join(f"{k}={v}" for k, v in list(vals.items())[:3])
                lines.append(f"  {group}: {summary}")

    if anomalies:
        lines.append("\n=== ANOMALIES DETECTED ===")
        for a in anomalies:
            lines.append(
                f"- {a['column']}: {a['outlier_count']} outliers "
                f"(mean={a['mean']}, std={a['std']}, samples={a['sample_outliers']})"
            )

    lines.append(
        "\nProvide: 1) Key business insights (3-4 sentences), "
        "2) Notable trends or patterns, "
        "3) Recommendations based on anomalies or outliers. "
        "Be specific and reference the actual column names and numbers."
    )

    return "\n".join(lines)

# ── Endpoints ─────────────────────────────────────────────────────────────────

@app.get("/")
async def health():
    return {"status": "ok", "model": MODEL}


@app.post("/analyze/csv")
async def analyze_csv(file: UploadFile = File(...)):
    # Multi-encoding support
    content = await file.read()
    df = None
    for enc in ["utf-8", "latin-1", "cp1252"]:
        try:
            df = pd.read_csv(io.BytesIO(content), encoding=enc)
            break
        except Exception:
            continue

    if df is None:
        raise HTTPException(status_code=400, detail="Could not parse CSV file.")

    meta = {"rows": len(df), "columns": len(df.columns), "column_names": list(df.columns)}
    kpis = calculate_kpis(df)
    anomalies = detect_anomalies(df)
    grouped = build_grouped_context(df)
    prompt = build_prompt(kpis, anomalies, grouped, meta)

    try:
        commentary = await call_groq(prompt)
    except Exception as e:
        commentary = f"AI commentary unavailable: {str(e)}"

    return JSONResponse({
        "meta": meta,
        "kpis": kpis,
        "anomalies": anomalies,
        "grouped_context": grouped,
        "commentary": commentary,
    })


@app.post("/analyze/company")
async def analyze_company(req: CompanyRequest):
    prompt = (
        f"You are a business analyst. Provide a concise KPI analysis for {req.company_name}. "
        f"Include: 1) Key financial metrics and recent performance, "
        f"2) Main business segments and revenue drivers, "
        f"3) Notable risks or opportunities. "
        f"Keep it to 3-4 paragraphs."
    )
    try:
        commentary = await call_groq(prompt)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    return JSONResponse({"company": req.company_name, "commentary": commentary})


@app.post("/chat")
async def chat(req: ChatRequest):
    prompt = (
        f"You are a data analyst assistant. A user has uploaded a business dataset with the following context:\n\n"
        f"{req.context}\n\n"
        f"The user asks: {req.question}\n\n"
        f"Answer specifically and concisely using the data provided. "
        f"Reference actual column names, numbers, and categories from the context. "
        f"If the question cannot be answered from the data, say so clearly."
    )
    try:
        answer = await call_groq(prompt)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    return JSONResponse({"answer": answer})