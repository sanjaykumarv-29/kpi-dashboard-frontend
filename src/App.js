import React, { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import Plot from 'react-plotly.js';
import './App.css';

const API_URL = process.env.REACT_APP_API_URL;

function App() {
  const [mode, setMode] = useState('csv');
  const [companyName, setCompanyName] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const analyzeCSV = async () => {
    if (!file) return setError('Please select a CSV file');
    setLoading(true); setError(''); setResult(null); setChatMessages([]);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await axios.post(`${API_URL}/analyze/csv`, formData);
      setResult(res.data);
    } catch (e) {
      setError('Error analyzing file. Please try again.');
    }
    setLoading(false);
  };

  const analyzeCompany = async () => {
    if (!companyName) return setError('Please enter a company name');
    setLoading(true); setError(''); setResult(null); setChatMessages([]);
    try {
      const res = await axios.post(`${API_URL}/analyze/company`, { company_name: companyName });
      setResult(res.data);
    } catch (e) {
      setError('Error analyzing company. Please try again.');
    }
    setLoading(false);
  };

  const buildDataContext = () => {
    if (!result) return '';
    if (result.meta) {
      const numericSummary = Object.entries(result.kpis || {})
        .filter(([, v]) => v.type === 'numeric')
        .map(([k, v]) => `${k}: mean=${v.mean}, max=${v.max}, min=${v.min}, sum=${v.sum}, count=${v.count}`)
        .join('\n');
      const categoricalSummary = Object.entries(result.kpis || {})
        .filter(([, v]) => v.type === 'categorical')
        .map(([k, v]) => `${k}: most_common="${v.most_common}", unique_values=${v.unique_count}, top10=${JSON.stringify(v.top_values)}`)
        .join('\n');
      const anomalySummary = (result.anomalies || [])
        .map(a => `${a.column}: ${a.outlier_count} outliers (mean=${a.mean}, std=${a.std}, examples=${a.sample_outliers?.join(', ')})`)
        .join('\n');
      return `Dataset: ${result.meta.rows} rows, ${result.meta.columns} columns.
Columns: ${result.meta.column_names?.join(', ')}.

Numeric KPIs:
${numericSummary || 'none'}

Categorical columns:
${categoricalSummary || 'none'}

Anomalies:
${anomalySummary || 'none'}

Grouped breakdowns (category → numeric totals):
${result.grouped_context || 'none'}

AI Commentary: ${result.commentary || ''}`.trim();
    } else {
      return `Company analysis for: ${result.company}.\n${result.commentary}`;
    }
  };

  const sendChatMessage = async () => {
    const question = chatInput.trim();
    if (!question || chatLoading) return;
    setChatMessages(prev => [...prev, { role: 'user', text: question }]);
    setChatInput('');
    setChatLoading(true);
    try {
      const res = await axios.post(`${API_URL}/chat`, {
        question,
        context: buildDataContext(),
      });
      const aiText = res.data?.answer || 'Sorry, I could not generate a response.';
      setChatMessages(prev => [...prev, { role: 'ai', text: aiText }]);
    } catch (e) {
      setChatMessages(prev => [...prev, { role: 'ai', text: 'Error getting response. Please try again.' }]);
    }
    setChatLoading(false);
  };

  const handleChatKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendChatMessage(); }
  };

  const plotLayout = (title, extra = {}) => ({
    title: { text: title, font: { size: 13, color: '#6b6b8a' } },
    height: 240,
    margin: { t: 36, b: 48, l: 48, r: 12 },
    paper_bgcolor: '#13131f',
    plot_bgcolor: '#13131f',
    font: { color: '#6b6b8a', size: 11, family: 'JetBrains Mono' },
    xaxis: { gridcolor: '#252540', linecolor: '#252540', zerolinecolor: '#252540', ...extra.xaxis },
    yaxis: { gridcolor: '#252540', linecolor: '#252540', zerolinecolor: '#252540', ...extra.yaxis },
  });

  const renderCharts = () => {
    if (!result?.kpis) return null;
    return Object.entries(result.kpis).map(([col, data]) => {
      if (data.type === 'numeric') {
        return (
          <div key={col} className="chart-card">
            <h3>{col}</h3>
            <div className="kpi-stats">
              <span className="kpi-stat">mean <b>{data.mean?.toLocaleString()}</b></span>
              <span className="kpi-stat">max <b>{data.max?.toLocaleString()}</b></span>
              <span className="kpi-stat">min <b>{data.min?.toLocaleString()}</b></span>
              <span className="kpi-stat">std <b>{data.std?.toLocaleString()}</b></span>
              <span className="kpi-stat">sum <b>{data.sum?.toLocaleString()}</b></span>
              <span className="kpi-stat">n <b>{data.count?.toLocaleString()}</b></span>
            </div>
            <Plot
              data={[{
                y: data.trend,
                type: 'scatter',
                mode: 'lines+markers',
                line: { color: '#7c6ef5', width: 2 },
                marker: { color: '#a78bfa', size: 4 },
                fill: 'tozeroy',
                fillcolor: 'rgba(124,110,245,0.07)',
              }]}
              layout={plotLayout(`${col} trend`)}
              config={{ displayModeBar: false, responsive: true }}
              useResizeHandler={true}
              style={{ width: '100%', height: '240px' }}
            />
          </div>
        );
      }
      if (data.type === 'categorical') {
        const labels = Object.keys(data.top_values || {});
        const values = Object.values(data.top_values || {});
        return (
          <div key={col} className="chart-card">
            <h3>{col}</h3>
            <div className="kpi-stats">
              <span className="kpi-stat">top <b>{data.most_common}</b></span>
              <span className="kpi-stat">unique <b>{data.unique_count}</b></span>
            </div>
            <Plot
              data={[{
                x: labels, y: values, type: 'bar',
                marker: {
                  color: values.map((_, i) =>
                    i === 0 ? '#60b4f0' : 'rgba(96,180,240,0.35)'
                  ),
                  line: { color: 'rgba(96,180,240,0.6)', width: 1 }
                },
              }]}
              layout={plotLayout(`${col} distribution`, {
                xaxis: { tickangle: -30, gridcolor: '#252540' }
              })}
              config={{ displayModeBar: false, responsive: true }}
              useResizeHandler={true}
              style={{ width: '100%', height: '240px' }}
            />
          </div>
        );
      }
      return null;
    });
  };

  return (
    <div className="app">
      <header className="header">
        <div className="header-icon">📊</div>
        <div className="header-text">
          <h1>KPI Dashboard</h1>
          <p>groq · llama-3.3-70b · aws</p>
        </div>
        <span className="header-badge">AI-Powered</span>
      </header>

      <div className="container">
        <div className="mode-toggle">
          <button className={mode === 'csv' ? 'active' : ''} onClick={() => setMode('csv')}>Upload CSV</button>
          <button className={mode === 'company' ? 'active' : ''} onClick={() => setMode('company')}>Company Name</button>
        </div>

        <div className="input-card">
          {mode === 'csv' ? (
            <div>
              <div className="file-row">
                <label className="file-label">
                  <span>📂 Choose CSV</span>
                  <input type="file" accept=".csv" onChange={e => setFile(e.target.files[0])} />
                </label>
                {file && <span className="file-name">{file.name}</span>}
              </div>
              <button className="analyze-btn" onClick={analyzeCSV} disabled={loading}>
                {loading ? 'Analyzing…' : 'Analyze CSV'}
              </button>
            </div>
          ) : (
            <div>
              <input
                type="text"
                placeholder="Enter company name (e.g. Tesla, Apple)"
                value={companyName}
                onChange={e => setCompanyName(e.target.value)}
              />
              <button className="analyze-btn" onClick={analyzeCompany} disabled={loading}>
                {loading ? 'Analyzing…' : 'Get AI Analysis'}
              </button>
            </div>
          )}
          {error && <p className="error">{error}</p>}
        </div>

        {loading && (
          <div className="loading">
            <div className="spinner" />
            <p>groq ai is analyzing your data…</p>
          </div>
        )}

        {result && (
          <div className="results">

            {result.meta && (
              <p className="meta">
                <b>{result.meta.rows?.toLocaleString()}</b> rows ·&nbsp;
                <b>{result.meta.columns}</b> columns ·&nbsp;
                {result.meta.column_names?.join(', ')}
              </p>
            )}

            <div className="chat-card">
              <div className="card-header">
                <span className="card-dot" style={{ background: 'var(--blue)' }} />
                <h2>Ask AI About This Data</h2>
              </div>
              <p className="chat-subtitle">ask by region, category, product, trend, or anomaly</p>

              <div className="chat-messages">
                {chatMessages.length === 0 && (
                  <div className="chat-placeholder">
                    💬 try: "which region has the highest sales?"<br />
                    or: "what is the most profitable category?"
                  </div>
                )}
                {chatMessages.map((msg, i) => (
                  <div key={i} className={`chat-bubble ${msg.role}`}>
                    <span className="chat-label">{msg.role === 'user' ? 'you' : 'ai'}</span>
                    <p>{msg.text}</p>
                  </div>
                ))}
                {chatLoading && (
                  <div className="chat-bubble ai">
                    <span className="chat-label">ai</span>
                    <p className="chat-typing">thinking<span className="dots">...</span></p>
                  </div>
                )}
                <div ref={chatEndRef} />
              </div>

              <div className="chat-input-row">
                <textarea
                  className="chat-input"
                  rows={2}
                  placeholder="Ask a question… (Enter to send, Shift+Enter for new line)"
                  value={chatInput}
                  onChange={e => setChatInput(e.target.value)}
                  onKeyDown={handleChatKeyDown}
                  disabled={chatLoading}
                />
                <button
                  className="chat-send-btn"
                  onClick={sendChatMessage}
                  disabled={chatLoading || !chatInput.trim()}
                >
                  {chatLoading ? '…' : '➤'}
                </button>
              </div>
            </div>

            {result.anomalies?.length > 0 && (
              <div className="anomaly-card">
                <div className="card-header">
                  <span className="card-dot" style={{ background: 'var(--red)' }} />
                  <h2>Anomalies Detected</h2>
                </div>
                {result.anomalies.map((a, i) => (
                  <p key={i} className="anomaly-item">
                    ⚠ <b>{a.column}</b> · {a.outlier_count} outlier(s)
                    · mean {a.mean} · std {a.std}
                    · samples: {a.sample_outliers?.join(', ')}
                  </p>
                ))}
              </div>
            )}

            <div className="charts-grid">{renderCharts()}</div>

            <div className="commentary-card">
              <div className="card-header">
                <span className="card-dot" />
                <h2>AI Commentary</h2>
              </div>
              <p>{result.commentary || result.analysis}</p>
            </div>

          </div>
        )}
      </div>
    </div>
  );
}

export default App;