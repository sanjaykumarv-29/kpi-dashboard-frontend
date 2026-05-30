<div align="center">

# 📊 AI-Powered KPI Dashboard

**An intelligent business analytics platform powered by Groq AI + AWS**

![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![FastAPI](https://img.shields.io/badge/FastAPI-005571?style=for-the-badge&logo=fastapi)
![Python](https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-%23FF9900.svg?style=for-the-badge&logo=amazon-aws&logoColor=white)
![Groq](https://img.shields.io/badge/Groq-AI-F55036?style=for-the-badge)

[Live Demo](#) · [Report Bug](#) · [Request Feature](#)

</div>

---

## ✨ What It Does

Upload any business CSV or enter a company name — the dashboard instantly generates:

- 📈 **Interactive KPI charts** for every numeric metric (trend lines, bar charts)
- 🤖 **AI-generated commentary** powered by Groq's llama-3.3-70b model
- ⚠️ **Anomaly detection** using 2-standard deviation analysis
- 💬 **Conversational AI chat** — ask questions about your data in plain English
- 🗂️ **Categorical breakdowns** — top values, distributions, grouped summaries

---

## 🖥️ Live Architecture

---

## 🚀 Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | React + Plotly.js | Interactive charts and UI |
| Backend | Python + FastAPI | REST API and data processing |
| AI Engine | Groq API (llama-3.3-70b) | Natural language analysis |
| Deployment | AWS Amplify + EC2 | Production hosting |
| Process Manager | Gunicorn + systemd | Auto-restart, reliability |

---

## 📸 Features in Detail

### 📂 CSV Upload Mode
Upload any business CSV — the app automatically detects numeric and categorical columns, computes KPIs, detects outliers, and generates AI commentary.

### 🏢 Company Name Mode
Enter any company name and get an instant AI-generated business analysis covering financials, revenue drivers, and risks.

### 💬 Conversational Chat
After analyzing data, ask natural language questions like:
- *"Which region has the highest sales?"*
- *"What is the most profitable category?"*
- *"Why are there anomalies in the Discount column?"*

### ⚠️ Anomaly Detection
Automatically flags values beyond 2 standard deviations with column name, outlier count, mean, std, and sample values.

---

## 🛠️ Local Development

### Prerequisites
- Node.js v18+
- Python 3.10+
- Groq API key (free at [groq.com](https://groq.com))

### Backend Setup
```bash
git clone https://github.com/YOUR_USERNAME/kpi-dashboard-frontend.git
cd kpi-dashboard-backend
python3 -m venv venv && source venv/bin/activate
pip install fastapi uvicorn gunicorn pandas numpy python-multipart httpx python-dotenv
echo "GROK_API_KEY=your_key_here" > .env
uvicorn main:app --host 0.0.0.0 --port 8000
```

### Frontend Setup
```bash
cd kpi-dashboard-frontend
npm install
node -e "require('fs').writeFileSync('.env', 'REACT_APP_API_URL=http://localhost:8000', 'utf8')"
npm start
```

---

## ☁️ AWS Deployment

| Service | Purpose | Cost |
|---------|---------|------|
| EC2 t3.micro | Backend API server | Free tier |
| AWS Amplify | Frontend hosting + CI/CD | Free tier |

---

## 📁 Project Structure

---

## 🧠 AI Capabilities

- **KPI Summarization** — Identifies trends, patterns, and business insights
- **Anomaly Explanation** — Explains why outliers exist in business terms
- **Data Q&A** — Answers specific questions grounded in the actual dataset
- **Company Analysis** — Provides strategic analysis for any public company

---

## 👤 Author

**Sanjay Kumar**
MBA Business Analytics · Alliance University

[![LinkedIn](https://img.shields.io/badge/LinkedIn-0077B5?style=for-the-badge&logo=linkedin&logoColor=white)](#)

---

<div align="center">

Built with ❤️ using React · FastAPI · Groq AI · AWS

</div>
